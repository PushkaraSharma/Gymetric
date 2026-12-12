import axios from 'axios';
import { and, eq, sql } from 'drizzle-orm';
import { db } from '../db/client.js';
import { messageLogs } from '../db/schema.js';
import { findSettings, validId } from '../db/queries.js';
import { whatsappConfig } from '../db/serializers.js';
import { HttpError } from '../utils/httpError.js';
import { receiptForPayment } from './paymentReceipt.js';
import { graphErrorFromAxios } from '../utils/whatsappStatus.js';
import { hasFeature } from './plan.js';

const IMAGE_HEADER_TEMPLATES = new Set(['onboarding']);
const TEXT_HEADER_TEMPLATES = new Set(['renewal', 'renewal_complete', 'expired']);
const DOCUMENT_HEADER_TEMPLATES = new Set(['onboarding_with_receipt', 'renewal_complete_with_receipt', 'payment_invoice']);

type LogContext = {
    gymId: string;
    clientId?: string;
    sentByUserId?: string;
    paymentId?: string | null;
    // Set when a failed send is being retried: its log row is rewritten instead of adding a new row.
    retryLogId?: string;
};
type DocumentHeader = { buffer: Buffer; filename: string };

// Readable text of a template send, stored as the log body so chats show a sentence instead of raw values.
// Mirrors the approved templates' meaning; the exact wording lives in each gym's Meta account.
export const templateText = (templateName: string, params: (string | number | null | undefined)[]) => {
    const [a, b, c, d, e] = params.map((p) => String(p ?? ''));
    switch (templateName) {
        case 'onboarding':
        case 'onboarding_with_receipt':
            return `Welcome to ${b}, ${a}! Your ${c} membership runs ${d} – ${e}.`;
        case 'renewal': return `Hi ${a}, your ${b} membership ends in ${c} day${c === '1' ? '' : 's'} (${d}).`;
        case 'renewal_complete':
            return `Hi ${a}, your ${b} membership is renewed: ${c} – ${d}.`;
        case 'renewal_complete_with_receipt':
            return `Your membership has been renewed at ${b}. Plan: ${c}. Valid ${d} – ${e}.`;
        case 'expired': return `Hi ${a}, your ${b} membership expired on ${c}.`;
        case 'payment_invoice': return `Hello ${a}, here is your invoice.`;
        default: return params.join(', ');
    }
};

