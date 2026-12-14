import React from 'react'
import { Pressable, View, ViewStyle } from 'react-native'
import { DoorOpen, Fingerprint, Users } from 'lucide-react-native'
import { Text } from '@/components/Text'
import { useAppTheme } from '@/theme/context'
import { ThemedStyle } from '@/theme/types'
import { formatTimeOfDay } from '@/utils/time'

export type GateEntry = {
  _id: string
  memberId?: string | null
  name?: string | null
  status: 'granted' | 'denied' | string
  denyReason?: string | null
  punchedAt: string
}

type Props = {
  checkedInToday: number
  activeMembers: number
  uniqueVisitorsThisMonth: number
  entries: GateEntry[]
  onOpenAttendance: () => void
  onOpenClient: (id: string) => void
}

// Entries from earlier days carry their date so yesterday's 9 PM doesn't read as tonight.
const entryTime = (iso: string) => {
  const date = new Date(iso)
  const time = formatTimeOfDay(date)
  if (date.toDateString() === new Date().toDateString()) return time
  return `${date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}, ${time}`
}

// Max: the door numbers from CoreWave's dashboard (checked in today, unique visitors, gate entries).
export function DoorCard({ checkedInToday, activeMembers, uniqueVisitorsThisMonth, entries, onOpenAttendance, onOpenClient }: Props) {
  const { themed, theme: { colors, spacing } } = useAppTheme()
  const share = activeMembers > 0 ? `${Math.round((checkedInToday / activeMembers) * 100)}% of active` : 'of active'
  const stats = [
    { label: 'Checked in today', value: checkedInToday, detail: share, icon: DoorOpen, color: colors.success },
    { label: 'Unique visitors', value: uniqueVisitorsThisMonth, detail: 'this month', icon: Users, color: colors.palette.indigo500 },
  ]

  return (
    <View style={{ marginBottom: spacing.md }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: spacing.md }}>
        {stats.map(({ label, value, detail, icon: Icon, color }) => (
          <Pressable key={label} style={({ pressed }) => [themed($tile), { opacity: pressed ? 0.8 : 1 }]} onPress={onOpenAttendance}>
            <View style={[$icon, { backgroundColor: color + '15' }]}>
              <Icon size={20} color={color} />
            </View>
            <Text style={{ fontSize: 24, fontWeight: '700', color: colors.text, marginTop: 12, marginBottom: 4 }} text={String(value)} />
            <Text style={{ fontSize: 11, color: colors.textDim, letterSpacing: 0.3 }} text={label} />
            <Text size="xxs" style={{ color: colors.textDim }} text={detail} />
          </Pressable>
        ))}
      </View>

      <View style={themed($card)}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text weight="semiBold" text="Gate entries" />
          <Pressable onPress={onOpenAttendance} hitSlop={8}>
            <Text size="xs" weight="semiBold" style={{ color: colors.primary }} text="View all" />
          </Pressable>
        </View>
        {entries.length === 0 ? (
          <Text size="xs" style={{ color: colors.textDim, marginTop: spacing.sm }} text="No check-ins yet." />
        ) : (
          entries.slice(0, 5).map((entry) => {
            const granted = entry.status === 'granted'
            return (
              <Pressable
                key={entry._id}
                style={themed($row)}
                disabled={!entry.memberId}
                onPress={() => entry.memberId && onOpenClient(entry.memberId)}
              >
                <View style={{ flex: 1 }}>
                  <Text size="sm" weight="medium" numberOfLines={1} text={entry.name ?? 'Unknown finger'} />
                  <Text size="xxs" style={{ color: granted ? colors.textDim : colors.error }} text={granted ? 'Door opened' : entry.denyReason ?? 'Refused'} />
                </View>
                <Text size="xs" style={{ color: colors.textDim }} text={entryTime(entry.punchedAt)} />
              </Pressable>
            )
          })
        )}
      </View>
    </View>
  )
}

// Max without a working reader: offer setup instead of door numbers stuck at 0.
export function ReaderSetupCard({ onSetup }: { onSetup: () => void }) {
  const { themed, theme: { colors, spacing } } = useAppTheme()
  return (
    <Pressable style={({ pressed }) => [themed($card), { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md, opacity: pressed ? 0.85 : 1 }]} onPress={onSetup}>
      <View style={[$icon, { backgroundColor: colors.primaryBackground }]}>
        <Fingerprint size={20} color={colors.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text weight="semiBold" text="Set up the entrance reader" />
        <Text size="xs" style={{ color: colors.textDim, marginTop: 2 }} text="Connect your fingerprint reader to see check-ins, visitors and gate entries here." />
        <Text size="xs" weight="semiBold" style={{ color: colors.primary, marginTop: spacing.xs }} text="Set up reader" />
      </View>
    </Pressable>
  )
}

const $tile: ThemedStyle<ViewStyle> = ({ colors, spacing }) => ({
  backgroundColor: colors.surface,
  width: '48%',
  borderRadius: 20,
  padding: spacing.md,
  borderWidth: 1,
  borderColor: colors.border,
})

const $card: ThemedStyle<ViewStyle> = ({ colors, spacing }) => ({
  backgroundColor: colors.surface,
  borderRadius: 20,
  padding: spacing.md,
  borderWidth: 1,
  borderColor: colors.border,
})

const $row: ThemedStyle<ViewStyle> = ({ colors, spacing }) => ({
  flexDirection: 'row',
  alignItems: 'center',
  gap: spacing.sm,
  paddingVertical: spacing.sm,
  borderBottomWidth: 1,
  borderBottomColor: colors.border,
})

const $icon: ViewStyle = { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' }
