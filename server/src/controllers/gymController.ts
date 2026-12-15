import { FastifyRequest, FastifyReply } from 'fastify';
import { eq } from 'drizzle-orm';
import { db } from '../db/client.js';
import { branches, branchSettings, users } from '../db/schema.js';
import { serializeGym } from '../db/serializers.js';
import { findBranch } from '../db/queries.js';
import { accessOf, can, forbid } from '../services/access.js';
import { gymPlanOf } from '../services/plan.js';
import { readerReady } from '../services/biometric.js';
import { displayName } from './authController.js';
import { seedDemoData, clearSeededData } from "../services/seedDemoDataService.js";
import { invalidateClientCaches } from "../utils/cache.js";

const GYM_FIELDS = ['name', 'address', 'ownerName', 'contactNumber', 'email', 'logo', 'website', 'gstin', 'timings'] as const;
const RECEIPT_FIELDS = ['receiptLogo', 'receiptSignature', 'receiptFooterNote', 'receiptShowGymAddress'] as const;

const settingsOf = async (gymId: string) => {
    const [row] = await db.select({
        receiptLogo: branchSettings.receiptLogo,
        receiptSignature: branchSettings.receiptSignature,
        receiptFooterNote: branchSettings.receiptFooterNote,
        receiptShowGymAddress: branchSettings.receiptShowGymAddress,
        whatsappActive: branchSettings.whatsappActive,
        whatsappPhoneNumberId: branchSettings.whatsappPhoneNumberId,
        whatsappSendOnOnboarding: branchSettings.whatsappSendOnOnboarding,
        whatsappSendOnRenewal: branchSettings.whatsappSendOnRenewal,
        requireClientPhone: branchSettings.requireClientPhone,
    }).from(branchSettings).where(eq(branchSettings.branchId, gymId)).limit(1);
    if (!row) return { receipt: null, whatsappOn: false, whatsappSend: { onboarding: false, renewal: false }, requireClientPhone: true };
    const { whatsappActive, whatsappPhoneNumberId, whatsappSendOnOnboarding, whatsappSendOnRenewal, requireClientPhone, ...receipt } = row;
    return {
        receipt,
        requireClientPhone,
        whatsappOn: !!(whatsappActive && whatsappPhoneNumberId),
        // Same flags the membership controllers check before sending, so the app shows the note only when a message goes out.
        whatsappSend: { onboarding: whatsappSendOnOnboarding !== false, renewal: whatsappSendOnRenewal !== false },
    };
};

export const getGymInfo = async (request: any, reply: any) => {
    try {
        const { gymId, userId } = request.user;
        const gymInfo = await findBranch(db, gymId);
        if (!gymInfo) {
            return reply.status(404).send({ success: false, error: 'Gym not found' });
        }
        const access = accessOf(request);
        const [settings, reader] = await Promise.all([settingsOf(gymId), readerReady(gymId)]);
        const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
        const viewerName = user ? await displayName(user, gymInfo) : gymInfo.ownerName;
        const viewer = {
            userId,
            name: viewerName,
            photo: user?.photo ?? null,
            phoneNumber: user?.phoneNumber ?? null,
            roleKey: access?.roleKey ?? 'owner',
            roleName: access?.roleName ?? 'Owner',
            permissions: access?.permissions ?? [],
        };
        return reply.send({
            success: true,
            data: {
                ...serializeGym(gymInfo),
                receipt: settings.receipt,
                // Connected and switched on. With the plan's whatsapp feature, this decides whether the app shows WhatsApp.
                whatsappOn: settings.whatsappOn,
                whatsappSend: settings.whatsappSend,
                requireClientPhone: settings.requireClientPhone,
                // Entrance reader on, paired and heard from. Until then the app offers setup instead of door numbers.
                readerReady: reader,
                // viewerRole/viewerName kept for app builds released before `viewer`.
                viewerRole: access?.roleKey === 'owner' ? 'admin' : access?.roleKey ?? 'admin',
                viewerName,
                viewer,
                // The GymKarta subscription (free | pro | max). "plan" in the app means a membership plan.
                subscription: access?.plan ?? gymPlanOf(gymInfo),
            },
        });
    } catch (error: any) {
        request.log.error(error);
        return reply.status(500).send({ success: false, error: error.message });
    }
};

export const updateGymInfo = async (request: any, reply: any) => {
    try {
        const { gymId } = request.user;
        if (!can(request, 'settings.branch')) return forbid(reply);
        const body = request.body || {};
        const update: Partial<typeof branches.$inferInsert> = { updatedAt: new Date() };
        for (const key of GYM_FIELDS) {
            if (body[key] !== undefined) (update as any)[key] = typeof body[key] === 'string' ? body[key].trim() : body[key];
        }
        if (update.name === '') return reply.status(400).send({ success: false, message: 'Enter the gym name' });
        const [updatedGym] = await db.update(branches).set(update).where(eq(branches.id, gymId)).returning();
        if (!updatedGym) {
            return reply.status(404).send({ success: false, message: 'Gym not found' });
        }
        const receiptBody = body.receipt || {};
        const receipt: Record<string, unknown> = {};
        for (const key of RECEIPT_FIELDS) {
            if (receiptBody[key] !== undefined) receipt[key] = receiptBody[key];
        }
        if (Object.keys(receipt).length) {
            await db.insert(branchSettings)
                .values({ branchId: gymId, ...receipt })
                .onConflictDoUpdate({ target: branchSettings.branchId, set: { ...receipt, updatedAt: new Date() } });
        }
        return reply.send({ success: true, data: { ...serializeGym(updatedGym), receipt: (await settingsOf(gymId)).receipt } });

    } catch (error: any) {
        request.log.error(error);
        return reply.status(500).send({ success: false, error: error.message });
    }
};

export const handleSeedDemoData = async (request: FastifyRequest, reply: FastifyReply) => {
    try {
        const { gymId } = request.user as any;
        if (accessOf(request)?.roleKey !== 'owner') return forbid(reply);
        const { action } = request.body as { action: 'seed' | 'clear' };

        if (!action || !['seed', 'clear'].includes(action)) {
            return reply.status(400).send({ success: false, error: 'Invalid action. Use "seed" or "clear".' });
        }

        const result = action === 'clear'
            ? await clearSeededData(gymId)
            : await seedDemoData(gymId);

        invalidateClientCaches(String(gymId));

        return reply.send({ success: true, data: result });
    } catch (error: any) {
        request.log.error(error);
        return reply.status(500).send({ success: false, error: error.message });
    }
};
