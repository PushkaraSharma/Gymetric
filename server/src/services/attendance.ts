import { and, desc, eq, gte, inArray, isNotNull, lt, notExists, sql } from "drizzle-orm";
import type { FastifyReply, FastifyRequest } from "fastify";
import { db } from "../db/client.js";
import { attendance, members, membershipMembers, memberships } from "../db/schema.js";
import { can } from "./access.js";
import { getNowIST, parseToISTMidnight } from "../utils/timeUtils.js";

// Ported from CoreWave apps/api/src/attendance.ts: same definitions, GymKarta's {success, data} wrapper.
type Session = { gymId: string };
const sessionOf = (request: FastifyRequest) => request.user as Session;
const NO_ACCESS = "You don't have access to this. Ask the gym owner.";
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
// A safety cap on one day's punch list.
const maxDayPunches = 5000;
const fourHours = 4 * 60 * 60 * 1000;

const kolkataLocal = sql`(${attendance.punchedAt} at time zone 'Asia/Kolkata')`;
const kolkataDay = sql<string>`to_char(${kolkataLocal}, 'YYYY-MM-DD')`;
const kolkataHourSql = sql<number>`extract(hour from ${kolkataLocal})::int`;
const kolkataWeekday = sql<number>`extract(dow from ${kolkataLocal})::int`;

const kolkataDate = (at?: Date) => getNowIST(at).format("YYYY-MM-DD");
const kolkataInstant = (iso: string) => parseToISTMidnight(iso);
// IST has no DST, so a day is always 24 hours.
const addDays = (iso: string, days: number) => kolkataDate(new Date(kolkataInstant(iso).getTime() + days * 86_400_000 + 12 * 3_600_000));

export const attendanceDay = async (request: FastifyRequest, reply: FastifyReply) => {
    if (!can(request, "clients.view")) return reply.status(403).send({ success: false, message: NO_ACCESS });
    const query = request.query as { date?: string; status?: string };
    const today = kolkataDate();
    const date = query.date && datePattern.test(query.date) ? query.date : today;
    const status = query.status === "granted" || query.status === "denied" ? query.status : "all";
    return reply.send({ success: true, data: await buildAttendanceDay(sessionOf(request).gymId, date, status, today) });
};

export const secondVisitsList = async (request: FastifyRequest, reply: FastifyReply) => {
    if (!can(request, "clients.view")) return reply.status(403).send({ success: false, message: NO_ACCESS });
    return reply.send({ success: true, data: await secondVisits(sessionOf(request).gymId) });
};

export const doorAlert = async (request: FastifyRequest, reply: FastifyReply) => {
    if (!can(request, "clients.view")) return reply.status(403).send({ success: false, message: NO_ACCESS });
    return reply.send({ success: true, data: await latestDoorAlert(sessionOf(request).gymId) });
};

