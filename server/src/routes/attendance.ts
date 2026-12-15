import type { FastifyInstance } from "fastify";
import { attendanceDay, doorAlert, secondVisitsList } from "../services/attendance.js";
import { requireFeature } from "../services/access.js";

// CoreWave's attendance insights paths; the desk check-in list stays under /api/biometric.
export async function attendanceRoutes(fastify: FastifyInstance) {
    fastify.addHook("onRequest", fastify.authenticate);
    fastify.addHook("preHandler", requireFeature("biometric"));
    fastify.get("/", attendanceDay);
    fastify.get("/second-visits", secondVisitsList);
    fastify.get("/door-alert", doorAlert);
}
