import React from 'react'
import { Pressable, View, ViewStyle } from 'react-native'
import { Fingerprint } from 'lucide-react-native'
import { Text } from '@/components/Text'
import { GateEntryRow, type GateEntry } from '@/components/biometric/GateEntryRow'
import { useAppTheme } from '@/theme/context'
import { ThemedStyle } from '@/theme/types'

export type { GateEntry }

type Props = {
  entries: GateEntry[]
  onOpenClient: (id: string) => void
}

const LIST_LIMIT = 8

export function GateEntriesCard({ entries, onOpenClient }: Props) {
  const { themed, theme: { colors, spacing } } = useAppTheme()
  const rows = entries.slice(0, LIST_LIMIT)

  return (
    <View style={[themed($listCard), { marginBottom: 20 }]}>
      {rows.length === 0 ? (
        <Text size="xs" style={{ color: colors.textDim, padding: spacing.md }} text="No check-ins yet." />
      ) : (
        rows.map((entry, index) => (
          <GateEntryRow
            key={entry._id}
            entry={entry}
            onOpenClient={onOpenClient}
            grouped
            showDivider={index > 0}
          />
        ))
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

const $icon: ViewStyle = { width: 28, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center' }
