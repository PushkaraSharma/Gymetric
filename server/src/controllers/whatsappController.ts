import { FastifyRequest, FastifyReply } from 'fastify';
import crypto from 'crypto';
import { and, count, desc, eq, gte, ilike, inArray, isNotNull, or, sql, type SQL } from 'drizzle-orm';
import { db } from '../db/client.js';
import { branchSettings, members, messageLogs, users } from '../db/schema.js';
import { loadAccess } from '../services/access.js';
import { sendExpoPushMany, type ExpoPushMessage } from '../services/pushNotificationService.js';
import { MESSAGE_LOG_STATUSES } from '../utils/Constants.js';
import { getISTMidnightToday, addUtcDays } from '../utils/timeUtils.js';
import { shouldApplyWhatsAppStatus } from '../utils/whatsappStatus.js';
import { HttpError } from '../utils/httpError.js';
import { canResendLog, resendWhatsAppLog } from '../services/Whatsapp.js';

const META_STATUSES = new Set(['sent', 'delivered', 'read', 'failed']);
const WHATSAPP_TEMPLATES = ['onboarding', 'onboarding_with_receipt', 'renewal', 'renewal_complete', 'renewal_complete_with_receipt', 'expired', 'payment_invoice'] as const;

const emptyCounts = () => ({
    queued: 0,
    sent: 0,
    delivered: 0,
    read: 0,
    failed: 0,
    skipped: 0,
    total: 0,
});

const toCountMap = (groups: { status: string; count: number }[]) => {
    const counts = emptyCounts();
    groups.forEach((g) => {
        if (g.status in counts) (counts as any)[g.status] = g.count;
        counts.total += g.count;
    });
    return counts;
};

const deliveryRate = (counts: ReturnType<typeof emptyCounts>) => {
    const deliveredLike = counts.delivered + counts.read;
    const attempted = counts.queued + counts.sent + counts.delivered + counts.read + counts.failed;
    if (attempted === 0) return 0;
    return Math.round((deliveredLike / attempted) * 100);
};

export const verifyWhatsAppWebhook = async (request: FastifyRequest, reply: FastifyReply) => {
    const query = request.query as any;
    const mode = query['hub.mode'] || query.hub?.mode;
    const token = query['hub.verify_token'] || query.hub?.verify_token;
    const challenge = query['hub.challenge'] || query.hub?.challenge;
    const tokenOk = !!(mode === 'subscribe' && token && token === process.env.WHATSAPP_VERIFY_TOKEN);
    console.log('WhatsApp webhook verify', { mode, tokenOk, hasChallenge: !!challenge });
    if (tokenOk) {
        return reply.status(200).header('Content-Type', 'text/plain').send(String(challenge ?? ''));
    }
    return reply.status(403).send({ success: false, message: 'Forbidden' });
};

const wamidSuffix = (id?: string) => (id && id.length > 8 ? id.slice(-8) : id || '');