const uploadWhatsAppMedia = async (doc: DocumentHeader, whatsapp: any): Promise<string> => {
    const form = new FormData();
    form.append('messaging_product', 'whatsapp');
    form.append('type', 'application/pdf');
    form.append('file', new Blob([new Uint8Array(doc.buffer)], { type: 'application/pdf' }), doc.filename);
    const res = await fetch(`https://graph.facebook.com/v22.0/${whatsapp?.phoneNumberId}/media`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${whatsapp?.accessToken}` },
        body: form,
    });
    const json: any = await res.json().catch(() => ({}));
    if (!res.ok || !json?.id) {
        throw new Error(json?.error?.message || `Media upload failed (${res.status})`);
    }
    return String(json.id);
};

const insertLog = (values: Omit<typeof messageLogs.$inferInsert, 'branchId' | 'memberId'> & { gymId: string; clientId?: string }) => {
    const { gymId, clientId, ...rest } = values;
    return db.insert(messageLogs).values({
        ...rest,
        branchId: gymId,
        memberId: validId(clientId),
        channel: 'whatsapp',
        statusUpdatedAt: new Date(),
    }).returning();
};

type LogValues = Omit<typeof messageLogs.$inferInsert, 'branchId' | 'memberId'>;

// One row per invoice: a retry overwrites the failed row (new result, new attempt number) rather than adding another.
const saveSend = (logContext: LogContext, values: LogValues) => {
    if (!logContext.retryLogId) return insertLog({ ...values, gymId: logContext.gymId, clientId: logContext.clientId });
    return db.update(messageLogs).set({
        ...values,
        providerMessageId: values.providerMessageId ?? null,
        errorCode: values.errorCode ?? null,
        errorMessage: values.errorMessage ?? null,
        sentAt: new Date(),
        statusUpdatedAt: new Date(),
        updatedAt: new Date(),
        attempts: sql`${messageLogs.attempts} + 1`,
    }).where(and(eq(messageLogs.id, logContext.retryLogId), eq(messageLogs.branchId, logContext.gymId))).returning();
};

export const toWhatsAppNumber = (phone: string) => {
    const digits = phone.replace(/\D/g, '');
    return digits.length === 10 ? `91${digits}` : digits;
};

// Test guard: when WHATSAPP_ONLY_TO is set (comma-separated numbers, may be empty), any other recipient is logged as
// skipped instead of messaged, so a local copy of a real gym's WhatsApp can't reach its clients. Unset in production.
const TEST_SKIP_REASON = 'Skipped: test mode, number not on WHATSAPP_ONLY_TO';
const blockedRecipient = (to: string) => {
    const only = process.env.WHATSAPP_ONLY_TO;
    if (only === undefined) return false;
    const allowed = only.split(',').map((n) => n.trim()).filter(Boolean).map(toWhatsAppNumber);
    return !allowed.includes(toWhatsAppNumber(to));
};

export const sendWhatsAppTemplate = async (
    to: string,
    templateName: string,
    bodyParams: any[] = [],
    whatsapp: any,
    headerText: string = "",
    logContext?: LogContext,
    document?: DocumentHeader
) => {
    const summary = `${templateName}: ${bodyParams.join(', ')}`;
    const body = templateText(templateName, bodyParams);
    // Automatic messages (welcome, renewal, expiry, reminders) all pass here; each send costs money, so the plan is checked.
    if (!logContext?.gymId) return;
    const skip = async (reason: string) => {
        if (!logContext.retryLogId) return logSkippedWhatsApp(logContext.gymId, logContext.clientId || '', templateName, reason, logContext.paymentId);
        const [row] = await saveSend(logContext, { template: templateName, status: 'skipped', summary: reason, paymentId: logContext.paymentId ?? null });
        return row;
    };
    if (!(await hasFeature(logContext.gymId, 'whatsapp'))) return skip("Skipped: WhatsApp is not on this gym's plan");
    if (!to.replace(/\D/g, '') || toWhatsAppNumber(to).length < 11) return skip('Skipped: no phone number');
    if (blockedRecipient(to)) return skip(TEST_SKIP_REASON);
    if (IMAGE_HEADER_TEMPLATES.has(templateName) && !whatsapp?.headerImageUrl) return skip('Skipped: welcome image is not uploaded');
    const resendable = {
        templateParams: bodyParams.map((p) => String(p ?? '')),
        headerText: headerText || null,
        paymentId: logContext.paymentId ?? null,
    };
    try {
        const url = `https://graph.facebook.com/v22.0/${whatsapp?.phoneNumberId}/messages`;
        const components = [];
        if (DOCUMENT_HEADER_TEMPLATES.has(templateName) && document) {
            const mediaId = await uploadWhatsAppMedia(document, whatsapp);
            components.push({
                type: "header",
                parameters: [
                    { type: "document", document: { id: mediaId, filename: document.filename } },
                ],
            });
        } else if (IMAGE_HEADER_TEMPLATES.has(templateName) && whatsapp?.headerImageUrl) {
            components.push({
                type: "header",
                parameters: [
                    { type: "image", image: { link: whatsapp.headerImageUrl } },
                ],
            });
        } else if (TEXT_HEADER_TEMPLATES.has(templateName) && headerText) {
            components.push({
                type: "header",
                parameters: [{ type: "text", text: headerText }],
            });
        }
        if (bodyParams.length > 0) {
            components.push({
                type: "body",
                parameters: bodyParams.map(text => ({
                    type: "text",
                    text: String(text)
                }))
            });
        }
        const data = {
            messaging_product: "whatsapp",
            to,
            type: "template",
            template: {
                name: templateName,
                language: { code: "en" },
                components
            }
        };
        const response = await axios.post(url, data, {
            headers: { Authorization: `Bearer ${whatsapp?.accessToken}` }
        });

        const [log] = await saveSend(logContext, {
            phone: to,
            template: templateName,
            ...resendable,
            body,
            status: 'queued',
            summary,
            providerMessageId: response.data?.messages?.[0]?.id,
            sentByUserId: logContext.sentByUserId,
        });
        return log;
    } catch (error: any) {
        console.error("WhatsApp Error:", error.response?.data || error.message);
        const { errorCode, errorMessage } = graphErrorFromAxios(error);
        const [log] = await saveSend(logContext, {
            phone: to,
            template: templateName,
            ...resendable,
            body,
            status: 'failed',
            summary,
            errorCode,
            errorMessage,
            sentByUserId: logContext.sentByUserId,
        }).catch((logError) => {
            console.error('WhatsApp log insert failed:', logError);
            return [undefined];
        });
        return log;
    }
};

