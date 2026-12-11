import { FastifyInstance } from "fastify";
import { performExpiryChecks, performPushSummary, performReminders } from "../controllers/systemController.js";
import { handleWhatsAppWebhook, verifyWhatsAppWebhook } from "../controllers/whatsappController.js";

export async function systemRoutes(fastify: FastifyInstance) {
    fastify.post('/run-expiry-check', performExpiryChecks);
    fastify.post('/run-push-summary', performPushSummary);
    fastify.post('/run-reminders', performReminders);
    fastify.get('/whatsapp-webhook', verifyWhatsAppWebhook);

    // Scoped plugin so only the webhook route receives the raw JSON string for HMAC verification.
    fastify.register(async (webhookScope) => {
        webhookScope.removeContentTypeParser('application/json');
        webhookScope.addContentTypeParser('application/json', { parseAs: 'string' }, (_req, body, done) => {
            done(null, body);
        });
        webhookScope.post('/whatsapp-webhook', handleWhatsAppWebhook);
    });
}