export const handleWhatsAppWebhook = async (request: FastifyRequest, reply: FastifyReply) => {
    try {
        const signature = request.headers['x-hub-signature-256'] as string | undefined;
        const rawIsString = typeof request.body === 'string';
        if (process.env.WHATSAPP_APP_SECRET) {
            if (!rawIsString) {
                console.error('WhatsApp webhook misconfigured: raw body unavailable for signature verification');
                return reply.status(500).send({ success: false, message: 'Raw body unavailable' });
            }
            if (!verifyMetaSignature(request.body as string, signature)) {
                console.warn('WhatsApp webhook signature rejected');
                return reply.status(401).send({ success: false, message: 'Invalid signature' });
            }
            console.log('WhatsApp webhook signature ok');
        }

        let body: any;
        try {
            body = rawIsString ? JSON.parse(request.body as string) : request.body as any;
        } catch {
            return reply.status(400).send({ success: false, message: 'Invalid JSON payload' });
        }
        const entries = body?.entry || [];
        let statusCount = 0;
        let inboundCount = 0;
        for (const entry of entries) {
            for (const change of entry?.changes || []) {
                statusCount += (change?.value?.statuses || []).length;
                inboundCount += (change?.value?.messages || []).length;
            }
        }
        console.log('WhatsApp webhook POST', { entries: entries.length, statuses: statusCount, inboundMessages: inboundCount });

        for (const entry of entries) {
            for (const change of entry?.changes || []) {
                const statuses = change?.value?.statuses || [];
                for (const st of statuses) {
                    const wamid = st?.id;
                    const nextStatus = String(st?.status || '').toLowerCase();
                    if (!wamid || !META_STATUSES.has(nextStatus)) {
                        console.log('WhatsApp webhook status skipped', { suffix: wamidSuffix(wamid), nextStatus });
                        continue;
                    }

                    const [log] = await db.select().from(messageLogs).where(eq(messageLogs.providerMessageId, wamid)).limit(1);
                    if (!log) {
                        console.warn('WhatsApp webhook no MessageLog for wamid', { suffix: wamidSuffix(wamid), nextStatus });
                        continue;
                    }
                    if (!shouldApplyWhatsAppStatus(log.status, nextStatus)) {
                        console.log('WhatsApp webhook status ignored (not newer)', { suffix: wamidSuffix(wamid), current: log.status, nextStatus });
                        continue;
                    }

                    const firstError = st?.errors?.[0];
                    const update: Partial<typeof messageLogs.$inferInsert> = {
                        status: nextStatus,
                        statusUpdatedAt: st?.timestamp ? new Date(Number(st.timestamp) * 1000) : new Date(),
                        updatedAt: new Date(),
                    };
                    if (nextStatus === 'failed' && firstError) {
                        update.errorCode = firstError.code != null ? String(firstError.code) : log.errorCode;
                        update.errorMessage = firstError.title || firstError.message || log.errorMessage;
                    }
                    await db.update(messageLogs).set(update).where(eq(messageLogs.id, log.id));
                    console.log('WhatsApp webhook status updated', { suffix: wamidSuffix(wamid), nextStatus });
                }

                const inbound = change?.value?.messages || [];
                if (inbound.length) await storeInbound(change.value.metadata?.phone_number_id, inbound, change.value.contacts || []);
            }
        }

        return reply.status(200).send({ success: true });
    } catch (error: any) {
        request.log?.error?.(error);
        console.error('WhatsApp webhook error:', error);
        return reply.status(500).send({ success: false, message: 'Webhook processing failed' });
    }
};

const inboundText = (message: any) => {
    switch (message?.type) {
        case 'text': return message.text?.body ?? '';
        case 'button': return message.button?.text ?? '[Button]';
        case 'interactive': return message.interactive?.button_reply?.title ?? message.interactive?.list_reply?.title ?? '[Reply]';
        case 'image': return message.image?.caption ? `[Photo] ${message.image.caption}` : '[Photo]';
        case 'video': return '[Video]';
        case 'audio': return '[Voice message]';
        case 'document': return `[Document] ${message.document?.filename ?? ''}`.trim();
        case 'sticker': return '[Sticker]';
        case 'location': return '[Location]';
        default: return `[${message?.type ?? 'Message'}]`;
    }
};

const pushPreview = (body: string) => {
    if (body.startsWith('[Photo]')) return 'Sent a photo';
    if (body === '[Voice message]') return 'Sent a voice message';
    if (body === '[Video]') return 'Sent a video';
    if (body.startsWith('[Document]')) return 'Sent a document';
    return body.length > 120 ? `${body.slice(0, 117)}...` : body;
};

// Tells staff who can chat that a client replied. Access is checked now, not when the token was saved.
const notifyInbound = async (
    branchId: string,
    msg: { title: string; body: string; memberId: string | null; phone: string; name: string | null }
) => {
    const staffRows = await db.select({ id: users.id, token: users.expoPushToken }).from(users)
        .where(and(eq(users.branchId, branchId), isNotNull(users.expoPushToken), eq(users.pushNotificationsEnabled, true)));
    const tokens = new Set<string>();
    for (const row of staffRows) {
        if (!row.token || tokens.has(row.token)) continue;
        const access = await loadAccess(row.id);
        if (!access?.isActive || !access.permissions.includes('whatsapp.chat')) continue;
        if (!access.plan.features.includes('whatsapp')) continue;
        tokens.add(row.token);
    }
    if (!tokens.size) return;
    const data = { type: 'whatsapp', memberId: msg.memberId, phone: msg.phone, name: msg.name };
    const messages: ExpoPushMessage[] = [...tokens].map((to) => ({ to, title: msg.title, body: msg.body, data }));
    await sendExpoPushMany(messages);
};

