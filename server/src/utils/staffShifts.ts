// Per-shift staff attendance, ported from CoreWave (apps/api/src/staff.ts classifyDay + packages/shared staffShiftWindows).
// Keep the statuses, window and late rules identical there; check-in only, no grace period.
export type StaffShift = { start: string; end: string };
export type StaffAttendanceStatus = "present" | "late" | "absent" | "week_off" | "partial" | "none";
export type StaffShiftStatus = "present" | "late" | "absent" | "pending";
export type StaffShiftCheckIn = { start: string; end: string; status: StaffShiftStatus; checkIn: string | null; lateMinutes: number };
export type StaffTimesheetRow = {
    staffId: string;
    name: string;
    present: number;
    late: number;
    absent: number;
    weekOff: number;
    partial: number;
    workedMinutes: number;
};
export type DayFacts = {
    status: StaffAttendanceStatus;
    workedMinutes: number;
    lateMinutes: number;
    shifts: StaffShiftCheckIn[];
};

const IST_OFFSET_MS = 330 * 60 * 1000;

export const istDayIso = (date: Date) => new Date(date.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);

export const istClockMinutes = (date: Date) => {
    const shifted = new Date(date.getTime() + IST_OFFSET_MS);
    return shifted.getUTCHours() * 60 + shifted.getUTCMinutes();
};

export const clockToMinutes = (value: string) => {
    const match = /^(\d{1,2}):(\d{2})/.exec(value.trim());
    if (!match) return null;
    const hour = Number(match[1]);
    const minute = Number(match[2]);
    if (hour > 23 || minute > 59) return null;
    return hour * 60 + minute;
};

export const eachIsoDay = (from: string, to: string) => {
    const days: string[] = [];
    const end = new Date(`${to}T00:00:00Z`).getTime();
    for (let t = new Date(`${from}T00:00:00Z`).getTime(); t <= end; t += 86_400_000) days.push(new Date(t).toISOString().slice(0, 10));
    return days;
};

const weekdayOf = (dayIso: string) => new Date(`${dayIso}T00:00:00Z`).getUTCDay(); // 0 = Sunday

// Check-in opens 60 minutes before the shift, never before midnight or the previous shift's end.
const staffShiftWindows = (shifts: StaffShift[]) => {
    const ordered = shifts
        .map((shift) => ({ start: shift.start.slice(0, 5), end: shift.end.slice(0, 5), begin: clockToMinutes(shift.start), close: clockToMinutes(shift.end) }))
        .filter((s): s is { start: string; end: string; begin: number; close: number } => s.begin !== null && s.close !== null && s.close > s.begin)
        .sort((a, b) => a.begin - b.begin);
    let previousEnd = 0;
    return ordered.map((shift) => {
        const open = Math.max(previousEnd, shift.begin - 60);
        previousEnd = shift.close;
        return { ...shift, open };
    });
};

// The earliest punch inside a shift's window is that shift's check-in; a punch after the shift start is late by the
// exact minutes. With no shifts, or on a week-off, any punch counts as present for the day.
export const classifyDay = (dayIso: string, punches: Date[], shifts: StaffShift[], weekOffs: number[], today: string, nowMinutes: number): DayFacts => {
    const isWeekOff = weekOffs.includes(weekdayOf(dayIso));
    const windows = isWeekOff ? [] : staffShiftWindows(shifts);
    if (windows.length === 0) {
        if (punches.length === 0) {
            const status: StaffAttendanceStatus = isWeekOff ? "week_off" : dayIso >= today ? "none" : "absent";
            return { status, workedMinutes: 0, lateMinutes: 0, shifts: [] };
        }
        return { status: "present", workedMinutes: 0, lateMinutes: 0, shifts: [] };
    }

    const isToday = dayIso === today;
    const isFuture = dayIso > today;
    const shiftRows: StaffShiftCheckIn[] = windows.map((window) => {
        const check = punches
            .filter((punch) => {
                const minute = istClockMinutes(punch);
                return minute >= window.open && minute <= window.close;
            })
            .sort((a, b) => a.getTime() - b.getTime())[0];
        if (!check) {
            const ended = !isFuture && (!isToday || nowMinutes > window.close);
            return { start: window.start, end: window.end, status: ended ? "absent" : "pending", checkIn: null, lateMinutes: 0 };
        }
        const lateMinutes = Math.max(0, istClockMinutes(check) - window.begin);
        return { start: window.start, end: window.end, status: lateMinutes > 0 ? "late" : "present", checkIn: check.toISOString(), lateMinutes };
    });

    const attended = shiftRows.filter((row) => row.status === "present" || row.status === "late");
    const missed = shiftRows.filter((row) => row.status === "absent");
    let status: StaffAttendanceStatus = "none";
    if (attended.length === 0 && missed.length > 0) status = "absent";
    else if (attended.length > 0 && missed.length > 0) status = "partial";
    else if (attended.length > 0 && shiftRows.some((row) => row.status === "late")) status = "late";
    else if (attended.length > 0) status = "present";

    const workedMinutes = shiftRows.reduce((sum, row) => {
        if (row.status !== "present" && row.status !== "late") return sum;
        const start = clockToMinutes(row.start);
        const end = clockToMinutes(row.end);
        return start === null || end === null ? sum : sum + (end - start);
    }, 0);
    const lateMinutes = shiftRows.reduce((sum, row) => sum + row.lateMinutes, 0);
    return { status, workedMinutes, lateMinutes, shifts: shiftRows };
};

export const emptyRow = (staffId: string, name: string): StaffTimesheetRow => ({ staffId, name, present: 0, late: 0, absent: 0, weekOff: 0, partial: 0, workedMinutes: 0 });

export const tally = (row: StaffTimesheetRow, day: { status: StaffAttendanceStatus; workedMinutes: number }) => {
    if (day.status === "present" || day.status === "late") row.present += 1;
    if (day.status === "late") row.late += 1;
    if (day.status === "absent") row.absent += 1;
    if (day.status === "partial") row.partial += 1;
    if (day.status === "week_off") row.weekOff += 1;
    row.workedMinutes += day.workedMinutes;
};

// A person is not marked absent for days before they were added.
export const beforeJoined = (dayIso: string, joinedAt: Date) => dayIso < istDayIso(joinedAt);

// Summary for [from, to] from the live (non-voided) punches, one row per person; shared by the summary route and the report.
export const timesheetRow = (
    person: { id: string; name: string; shifts: StaffShift[]; weekOffs: number[]; createdAt: Date },
    punches: Date[],
    from: string,
    to: string,
    now = new Date(),
) => {
    const row = emptyRow(person.id, person.name);
    const today = istDayIso(now);
    const nowMinutes = istClockMinutes(now);
    const byDay = new Map<string, Date[]>();
    for (const p of punches) byDay.set(istDayIso(p), [...(byDay.get(istDayIso(p)) ?? []), p]);
    for (const day of eachIsoDay(from, to)) {
        if (beforeJoined(day, person.createdAt)) continue;
        tally(row, classifyDay(day, byDay.get(day) ?? [], person.shifts, person.weekOffs, today, nowMinutes));
    }
    return row;
};
