import axios from 'axios';
import { db } from '../db/client.js';
import { messageLogs } from '../db/schema.js';
import { validId } from '../db/queries.js';
import { graphErrorFromAxios } from '../utils/whatsappStatus.js';
import { hasFeature } from './plan.js';

const IMAGE_HEADER_TEMPLATES = new Set(['onboarding']);
const TEXT_HEADER_TEMPLATES = new Set(['renewal', 'renewal_complete', 'expired']);
const DOCUMENT_HEADER_TEMPLATES = new Set(['onboarding_with_receipt', 'renewal_complete_with_receipt']);

type LogContext = { gymId: string; clientId?: string; sentByUserId?: string };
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
    if (!(await hasFeature(logContext.gymId, 'whatsapp'))) {
        return logSkippedWhatsApp(logContext.gymId, logContext.clientId || '', templateName, "Skipped: WhatsApp is not on this gym's plan");
    }
    if (blockedRecipient(to)) {
        return logSkippedWhatsApp(logContext.gymId, logContext.clientId || '', templateName, TEST_SKIP_REASON);
    }
    if (IMAGE_HEADER_TEMPLATES.has(templateName) && !whatsapp?.headerImageUrl) {
        return logSkippedWhatsApp(logContext.gymId, logContext.clientId || '', templateName, 'Skipped: welcome image is not uploaded');
    }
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

        const [log] = await insertLog({
            gymId: logContext.gymId,
            clientId: logContext.clientId,
            phone: to,
            template: templateName,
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
        const [log] = await insertLog({
            gymId: logContext.gymId,
            clientId: logContext.clientId,
            phone: to,
            template: templateName,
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
    reason: string
) => {
    const [log] = await insertLog({
        gymId,
        clientId,
        template: templateName,
        status: 'skipped',
        summary: reason,
    });
    return log;
};
