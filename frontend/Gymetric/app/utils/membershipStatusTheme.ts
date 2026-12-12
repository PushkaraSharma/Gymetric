export type MembershipTone = 'active' | 'expiring' | 'expired' | 'trial' | 'upcoming' | 'paused' | 'none'

type ToneColors = {
    label: string
    /** Card wash: strong tint fading into the surface. */
    gradient: [string, string]
    pillBg: string
    pillText: string
    bar: string
}

const LIGHT: Record<MembershipTone, Omit<ToneColors, 'label'>> = {
    active: { gradient: ['#A7F3D0', '#D1FAE5'], pillBg: '#ECFDF5', pillText: '#059669', bar: '#059669' },
    expiring: { gradient: ['#FDE68A', '#FEF3C7'], pillBg: '#FFFBEB', pillText: '#B45309', bar: '#D97706' },
    expired: { gradient: ['#FECDD3', '#FFE4E6'], pillBg: '#FFF1F2', pillText: '#E11D48', bar: '#E11D48' },
    trial: { gradient: ['#C7D2FE', '#E0E7FF'], pillBg: '#E0E7FF', pillText: '#4F46E5', bar: '#4F46E5' },
    upcoming: { gradient: ['#BAE6FD', '#E0F2FE'], pillBg: '#E0F2FE', pillText: '#0369A1', bar: '#0284C7' },
    paused: { gradient: ['#C7D2FE', '#E0E7FF'], pillBg: '#E0E7FF', pillText: '#4F46E5', bar: '#4F46E5' },
    none: { gradient: ['#E2E8F0', '#F1F5F9'], pillBg: '#F1F5F9', pillText: '#64748B', bar: '#94A3B8' },
}

const DARK: Record<MembershipTone, Omit<ToneColors, 'label'>> = {
    active: { gradient: ['#065F46', '#064E3B'], pillBg: '#064E3B', pillText: '#34D399', bar: '#34D399' },
    expiring: { gradient: ['#92400E', '#78350F'], pillBg: '#78350F', pillText: '#FBBF24', bar: '#FBBF24' },
    expired: { gradient: ['#9F1239', '#4C0519'], pillBg: '#4C0519', pillText: '#FB7185', bar: '#FB7185' },
    trial: { gradient: ['#3730A3', '#312E81'], pillBg: '#312E81', pillText: '#A5B4FC', bar: '#818CF8' },
    upcoming: { gradient: ['#075985', '#0C4A6E'], pillBg: '#0C4A6E', pillText: '#7DD3FC', bar: '#38BDF8' },
    paused: { gradient: ['#3730A3', '#312E81'], pillBg: '#312E81', pillText: '#A5B4FC', bar: '#818CF8' },
    none: { gradient: ['#334155', '#1E293B'], pillBg: '#1E293B', pillText: '#94A3B8', bar: '#64748B' },
}

const LABEL: Record<MembershipTone, string> = {
    active: 'Active',
    expiring: 'Expiring soon',
    expired: 'Expired',
    trial: 'Trial',
    upcoming: 'Upcoming',
    paused: 'Paused',
    none: 'No plan',
}

type Input = {
    status?: string | null
    hasPlan?: boolean
    paused?: boolean
    ended?: boolean
    started?: boolean
    daysLeft?: number | null
}

/** Picks one tone from a client's status, preferring the plan's own dates over the stored status. */
export const membershipTone = ({ status, hasPlan = true, paused, ended, started = true, daysLeft }: Input): MembershipTone => {
    if (!hasPlan || status === 'inactive') return 'none'
    if (paused || status === 'paused') return 'paused'
    if (ended || status === 'expired' || status === 'trial_expired') return 'expired'
    if (!started || status === 'future') return 'upcoming'
    if (status === 'trial') return 'trial'
    if (daysLeft != null && daysLeft >= 0 && daysLeft <= 7) return 'expiring'
    return 'active'
}

export const membershipStatusTheme = (input: Input, isDark: boolean): ToneColors & { tone: MembershipTone } => {
    const tone = membershipTone(input)
    const label = tone === 'expired' && input.status?.startsWith('trial') ? 'Trial ended' : LABEL[tone]
    return { tone, label, ...(isDark ? DARK : LIGHT)[tone] }
}
