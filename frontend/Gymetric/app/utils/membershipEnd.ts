import { addDays, addMonths } from 'date-fns'

// Last day of a plan bought on `start`; mirrors the server's calculateMembershipExpiry
// (months: same date next month minus a day; days: start + days − 1).
export const membershipEndDate = (start: Date, plan?: { durationInMonths?: number; durationInDays?: number } | null) => {
  if (!plan) return null
  if ((plan.durationInMonths ?? 0) > 0) return addDays(addMonths(start, plan.durationInMonths!), -1)
  if ((plan.durationInDays ?? 0) > 0) return addDays(start, plan.durationInDays! - 1)
  return null
}