const storeInbound = async (phoneNumberId: string | undefined, messages: any[], contacts: any[]) => {
    if (!phoneNumberId) return;
    const [setting] = await db.select({ branchId: branchSettings.branchId, active: branchSettings.whatsappActive }).from(branchSettings)
        .where(eq(branchSettings.whatsappPhoneNumberId, phoneNumberId)).limit(1);
    if (!setting) {
        console.warn('WhatsApp inbound for unknown phone number id');
        return;
    }
    for (const message of messages) {
        const from = String(message?.from ?? '');
        // Reactions aren't replies: they must not count as unread or reopen the 24h window.
        if (!from || !message?.id || message.type === 'reaction') continue;
        const local = from.slice(-10);
        const [member] = await db.select({ id: members.id, name: members.name }).from(members)
            .where(and(eq(members.branchId, setting.branchId), eq(members.phoneNumber, local)))
            .limit(1);
        const name = contacts.find((c: any) => c?.wa_id === from)?.profile?.name;
        const body = inboundText(message);
        const [inserted] = await db.insert(messageLogs).values({
            branchId: setting.branchId,
            memberId: member?.id ?? null,
            channel: 'whatsapp',
            direction: 'in',
            phone: from,
            body,
            status: 'received',
            summary: name ? `${name}: ${body}`.slice(0, 120) : body.slice(0, 120),
            providerMessageId: message.id,
            sentAt: message.timestamp ? new Date(Number(message.timestamp) * 1000) : new Date(),
            statusUpdatedAt: new Date(),
        }).onConflictDoNothing().returning({ id: messageLogs.id });
        // Meta retries deliver the same message again; only a fresh insert may notify.
        if (!inserted || !setting.active) continue;
        notifyInbound(setting.branchId, {
            title: member?.name || name || `+${from}`,
            body: pushPreview(body),
            memberId: member?.id ?? null,
            phone: local,
            name: member?.name ?? name ?? null,
        }).catch((e) => console.error('WhatsApp inbound push error:', e?.message ?? e));
    }
};

const verifyMetaSignature = (rawBody: string, signatureHeader?: string) => {
    const secret = process.env.WHATSAPP_APP_SECRET;
    if (!secret) return true;
    if (!signatureHeader?.startsWith('sha256=')) return false;
    const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
    const received = signatureHeader.slice('sha256='.length);
    try {
        return crypto.timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(received, 'hex'));
    } catch {
        return false;
    }
};

const statusCounts = (gymId: string, since: Date) => db
    .select({ status: messageLogs.status, count: count() })
    .from(messageLogs)
    .where(and(eq(messageLogs.branchId, gymId), eq(messageLogs.direction, 'out'), isNotNull(messageLogs.template), gte(messageLogs.sentAt, since)))
    .groupBy(messageLogs.status);

export const getWhatsAppSummary = async (request: FastifyRequest, reply: FastifyReply) => {
    try {
        const gymId = (request.user as any).gymId;
        const todayStart = getISTMidnightToday();
        const sevenDaysStart = addUtcDays(todayStart, -6);

        const [todayGroups, weekGroups, templateGroups] = await Promise.all([
            statusCounts(gymId, todayStart),
            statusCounts(gymId, sevenDaysStart),
            db.select({ template: messageLogs.template, status: messageLogs.status, count: count() })
                .from(messageLogs)
                .where(and(eq(messageLogs.branchId, gymId), eq(messageLogs.direction, 'out'), isNotNull(messageLogs.template), gte(messageLogs.sentAt, sevenDaysStart)))
                .groupBy(messageLogs.template, messageLogs.status),
        ]);

        const today = toCountMap(todayGroups);
        const last7Days = toCountMap(weekGroups);

        const byTemplate: Record<string, ReturnType<typeof emptyCounts>> = {};
        templateGroups.forEach((g) => {
            const template = g.template || 'unknown';
            if (!byTemplate[template]) byTemplate[template] = emptyCounts();
            if (g.status && g.status in byTemplate[template]) {
                (byTemplate[template] as any)[g.status] += g.count;
            }
            byTemplate[template].total += g.count;
        });

        return reply.send({
            success: true,
            data: {
                today: { ...today, deliveryRate: deliveryRate(today) },
                last7Days: { ...last7Days, deliveryRate: deliveryRate(last7Days) },
                byTemplate,
            },
        });
    } catch (error: any) {
        request.log.error(error);
        return reply.status(500).send({ success: false, error: error.message });
    }
};

