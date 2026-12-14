import React from 'react'
import { Pressable, View, ViewStyle } from 'react-native'
import { Fingerprint } from 'lucide-react-native'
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
  entries: GateEntry[]
  onOpenClient: (id: string) => void
}

const LIST_LIMIT = 8

// Entries from earlier days carry their date so yesterday's 9 PM doesn't read as tonight.
const entryTime = (iso: string) => {
  const date = new Date(iso)
  const time = formatTimeOfDay(date)
  if (date.toDateString() === new Date().toDateString()) return time
  return `${date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}, ${time}`
}

export function GateEntriesCard({ entries, onOpenClient }: Props) {
  const { themed, theme: { colors, spacing } } = useAppTheme()
  const rows = entries.slice(0, LIST_LIMIT)

  return (
    <View style={[themed($listCard), { marginBottom: 20 }]}>
      {rows.length === 0 ? (
        <Text size="xs" style={{ color: colors.textDim, padding: spacing.md }} text="No check-ins yet." />
      ) : (
        rows.map((entry, index) => {
          const granted = entry.status === 'granted'
          return (
            <Pressable
              key={entry._id}
              style={[themed($row), index === rows.length - 1 && { borderBottomWidth: 0 }]}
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
  )
}

// Max without a working reader: offer setup instead of door numbers stuck at 0.
export function ReaderSetupCard({ onSetup }: { onSetup: () => void }) {
  const { themed, theme: { colors, spacing } } = useAppTheme()
  return (
    <Pressable style={({ pressed }) => [themed($setupCard), { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md, opacity: pressed ? 0.85 : 1 }]} onPress={onSetup}>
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

const $listCard: ThemedStyle<ViewStyle> = ({ colors }) => ({
  backgroundColor: colors.surface,
  borderRadius: 16,
  borderWidth: 1,
  borderColor: colors.border,
  overflow: 'hidden',
})

const $setupCard: ThemedStyle<ViewStyle> = ({ colors, spacing }) => ({
  backgroundColor: colors.surface,
  borderRadius: 16,
  padding: spacing.md,
  borderWidth: 1,
  borderColor: colors.border,
})

const $row: ThemedStyle<ViewStyle> = ({ colors, spacing }) => ({
  flexDirection: 'row',
  alignItems: 'center',
  gap: spacing.sm,
  paddingVertical: spacing.sm,
  paddingHorizontal: spacing.md,
  borderBottomWidth: 1,
  borderBottomColor: colors.border,
})

const $icon: ViewStyle = { width: 28, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center' }