// Free-form text is only accepted by Meta within 24 hours of the client's last message.
export const sendWhatsAppText = async (to: string, text: string, whatsapp: any, logContext: LogContext) => {
    if (blockedRecipient(to)) {
        const [log] = await insertLog({
            gymId: logContext.gymId,
            clientId: logContext.clientId,
            phone: to,
            body: text,
            status: 'skipped',
            summary: TEST_SKIP_REASON,
            sentByUserId: logContext.sentByUserId,
        });
        return log;
    }
    try {
        const response = await axios.post(
            `https://graph.facebook.com/v22.0/${whatsapp?.phoneNumberId}/messages`,
            { messaging_product: 'whatsapp', to, type: 'text', text: { body: text } },
            { headers: { Authorization: `Bearer ${whatsapp?.accessToken}` } },
        );
        const [log] = await insertLog({
            gymId: logContext.gymId,
            clientId: logContext.clientId,
            phone: to,
            body: text,
            status: 'queued',
            summary: text.slice(0, 120),
            providerMessageId: response.data?.messages?.[0]?.id,
            sentByUserId: logContext.sentByUserId,
        });
        return log;
    } catch (error: any) {
        console.error("WhatsApp text error:", error.response?.data || error.message);
        const { errorCode, errorMessage } = graphErrorFromAxios(error);
        const [log] = await insertLog({
            gymId: logContext.gymId,
            clientId: logContext.clientId,
            phone: to,
            body: text,
            status: 'failed',
            summary: text.slice(0, 120),
            errorCode,
            errorMessage,
            sentByUserId: logContext.sentByUserId,
        });
        return log;
    }
};

export const logSkippedWhatsApp = async (
    gymId: string,
    clientId: string,
    templateName: string,
    reason: string,
    paymentId?: string | null,
) => {
    const [log] = await insertLog({
        gymId,
        clientId,
        template: templateName,
        status: 'skipped',
        summary: reason,
        paymentId: paymentId ?? null,
    });
    return log;
};

/** Whether a template send can be repeated: document templates need the payment to rebuild the receipt. */
export const canResendLog = (log: Pick<typeof messageLogs.$inferSelect, 'status' | 'template' | 'phone' | 'templateParams' | 'paymentId'>) =>
    log.status === 'failed' && !!log.template && !!log.phone && !!log.templateParams &&
    (!DOCUMENT_HEADER_TEMPLATES.has(log.template) || !!log.paymentId);

/** Sends a failed template message again with the same params, and updates that message's log row. */
export const resendWhatsAppLog = async (logId: string, gymId: string, sentByUserId?: string) => {
    const id = validId(logId);
    if (!id) throw new HttpError(404, { success: false, message: 'Message not found' });
    const [log] = await db.select().from(messageLogs).where(and(eq(messageLogs.id, id), eq(messageLogs.branchId, gymId))).limit(1);
    if (!log) throw new HttpError(404, { success: false, message: 'Message not found' });
    if (!canResendLog(log)) throw new HttpError(400, { success: false, message: "This message can't be sent again" });
    const settings = await findSettings(db, gymId);
    if (!settings?.whatsappActive) throw new HttpError(400, { success: false, message: 'WhatsApp is not connected' });
    const receipt = DOCUMENT_HEADER_TEMPLATES.has(log.template!) ? await receiptForPayment(log.paymentId!, gymId) : null;
    if (DOCUMENT_HEADER_TEMPLATES.has(log.template!) && !receipt) {
        throw new HttpError(400, { success: false, message: 'The payment for this receipt was deleted' });
    }
    return sendWhatsAppTemplate(
        log.phone!,
        log.template!,
        log.templateParams ?? [],
        whatsappConfig(settings),
        log.headerText ?? '',
        { gymId, clientId: log.memberId ?? undefined, sentByUserId, paymentId: log.paymentId, retryLogId: log.id },
        receipt ? { buffer: receipt.buffer, filename: receipt.filename } : undefined,
    );
};