async function buildAttendanceDay(branchId: string, date: string, status: "all" | "granted" | "denied", today: string) {
    const yesterday = addDays(today, -1);
    const heatmapStart = addDays(today, -27);
    const trendStart = addDays(date, -6);
    const dayStart = kolkataInstant(date);
    const dayEnd = kolkataInstant(addDays(date, 1));
    const todayStart = kolkataInstant(today);
    const tomorrowStart = kolkataInstant(addDays(today, 1));
    const statsFrom = kolkataInstant(trendStart < yesterday ? trendStart : yesterday);
    const statsTo = kolkataInstant(addDays(date > today ? date : today, 1));
    const inBranch = (from: Date, to: Date) =>
        and(eq(attendance.branchId, branchId), gte(attendance.punchedAt, from), lt(attendance.punchedAt, to));

    const [dayStats, hourRows, heatRows, todayRows, insideRows, dayPunches] = await Promise.all([
        db.select({
            day: kolkataDay,
            status: attendance.status,
            punches: sql<number>`count(*)::int`,
            members: sql<number>`count(distinct ${attendance.memberId})::int`,
            visitors: sql<number>`count(distinct coalesce(${attendance.memberId}::text, ${attendance.id}::text))::int`,
        }).from(attendance).where(inBranch(statsFrom, statsTo)).groupBy(kolkataDay, attendance.status),
        db.select({ hour: kolkataHourSql, granted: sql<number>`count(*)::int` }).from(attendance)
            .where(and(inBranch(dayStart, dayEnd), eq(attendance.status, "granted"))).groupBy(kolkataHourSql),
        db.select({ weekday: kolkataWeekday, hour: kolkataHourSql, count: sql<number>`count(*)::int` }).from(attendance)
            .where(and(inBranch(kolkataInstant(heatmapStart), tomorrowStart), eq(attendance.status, "granted")))
            .groupBy(kolkataWeekday, kolkataHourSql),
        db.select({ memberId: attendance.memberId, punchedAt: attendance.punchedAt }).from(attendance)
            .where(and(inBranch(todayStart, tomorrowStart), eq(attendance.status, "granted"))),
        db.select({ inside: sql<number>`count(distinct ${attendance.memberId})::int` }).from(attendance)
            .where(and(
                eq(attendance.branchId, branchId),
                eq(attendance.status, "granted"),
                isNotNull(attendance.memberId),
                gte(attendance.punchedAt, new Date(Date.now() - 2 * 60 * 60 * 1000)),
            )),
        db.select({
            id: attendance.id,
            memberId: attendance.memberId,
            memberName: members.name,
            status: attendance.status,
            denyReason: attendance.denyReason,
            punchedAt: attendance.punchedAt,
        }).from(attendance)
            .leftJoin(members, eq(members.id, attendance.memberId))
            .where(and(inBranch(dayStart, dayEnd), status === "all" ? undefined : eq(attendance.status, status)))
            .orderBy(desc(attendance.punchedAt))
            .limit(maxDayPunches),
    ]);

    const trendDates = Array.from({ length: 7 }, (_, index) => addDays(date, index - 6));
    const visitorsByDay = new Map<string, number>();
    let deniedToday = 0;
    let deniedYesterday = 0;
    let visitorsYesterday = 0;
    for (const row of dayStats) {
        if (row.status === "denied") {
            if (row.day === today) deniedToday = row.punches;
            if (row.day === yesterday) deniedYesterday = row.punches;
            continue;
        }
        visitorsByDay.set(row.day, row.visitors);
        if (row.day === yesterday) visitorsYesterday = row.members;
    }

    const hourly = Array.from({ length: 24 }, (_, hour) => ({ hour, granted: 0 }));
    for (const row of hourRows) hourly[row.hour].granted = row.granted;

    // The grid shows 5am to 10pm only, as in CoreWave.
    const heatmap = new Map(heatRows.filter((row) => row.hour >= 5 && row.hour <= 22).map((row) => [`${row.weekday}:${row.hour}`, row.count]));

    const todayHours = Array.from({ length: 24 }, () => 0);
    const visitorsToday = new Set<string>();
    const visitsToday = new Map<string, Date[]>();
    let anonymousVisits = 0;
    for (const row of todayRows) {
        todayHours[getNowIST(row.punchedAt).hour()] += 1;
        if (!row.memberId) {
            anonymousVisits += 1;
            continue;
        }
        visitorsToday.add(row.memberId);
        const times = visitsToday.get(row.memberId) ?? [];
        times.push(row.punchedAt);
        visitsToday.set(row.memberId, times);
    }
    const peak = todayHours.reduce((best, count, hour) => (count > best.count ? { hour, count } : best), { hour: -1, count: 0 });
    const [firstVisitsToday, awayIds] = await Promise.all([
        firstEverToday(branchId, [...visitorsToday], today),
        awayMemberIds(branchId, today),
    ]);

    return {
        date,
        punches: dayPunches.map((row) => ({
            id: row.id,
            memberId: row.memberId,
            memberName: row.memberName,
            status: row.status,
            denyReason: row.denyReason,
            punchedAt: row.punchedAt.toISOString(),
        })),
        trend: trendDates.map((day) => ({ date: day, visitors: visitorsByDay.get(day) ?? 0 })),
        live: {
            visitorsToday: visitorsToday.size,
            visitorsYesterday,
            visitsToday: anonymousVisits + [...visitsToday.values()].reduce((sum, times) => sum + countVisits(times), 0),
            insideNow: insideRows[0]?.inside ?? 0,
            deniedToday,
            deniedYesterday,
            peakHour: peak.count > 0 ? peak.hour : null,
            peakCount: peak.count,
            firstVisitsToday,
            away10Days: awayIds.length,
        },
        hourly,
        heatmap: Array.from({ length: 7 }, (_, day) =>
            Array.from({ length: 18 }, (_, index) => {
                const hour = index + 5;
                return { weekday: day, hour, count: heatmap.get(`${day}:${hour}`) ?? 0 };
            }),
        ).flat(),
    };
}

// Away = a plan that is active today and began 10+ days ago (start before the 9-day window), with no granted entry today or in the 9 days before.
async function awayMemberIds(branchId: string, today: string): Promise<string[]> {
    const windowStart = kolkataInstant(addDays(today, -9));
    const windowEnd = kolkataInstant(addDays(today, 1));
    const eligible = await db
        .selectDistinct({ memberId: membershipMembers.memberId })
        .from(membershipMembers)
        .innerJoin(memberships, eq(memberships.id, membershipMembers.membershipId))
        .where(and(
            eq(memberships.branchId, branchId),
            eq(memberships.status, "active"),
            lt(memberships.startDate, windowStart),
            gte(memberships.endDate, kolkataInstant(today)),
            notExists(
                db.select({ one: sql`1` }).from(attendance).where(and(
                    eq(attendance.memberId, membershipMembers.memberId),
                    eq(attendance.branchId, branchId),
                    eq(attendance.status, "granted"),
                    gte(attendance.punchedAt, windowStart),
                    lt(attendance.punchedAt, windowEnd),
                )),
            ),
        ));
    return eligible.map((row) => row.memberId);
}

