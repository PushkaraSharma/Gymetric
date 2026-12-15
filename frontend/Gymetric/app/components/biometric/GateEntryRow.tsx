import React from 'react'
import { Pressable, View, ViewStyle, TextStyle } from 'react-native'
import { Text } from '@/components/Text'
import ProfileInitialLogo from '@/components/ProfileInitialLogo'
import { useAppTheme } from '@/theme/context'
import { ThemedStyle } from '@/theme/types'
import { formatTimeOfDay } from '@/utils/time'

export type GateEntry = {
  _id: string
  memberId?: string | null
  name?: string | null
  profilePicture?: string | null
  status: 'granted' | 'denied' | string
  denyReason?: string | null
  punchedAt: string
}

type Props = {
  entry: GateEntry
  onOpenClient: (id: string) => void
  // When the list spans more than today, show the date next to the time (same idea as Activity's relative time).
  showDate?: boolean
  grouped?: boolean
  showDivider?: boolean
}

const entryTime = (iso: string, showDate?: boolean) => {
  const date = new Date(iso)
  const time = formatTimeOfDay(date)
  if (!showDate && date.toDateString() === new Date().toDateString()) return time
  return `${date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}, ${time}`
}

// Same paddings, type sizes and grouped-card treatment as ActivityCard.
export function GateEntryRow({ entry, onOpenClient, showDate, grouped, showDivider }: Props) {
  const { themed, theme: { colors } } = useAppTheme()
  const granted = entry.status === 'granted'
  const name = entry.name ?? 'Unknown finger'

  return (
    <Pressable
      style={[themed($row), grouped && themed($grouped), grouped && showDivider && themed($divider)]}
      disabled={!entry.memberId}
      onPress={() => entry.memberId && onOpenClient(entry.memberId)}
    >
      <View style={themed($avatar)}>
        <ProfileInitialLogo name={name} imageUrl={entry.profilePicture ?? undefined} size={36} sideMargin={false} />
      </View>
      <View style={$content}>
        <Text style={themed($title)} numberOfLines={1} text={name} />
        <Text
          style={[themed($desc), !granted && { color: colors.error }]}
          numberOfLines={1}
          text={granted ? 'Door opened' : entry.denyReason ?? 'Refused'}
        />
      </View>
      <Text style={themed($time)} text={entryTime(entry.punchedAt, showDate)} />
    </Pressable>
  )
}

const $row: ThemedStyle<ViewStyle> = ({ colors, spacing }) => ({
  flexDirection: 'row',
  alignItems: 'center',
  backgroundColor: colors.surface,
  paddingVertical: spacing.sm,
  paddingHorizontal: spacing.md,
})

const $grouped: ThemedStyle<ViewStyle> = () => ({
  backgroundColor: 'transparent',
})

const $divider: ThemedStyle<ViewStyle> = ({ colors }) => ({
  borderTopWidth: 1,
  borderTopColor: colors.border,
})

const $avatar: ThemedStyle<ViewStyle> = () => ({
  marginRight: 12,
})

const $content: ViewStyle = { flex: 1 }

const $title: ThemedStyle<TextStyle> = ({ typography, colors }) => ({
  fontWeight: typography.semiBold,
  fontSize: 14,
  lineHeight: 19,
  color: colors.text,
})

const $desc: ThemedStyle<TextStyle> = ({ colors }) => ({
  fontSize: 12,
  lineHeight: 16,
  color: colors.textDim,
})

const $time: ThemedStyle<TextStyle> = ({ colors }) => ({
  fontSize: 11,
  lineHeight: 16,
  color: colors.textDim,
  marginLeft: 8,
})
