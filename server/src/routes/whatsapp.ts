import { can, forbid, requireFeature } from "../services/access.js";
import { FastifyInstance } from "fastify";
import { getWhatsAppLogs, getWhatsAppSummary, resendWhatsAppMessage } from "../controllers/whatsappController.js";

export async function whatsappRoutes(fastify: FastifyInstance) {
    fastify.addHook('onRequest', fastify.authenticate);
    fastify.addHook("preHandler", requireFeature("whatsapp"));
    // The report lists clients' phone numbers, so it is for the same people the app shows it to.
    fastify.addHook("preHandler", async (request, reply) => {
        if (!can(request, "whatsapp.chat") && !can(request, "whatsapp.settings")) return forbid(reply);
    });
    fastify.get('/summary', getWhatsAppSummary);
    fastify.get('/logs', getWhatsAppLogs);
    fastify.post('/logs/:logId/resend', resendWhatsAppMessage);
}
