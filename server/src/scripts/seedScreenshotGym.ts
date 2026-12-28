// Builds a demo gym on the Max plan for store screenshots, in a local PGlite database only.
//
//   PGLITE_DIR=/some/empty/dir npx tsx src/scripts/seedScreenshotGym.ts
//
// Sign in on the app with phone 9000090000 and password demo1234.
import 'dotenv/config';
import bcrypt from 'bcrypt';
import dayjs from 'dayjs';
import { and, eq } from 'drizzle-orm';
import { closeDatabase, openDatabase } from '../db/client.js';
import { attendance, biometricDevices, branches, branchSettings, members, memberships, organizations, payments, users } from '../db/schema.js';
import { ensureRoles } from '../services/access.js';
import { seedDemoData } from '../services/seedDemoDataService.js';

const OWNER_PHONE = '+919000090000';
const OWNER_PASSWORD = 'demo1234';

async function main() {
    if (process.env.DATABASE_URL) throw new Error('Refusing to run against DATABASE_URL: this script is for a local PGlite demo database.');
    if (!process.env.PGLITE_DIR) throw new Error('Set PGLITE_DIR to an empty folder for the demo database.');
    const db = await openDatabase();

    const [existing] = await db.select().from(users).where(eq(users.phoneNumber, OWNER_PHONE)).limit(1);
    if (existing) throw new Error('Demo gym already exists in this database.');

    const [org] = await db.insert(organizations).values({ name: 'Pulse Fitness Studio' }).returning();
    const [gym] = await db.insert(branches).values({
        organizationId: org.id,
        name: 'Pulse Fitness Studio',
        address: 'Sector 29, Gurugram',
        ownerName: 'Rohit Malhotra',
        contactNumber: OWNER_PHONE,
        plan: 'max',
        attendanceEnabled: true,
    }).returning();
    const roleIds = await ensureRoles(gym.id);
    await db.insert(users).values({
        name: 'Rohit Malhotra',
        phoneNumber: OWNER_PHONE,
        passwordHash: await bcrypt.hash(OWNER_PASSWORD, 10),
        role: 'admin',
        roleId: roleIds.owner,
        branchId: gym.id,
        isActive: true,
    });

    console.log(await seedDemoData(gym.id));

    // A paired entrance reader with this morning's gate entries.
    const [device] = await db.insert(biometricDevices).values({
        branchId: gym.id, serialNumber: 'DEMO-READER-001', name: 'Entrance', lastHeartbeatAt: new Date(),
    }).returning();
    const active = await db.select({ id: members.id }).from(members)
        .where(and(eq(members.branchId, gym.id), eq(members.membershipStatus, 'active')));
    const expired = await db.select({ id: members.id }).from(members)
        .where(and(eq(members.branchId, gym.id), eq(members.membershipStatus, 'expired')));
    const morning = dayjs().startOf('day').add(6, 'hour');
    const rows = active.slice(0, 34).map((m, i) => ({
        branchId: gym.id, memberId: m.id, deviceId: device.id, pin: 1001 + i,
        status: 'granted', punchedAt: morning.add(i * 6 + (i % 4), 'minute').toDate(),
    }));
    rows.push(...expired.slice(0, 3).map((m, i) => ({
        branchId: gym.id, memberId: m.id, deviceId: device.id, pin: 1101 + i,
        status: 'denied', denyReason: 'Membership is not active.', punchedAt: morning.add(40 + i * 37, 'minute').toDate(),
    })));
    await db.insert(attendance).values(rows.filter((r) => r.punchedAt <= new Date()));

    // WhatsApp shown as connected (a placeholder number id, so nothing can be sent).
    await db.insert(branchSettings).values({
        branchId: gym.id, whatsappPhoneNumberId: 'demo-number', whatsappAccessToken: 'demo-token', whatsappActive: true,
    }).onConflictDoUpdate({ target: branchSettings.branchId, set: { whatsappPhoneNumberId: 'demo-number', whatsappAccessToken: 'demo-token', whatsappActive: true } });

    // A busy December so far: renewals collected across the month, a few of them today.
    const prices = [1500, 1500, 1500, 4000, 4000, 2500, 6500, 14000];
    const methods = ['UPI', 'UPI', 'UPI', 'Cash', 'Cash', 'Card'];
    const monthStart = dayjs().startOf('month');
    const days = dayjs().diff(monthStart, 'day');
    await db.insert(payments).values(active.slice(0, 46).map((m, i) => ({
        branchId: gym.id, memberId: m.id, amount: prices[i % prices.length], method: methods[i % methods.length],
        remarks: 'Renewal', paidAt: (i < 4 ? dayjs().startOf('day').add(7 + i, 'hour') : monthStart.add(i % days, 'day').add(8 + (i % 10), 'hour')).toDate(),
    })));

    // The same days last month, a little quieter, so the trend reads as healthy growth.
    const lastMonthStart = monthStart.subtract(1, 'month');
    await db.insert(payments).values(active.slice(0, 44).map((m, i) => ({
        branchId: gym.id, memberId: m.id, amount: prices[(i + 3) % prices.length], method: methods[i % methods.length],
        remarks: 'Renewal', paidAt: lastMonthStart.add(i % days, 'day').add(9 + (i % 9), 'hour').toDate(),
    })));

    // A handful of memberships ending this week, for the expiry alert.
    const ending = await db.select({ id: memberships.id }).from(memberships)
        .where(and(eq(memberships.branchId, gym.id), eq(memberships.status, 'active'))).limit(5);
    for (const [i, m] of ending.entries()) {
        await db.update(memberships).set({ endDate: dayjs().startOf('day').add(1 + i, 'day').toDate() }).where(eq(memberships.id, m.id));
    }

    console.log(`Demo gym ${gym.id} ready. Sign in with 9000090000 / ${OWNER_PASSWORD}`);
    await closeDatabase();
}

main().catch(async (e) => { console.error(e); await closeDatabase().catch(() => {}); process.exit(1); });
