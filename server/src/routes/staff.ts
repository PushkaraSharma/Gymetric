import { requireFeature } from "../services/access.js";
import {
    addPunch,
    attendanceBoard,
    attendanceSummary,
    createStaff,
    getStaff,
    inviteStaff,
    listAttendance,
    listStaff,
    updatePunch,
    updateStaff,
    voidPunch,
} from "../controllers/staffController.js";

export async function staffRoutes(fastify: any) {
    fastify.addHook("onRequest", fastify.authenticate);
    fastify.addHook("preHandler", requireFeature("staff"));

    fastify.get("/", listStaff);
    fastify.post("/", createStaff);
    // Staff logins, roles and shifts are Pro; punches and attendance are Max.
    const max = { preHandler: requireFeature("biometric") };
    fastify.get("/attendance/today", max, attendanceBoard);
    fastify.get("/attendance/summary", max, attendanceSummary);
    fastify.post("/punches/:punchId/void", max, voidPunch);
    fastify.patch("/punches/:punchId", max, updatePunch);
    fastify.get("/:id", getStaff);
    fastify.patch("/:id", updateStaff);
    fastify.get("/:id/invite", inviteStaff);
    fastify.get("/:id/attendance", max, listAttendance);
    fastify.post("/:id/punches", max, addPunch);
}
