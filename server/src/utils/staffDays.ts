// Timekeeping rules shared by the staff attendance screens and the staff attendance report.
export const LATE_GRACE_MIN = 10;

// A day with no punches counts as absent only once the shift (plus the grace period) has begun, and only if the
// person was already on staff by then. Without a shift the whole day has to pass first. `day` is an IST date.
export const absenceDue = (shiftStart: string | undefined, joinedAt: Date, day: string, now = new Date()) => {
    const dueAt = shiftStart
        ? new Date(`${day}T${shiftStart}:00.000+05:30`).getTime() + LATE_GRACE_MIN * 60_000
        : new Date(`${day}T00:00:00.000+05:30`).getTime() + 86_400_000;
    return dueAt <= now.getTime() && joinedAt.getTime() <= dueAt;
};