// A second visit is two granted entries on one IST day at least four hours apart.
// GymKarta plans have no entries-per-day, so CoreWave's "plan allows 2+ a day" exclusion is not applied.
async function secondVisits(branchId: string) {
    const today = kolkataDate();
    const since = addDays(today, -29);
    const doubleDays = await db
        .select({ memberId: attendance.memberId, name: members.name, phone: members.phoneNumber, day: kolkataDay })
        .from(attendance)
        .innerJoin(members, eq(members.id, attendance.memberId))
        .where(and(
            eq(attendance.branchId, branchId),
            eq(attendance.status, "granted"),
            isNotNull(attendance.memberId),
            gte(attendance.punchedAt, kolkataInstant(since)),
            lt(attendance.punchedAt, kolkataInstant(addDays(today, 1))),
        ))
        .groupBy(attendance.memberId, members.name, members.phoneNumber, kolkataDay)
        .having(sql`count(*) >= 2 and max(${attendance.punchedAt}) - min(${attendance.punchedAt}) >= interval '4 hours'`);
    const people = new Map<string, { name: string; phone: string; days: string[] }>();
    for (const row of doubleDays) {
        if (!row.memberId) continue;
        const person = people.get(row.memberId) ?? { name: row.name, phone: row.phone ?? "", days: [] };
        person.days.push(row.day);
        people.set(row.memberId, person);
    }
    const ids = [...people.keys()];
    const plans = ids.length === 0 ? [] : await db
        .select({ memberId: membershipMembers.memberId, planName: memberships.planName, status: memberships.status, endDate: memberships.endDate })
        .from(membershipMembers)
        .innerJoin(memberships, eq(memberships.id, membershipMembers.membershipId))
        .where(and(eq(memberships.branchId, branchId), inArray(membershipMembers.memberId, ids)));
    const openPlan = ["active", "trial", "paused"];
    return [...people].map(([memberId, person]) => {
        const owned = plans.filter((row) => row.memberId === memberId);
        const current = openPlan.map((status) => owned.find((row) => row.status === status)).find((row) => row);
        const label = current ?? owned.sort((left, right) => right.endDate.getTime() - left.endDate.getTime())[0];
        const doubles = person.days.sort();
        return {
            memberId,
            name: person.name,
            phone: person.phone,
            planName: label?.planName ?? null,
            doubleDays: doubles.length,
            lastDoubleDay: doubles[doubles.length - 1],
        };
    }).sort((left, right) => right.doubleDays - left.doubleDays || left.name.localeCompare(right.name));
}

// The newest refused entry in the last 30 minutes, or null.
async function latestDoorAlert(branchId: string) {
    const [door] = await db
        .select({ memberId: attendance.memberId, memberName: members.name, reason: attendance.denyReason, punchedAt: attendance.punchedAt })
        .from(attendance)
        .leftJoin(members, eq(members.id, attendance.memberId))
        .where(and(eq(attendance.branchId, branchId), eq(attendance.status, "denied"), sql`${attendance.punchedAt} > now() - interval '30 minutes'`))
        .orderBy(desc(attendance.punchedAt))
        .limit(1);
    if (!door) return null;
    return {
        memberId: door.memberId,
        memberName: door.memberName ?? "A member",
        reason: door.reason ?? "entry refused",
        minutesAgo: Math.max(1, Math.round((Date.now() - door.punchedAt.getTime()) / 60000)),
        punchedAt: door.punchedAt.toISOString(),
    };
}

// A first-ever visit is today's visitor with no earlier granted punch at this branch.
async function firstEverToday(branchId: string, memberIds: string[], today: string) {
    if (memberIds.length === 0) return 0;
    const [row] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(members)
        .where(and(
            inArray(members.id, memberIds),
            notExists(
                db.select({ one: sql`1` }).from(attendance).where(and(
                    eq(attendance.memberId, members.id),
                    eq(attendance.branchId, branchId),
                    eq(attendance.status, "granted"),
                    lt(attendance.punchedAt, kolkataInstant(today)),
                )),
            ),
        ));
    return row?.count ?? 0;
}

// Entries closer than four hours to the last counted one are the same visit.
function countVisits(times: Date[]) {
    const sorted = [...times].sort((left, right) => left.getTime() - right.getTime());
    let count = 0;
    let last = Number.NEGATIVE_INFINITY;
    for (const time of sorted) {
        if (time.getTime() - last >= fourHours) {
            count += 1;
            last = time.getTime();
        }
    }
    return count;
}
