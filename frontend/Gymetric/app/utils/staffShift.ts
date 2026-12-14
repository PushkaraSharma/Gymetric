import { formatTimeOfDay } from '@/utils/time'

// CoreWave's per-shift attendance, as returned by the staff attendance endpoints.
export type StaffShiftStatus = 'present' | 'late' | 'absent' | 'pending'
export type StaffShiftCheckIn = { start: string; end: string; status: StaffShiftStatus; checkIn: string | null; lateMinutes: number }
export type StaffAttendanceStatus = 'present' | 'late' | 'absent' | 'week_off' | 'partial' | 'none'

export const formatLateDuration = (minutes: number) => {
  const hrs = Math.floor(minutes / 60)
  const mins = Math.round(minutes % 60)
  if (hrs > 0 && mins > 0) return `${hrs}hr ${mins} min`
  if (hrs > 0) return `${hrs}hr`
  return `${mins} min`
}

const startMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + (m || 0)
}

const nowMinutes = () => {
  const n = new Date()
  return n.getHours() * 60 + n.getMinutes()
}

export const shiftStatusLabel = (shift: StaffShiftCheckIn) => {
  if (shift.status === 'late') {
    const late = `Late ${formatLateDuration(shift.lateMinutes)}`
    return shift.checkIn ? `In ${formatTimeOfDay(shift.checkIn)} · ${late}` : late
  }
  if (shift.status === 'present') return shift.checkIn ? `In ${formatTimeOfDay(shift.checkIn)}` : 'Present'
  if (shift.status === 'pending') return nowMinutes() >= startMinutes(shift.start) ? 'Not in yet' : 'Upcoming'
  return 'Absent'
}
