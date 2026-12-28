// Adds WhatsApp chats, a split payment and staff with shift punches to the screenshot demo gym.
// Run after seedScreenshotGym.ts, with the server stopped (PGlite allows one process):
//
//   PGLITE_DIR=/same/dir npx tsx src/scripts/seedScreenshotExtras.ts
import 'dotenv/config';
import dayjs from 'dayjs';
import { and, eq } from 'drizzle-orm';
import { closeDatabase, openDatabase } from '../db/client.js';
import { branches, members, messageLogs, payments, paymentSplits, staff, staffAttendance, users } from '../db/schema.js';
import { ensureRoles } from '../services/access.js';
import { legacyRoleFor } from '../utils/permissions.js';

async function main() {
    if (process.env.DATABASE_URL) throw new Error('Refusing to run against DATABASE_URL.');
    if (!process.env.PGLITE_DIR) throw new Error('Set PGLITE_DIR to the demo database folder.');
    const db = await openDatabase();
    const [gym] = await db.select().from(branches).where(eq(branches.name, 'Pulse Fitness Studio')).limit(1);
    if (!gym) throw new Error('Run seedScreenshotGym.ts first.');
    const [owner] = await db.select().from(users).where(eq(users.phoneNumber, '+919000090000')).limit(1);

    const active = await db.select().from(members).where(and(eq(members.branchId, gym.id), eq(members.membershipStatus, 'active')));
    const expired = await db.select().from(members).where(and(eq(members.branchId, gym.id), eq(members.membershipStatus, 'expired')));
    const first = (m: typeof members.$inferSelect) => m.name.split(' ')[0];
    const now = dayjs();
    const at = (minutesAgo: number) => now.subtract(minutesAgo, 'minute').toDate();

    // WhatsApp: automatic welcome, receipt, renewal and expiry messages, plus a few replies.
    const msgs: (typeof messageLogs.$inferInsert)[] = [];
    const out = (m: typeof members.$inferSelect, body: string, template: string, minutesAgo: number, status = 'read') =>
        msgs.push({ branchId: gym.id, memberId: m.id, phone: m.phoneNumber, direction: 'out', body, template, status, sentAt: at(minutesAgo) });
    const inn = (m: typeof members.$inferSelect, body: string, minutesAgo: number, seen = true) =>
        msgs.push({ branchId: gym.id, memberId: m.id, phone: m.phoneNumber, direction: 'in', body, status: 'received', sentAt: at(minutesAgo), seenAt: seen ? at(minutesAgo - 1) : null });

    const [a, b, c, d, e, f] = active;
    const [x, y] = expired;
    out(a, `Hi ${first(a)}, your membership at Pulse Fitness Studio ends on ${now.add(2, 'day').format('D MMM')}. Renew at the desk or pay by UPI to keep training without a break.`, 'renewal', 300);
    inn(a, 'Thanks for the reminder! Will renew tomorrow morning 👍', 12, false);
    out(b, `Hi ${first(b)}, we received ₹4,000 for your Quarterly plan at Pulse Fitness Studio. Your receipt is attached. See you at the gym!`, 'renewal_complete_with_receipt', 25);
    inn(b, 'Got it, thank you 🙏', 20);
    out(x, `Hi ${first(x)}, your plan at Pulse Fitness Studio expired on ${now.subtract(4, 'day').format('D MMM')}. Reply here or visit the desk to renew.`, 'expired', 55, 'delivered');
    out(c, `Welcome to Pulse Fitness Studio, ${first(c)}! Your Monthly plan is active till ${now.add(1, 'month').format('D MMM YYYY')}. Your receipt is attached.`, 'onboarding_with_receipt', 95);
    inn(c, 'Excited to start! What time does the gym open on Sunday?', 90, false);
    msgs.push({ branchId: gym.id, memberId: c.id, phone: c.phoneNumber, direction: 'out', body: 'Hi! We open at 7 am on Sundays. See you there 💪', status: 'read', sentByUserId: owner.id, sentAt: at(80) });
    out(d, `Hi ${first(d)}, your membership at Pulse Fitness Studio ends on ${now.add(3, 'day').format('D MMM')}. Renew at the desk or pay by UPI to keep training without a break.`, 'renewal', 180);
    out(e, `Hi ${first(e)}, we received ₹1,500 for your Monthly plan at Pulse Fitness Studio. Your receipt is attached.`, 'renewal_complete_with_receipt', 240);
    out(y, `Hi ${first(y)}, your plan at Pulse Fitness Studio expired on ${now.subtract(6, 'day').format('D MMM')}. Reply here or visit the desk to renew.`, 'expired', 400, 'delivered');
    out(f, `Hi ${first(f)}, your invoice of ₹2,500 from Pulse Fitness Studio is attached. Thank you!`, 'payment_invoice', 600);
    await db.insert(messageLogs).values(msgs);

    // A split payment collected this morning: part cash, part UPI.
    const [split] = await db.insert(payments).values({
        branchId: gym.id, memberId: active[6].id, amount: 6500, method: 'Split', remarks: 'Half-yearly renewal',
        paidAt: now.startOf('day').add(11, 'hour').toDate(), collectedByUserId: owner.id,
    }).returning();
    await db.insert(paymentSplits).values([
        { paymentId: split.id, method: 'Cash', amount: 2000 },
        { paymentId: split.id, method: 'UPI', amount: 4500 },
    ]);

    // Staff with shifts and today's punches.
    const roleIds = await ensureRoles(gym.id);
    const team = [
        { name: 'Simran Kaur', phone: '+919000090001', key: 'manager', shifts: [{ start: '06:00', end: '14:00' }], ins: [[5, 52]] },
        { name: 'Arjun Mehta', phone: '+919000090002', key: 'front_desk', shifts: [{ start: '06:00', end: '13:00' }], ins: [[6, 4]] },
        { name: 'Vikram Singh', phone: '+919000090003', key: 'trainer', shifts: [{ start: '06:00', end: '10:00' }, { start: '17:00', end: '21:00' }], ins: [[5, 58], [10, 2]] },
        { name: 'Pooja Sharma', phone: '+919000090004', key: 'trainer', shifts: [{ start: '07:00', end: '12:00' }], ins: [[7, 21]] },
        { name: 'Rahul Verma', phone: '+919000090005', key: 'front_desk', shifts: [{ start: '14:00', end: '22:00' }], ins: [] },
    ];
    for (const t of team) {
        const [u] = await db.insert(users).values({
            branchId: gym.id, phoneNumber: t.phone, name: t.name, role: legacyRoleFor(t.key), roleId: roleIds[t.key], isActive: true,
        }).returning();
        const [s] = await db.insert(staff).values({
            branchId: gym.id, userId: u.id, name: t.name, phone: t.phone, role: legacyRoleFor(t.key), shifts: t.shifts, weekOffs: [0],
        }).returning();
        const punches = t.ins.map(([h, m]) => now.startOf('day').add(h, 'hour').add(m, 'minute').toDate()).filter((d) => d <= new Date());
        if (punches.length) {
            await db.insert(staffAttendance).values(punches.map((p) => ({ branchId: gym.id, staffId: s.id, punchedAt: p, source: 'device', createdByUserId: owner.id })));
        }
        // Earlier days this week, so the month view has history.
        for (let day = 1; day <= 6; day++) {
            const d = now.subtract(day, 'day').startOf('day');
            if (d.day() === 0 || !t.ins.length) continue;
            const start = t.shifts[0].start.split(':').map(Number);
            const end = t.shifts[t.shifts.length - 1].end.split(':').map(Number);
            await db.insert(staffAttendance).values([
                { branchId: gym.id, staffId: s.id, punchedAt: d.add(start[0], 'hour').add(start[1] - 5 + (day % 9), 'minute').toDate(), source: 'device' },
                { branchId: gym.id, staffId: s.id, punchedAt: d.add(end[0], 'hour').add(end[1] + (day % 7), 'minute').toDate(), source: 'device' },
            ]);
        }
    }

    console.log(`Added ${msgs.length} WhatsApp messages, 1 split payment and ${team.length} staff.`);
    await closeDatabase();
}

main().catch(async (e) => { console.error(e); await closeDatabase().catch(() => {}); process.exit(1); });
