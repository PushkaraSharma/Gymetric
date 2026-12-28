// Adds four weeks of gate visits and fingerprint enrolments to the screenshot demo gym.
// Run after seedScreenshotExtras.ts, with the server stopped:
//
//   PGLITE_DIR=/same/dir npx tsx src/scripts/seedScreenshotVisits.ts
import 'dotenv/config';
import dayjs from 'dayjs';
import { and, eq } from 'drizzle-orm';
import { closeDatabase, openDatabase } from '../db/client.js';
import { attendance, biometricDevices, branches, deviceEnrollments, members, staff, staffAttendance } from '../db/schema.js';

// Visits per hour from 5 am to 10 pm: a morning rush and an evening rush.
const HOURLY = [3, 9, 11, 8, 5, 3, 2, 1, 1, 1, 2, 4, 8, 10, 9, 6, 3, 1];

async function main() {
    if (process.env.DATABASE_URL) throw new Error('Refusing to run against DATABASE_URL.');
    if (!process.env.PGLITE_DIR) throw new Error('Set PGLITE_DIR to the demo database folder.');
    const db = await openDatabase();
    const [gym] = await db.select().from(branches).where(eq(branches.name, 'Pulse Fitness Studio')).limit(1);
    if (!gym) throw new Error('Run seedScreenshotGym.ts first.');
    const [device] = await db.select().from(biometricDevices).where(eq(biometricDevices.branchId, gym.id)).limit(1);
    const active = await db.select({ id: members.id }).from(members)
        .where(and(eq(members.branchId, gym.id), eq(members.membershipStatus, 'active')));

    // Fingerprints enrolled for every active member.
    await db.insert(deviceEnrollments).values(active.map((m, i) => ({
        deviceId: device.id, memberId: m.id, pin: 2001 + i, fingerprintStatus: 'enrolled', enrolledAt: dayjs().subtract(20 + (i % 30), 'day').toDate(),
    }))).onConflictDoNothing();

    // 27 past days of entries; Sundays are quieter.
    const rows: (typeof attendance.$inferInsert)[] = [];
    let k = 0;
    for (let day = 1; day <= 27; day++) {
        const d = dayjs().subtract(day, 'day').startOf('day');
        const scale = d.day() === 0 ? 0.4 : d.day() === 6 ? 0.8 : 1;
        HOURLY.forEach((n, h) => {
            const visits = Math.round(n * scale * (0.8 + ((day * 7 + h) % 5) / 10));
            for (let v = 0; v < visits; v++) {
                const m = active[k++ % active.length];
                rows.push({ branchId: gym.id, memberId: m.id, deviceId: device.id, pin: 2001 + active.indexOf(m), status: 'granted', punchedAt: d.add(5 + h, 'hour').add((v * 11 + day) % 60, 'minute').toDate() });
            }
        });
    }
    // This afternoon so far, on top of this morning's entries.
    const today = dayjs().startOf('day');
    for (let h = 12; h <= 17; h++) {
        for (let v = 0; v < HOURLY[h - 5]; v++) {
            const at = today.add(h, 'hour').add(v * 7, 'minute');
            if (at.isAfter(dayjs())) continue;
            const m = active[k++ % active.length];
            rows.push({ branchId: gym.id, memberId: m.id, deviceId: device.id, pin: 2001 + active.indexOf(m), status: 'granted', punchedAt: at.toDate() });
        }
    }
    for (let i = 0; i < rows.length; i += 500) await db.insert(attendance).values(rows.slice(i, i + 500));

    // The evening front-desk shift has started.
    const [rahul] = await db.select().from(staff).where(and(eq(staff.branchId, gym.id), eq(staff.name, 'Rahul Verma'))).limit(1);
    const rahulIn = today.add(13, 'hour').add(56, 'minute');
    if (rahul && rahulIn.isBefore(dayjs())) {
        await db.insert(staffAttendance).values({ branchId: gym.id, staffId: rahul.id, punchedAt: rahulIn.toDate(), source: 'device' });
    }

    console.log(`Added ${rows.length} visits and ${active.length} fingerprint enrolments.`);
    await closeDatabase();
}

main().catch(async (e) => { console.error(e); await closeDatabase().catch(() => {}); process.exit(1); });
