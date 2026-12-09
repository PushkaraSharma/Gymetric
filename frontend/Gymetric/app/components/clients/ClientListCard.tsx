import React from 'react'
import { Pressable, View, ViewStyle } from 'react-native'
import { Text } from '@/components/Text'
import { useAppTheme } from '@/theme/context'
import { ThemedStyle } from '@/theme/types'
import ProfileInitialLogo from '@/components/ProfileInitialLogo'
import { differenceInCalendarDays, format, parseISO } from 'date-fns'
import { formatPhone } from '@/utils/Helper'

type Props = {
    client: any
    onPress: () => void
    /** Rounds the top or bottom corners so a run of rows reads as one block. */
    first?: boolean
    last?: boolean
    /** Why this client needs attention, shown in place of the plan line. */
    note?: { text: string; tone: 'warning' | 'error' }
    /** Quick action shown in place of the status. */
    action?: { label: string; onPress: () => void }
}

const STATUS_LABEL: Record<string, string> = {
    active: 'Active',
    trial: 'Trial',
    future: 'Upcoming',
    paused: 'Paused',
    expired: 'Expired',
    trial_expired: 'Trial ended',
}

/** One client in the Clients list: avatar, name, phone, plan line, and a status or quick action. */
export function ClientListCard({ client, onPress, first, last, note, action }: Props) {
    const { theme: { colors }, themed } = useAppTheme()

    const statusColor = (() => {
        switch (client.membershipStatus) {
            case 'active': return colors.success
            case 'trial':
            case 'paused': return colors.primary
            case 'expired':
            case 'trial_expired': return colors.error
            default: return colors.textDim
        }
    })()

    const endDate = client.activeMembership?.endDate ? parseISO(client.activeMembership.endDate) : null
    const daysLeft = endDate ? differenceInCalendarDays(endDate, new Date()) : null
    const active = client.membershipStatus === 'active'
    const endingSoon = active && daysLeft !== null && daysLeft >= 0 && daysLeft <= 7
    const planName = client.activeMembership?.planName
    const balance = client.balance || 0

    const planLine = note ? (
        <Text size="xxs" weight="medium" style={{ color: note.tone === 'error' ? colors.error : colors.warning }}>{note.text}</Text>
    ) : endingSoon ? (
        <Text size="xxs" weight="medium" style={{ color: colors.warning }}>{daysLeft === 0 ? 'Ends today' : `${daysLeft}d left`}</Text>
    ) : active && endDate ? (
        `ends ${format(endDate, 'd MMM')}`
    ) : null

    return (
        <Pressable
            onPress={onPress}
            style={({ pressed }) => [
                themed($row),
                first && $first,
                last && $last,
                !last && { borderBottomWidth: 0 },
                pressed && { backgroundColor: colors.palette.slate100 },
            ]}
        >
            <ProfileInitialLogo name={client.name} size={40} imageUrl={client.profilePicture} sideMargin={false} />
            <View style={{ flex: 1, minWidth: 0 }}>
                <Text weight="semiBold" size="sm" numberOfLines={1}>{client.name}</Text>
                <Text size="xxs" style={{ color: colors.textDim }}>{formatPhone(client.phoneNumber)}</Text>
                {planName || planLine ? (
                    <Text size="xxs" numberOfLines={2} style={{ color: colors.textDim }}>
                        {planName ?? ''}{planName && planLine ? ' · ' : ''}{planLine}
                    </Text>
                ) : null}
            </View>
            {action ? (
                <Pressable onPress={action.onPress} hitSlop={6} style={[$actionPill, { borderColor: colors.primary }]}>
                    <Text size="xs" weight="semiBold" style={{ color: colors.primary }}>{action.label}</Text>
                </Pressable>
            ) : (
                <View style={{ alignItems: 'flex-end', gap: 2 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                        <View style={[$dot, { backgroundColor: statusColor }]} />
                        <Text size="xxs" weight="medium" style={{ color: statusColor }}>
                            {STATUS_LABEL[client.membershipStatus] ?? client.membershipStatus}
                        </Text>
                    </View>
                    {balance > 0 ? (
                        <Text size="xxs" weight="semiBold" style={{ color: colors.error }}>₹{balance.toLocaleString('en-IN')} due</Text>
                    ) : null}
                </View>
            )}
        </Pressable>
    )
}

const $row: ThemedStyle<ViewStyle> = ({ colors, spacing }) => ({
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.sm,
    paddingVertical: 10,
})

const $first: ViewStyle = { borderTopLeftRadius: 16, borderTopRightRadius: 16 }
const $last: ViewStyle = { borderBottomLeftRadius: 16, borderBottomRightRadius: 16, marginBottom: 12 }

const $dot: ViewStyle = { width: 7, height: 7, borderRadius: 4 }

const $actionPill: ViewStyle = {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1.5,
}
