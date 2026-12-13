// CoreWave's per-shift attendance, as returned by the staff attendance endpoints.
export type StaffShiftStatus = 'present' | 'late' | 'absent' | 'pending'
export type StaffShiftCheckIn = { start: string; end: string; status: StaffShiftStatus; checkIn: string | null; lateMinutes: number }
export type StaffAttendanceStatus = 'present' | 'late' | 'absent' | 'week_off' | 'partial' | 'none'

export const shiftStatusLabel = (shift: StaffShiftCheckIn) =>
  shift.status === 'late' ? `Late ${shift.lateMinutes}m` : shift.status === 'pending' ? 'Upcoming' : shift.status === 'absent' ? 'Absent' : 'Present'
