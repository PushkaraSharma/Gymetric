import type { Feature } from '@/utils/permissions'

export type ReportKind = 'daybook' | 'joiners-expiries' | 'freezes' | 'staff-attendance' | 'checkins'

// Staff punches need staff logins (Pro) and check-ins come from the entrance reader (Max): on a plan without
// them those reports would always be empty, so they carry the plan tag and open the upgrade sheet instead.
export const REPORT_KINDS: readonly { key: ReportKind; label: string; hint: string; feature?: Feature }[] = [
  { key: 'daybook', label: 'Day book', hint: 'Every payment collected, day by day' },
  { key: 'joiners-expiries', label: 'Joiners & expiries', hint: 'Who joined and whose plan ended' },
  { key: 'freezes', label: 'Freezes', hint: 'Memberships that were paused' },
  { key: 'staff-attendance', label: 'Staff attendance', hint: 'Staff punches in and out', feature: 'staff' },
  { key: 'checkins', label: 'Check-ins', hint: 'Client entries at the reader', feature: 'biometric' },
]