const escapeLike = (value: string) => value.replace(/[\\%_]/g, (c) => `\\${c}`);

export const getWhatsAppLogs = async (request: FastifyRequest, reply: FastifyReply) => {
    try {
        const gymId = (request.user as any).gymId;
        const { status, template, search, page = '1', limit = '30' } = request.query as any;
        const pageNum = Math.max(parseInt(page, 10) || 1, 1);
        const limitNum = Math.min(Math.max(parseInt(limit, 10) || 30, 1), 100);

        const filters: SQL[] = [eq(messageLogs.branchId, gymId), eq(messageLogs.direction, 'out'), isNotNull(messageLogs.template)];
        if (status && status !== 'all' && (MESSAGE_LOG_STATUSES as readonly string[]).includes(status)) {
            filters.push(eq(messageLogs.status, status));
        }
        if (template && template !== 'all' && (WHATSAPP_TEMPLATES as readonly string[]).includes(template)) {
            filters.push(eq(messageLogs.template, template));
        }

        if (search?.trim()) {
            const pattern = `%${escapeLike(search.trim())}%`;
            const matches = await db.select({ id: members.id }).from(members)
                .where(and(eq(members.branchId, gymId), or(ilike(members.name, pattern), ilike(members.phoneNumber, pattern))));
            const ids = matches.map((m) => m.id);
            filters.push(ids.length ? inArray(messageLogs.memberId, ids) : sql`false`);
        }

        const where = and(...filters);
        const [items, [{ total }]] = await Promise.all([
            db.select({ log: messageLogs, client: { _id: members.id, name: members.name, phoneNumber: members.phoneNumber } })
                .from(messageLogs)
                .leftJoin(members, eq(members.id, messageLogs.memberId))
                .where(where)
                .orderBy(desc(messageLogs.sentAt))
                .offset((pageNum - 1) * limitNum)
                .limit(limitNum),
            db.select({ total: count() }).from(messageLogs).where(where),
        ]);

        return reply.send({
            success: true,
            data: {
                items: items.map(({ log, client }) => ({
                    _id: log.id,
                    template: log.template ?? undefined,
                    status: log.status,
                    summary: log.summary ?? undefined,
                    errorMessage: log.errorMessage ?? undefined,
                    sentAt: log.sentAt,
                    canResend: canResendLog(log),
                    client: client?._id ? client : null,
                })),
                page: pageNum,
                limit: limitNum,
                total,
                hasMore: pageNum * limitNum < total,
            },
        });
    } catch (error: any) {
        request.log.error(error);
        return reply.status(500).send({ success: false, error: error.message });
    }
};

export const resendWhatsAppMessage = async (request: FastifyRequest, reply: FastifyReply) => {
    try {
        const gymId = (request.user as any).gymId;
        const userId = (request.user as any).userId as string;
        const { logId } = request.params as { logId: string };
        const log = await resendWhatsAppLog(logId, gymId, userId);
        const data = log ? { logId: log.id, status: log.status, errorMessage: log.errorMessage ?? undefined, canResend: canResendLog(log) } : undefined;
        if (!log || log.status === 'failed' || log.status === 'skipped') {
            return reply.status(502).send({ success: false, message: log?.errorMessage || log?.summary || 'WhatsApp did not accept the message', data });
        }
        return reply.send({ success: true, data });
    } catch (error: any) {
        if (error instanceof HttpError) return reply.status(error.status).send(error.body);
        request.log.error(error);
        return reply.status(500).send({ success: false, error: error.message });
    }
};
