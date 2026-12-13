import React, { useState } from 'react'
import { Pressable, View, ViewStyle } from 'react-native'
import { Text } from '@/components/Text'
import ProfileInitialLogo from '@/components/ProfileInitialLogo'
import { useAppTheme } from '@/theme/context'
import { ThemedStyle } from '@/theme/types'
import { WEEKDAYS_SHORT } from '@/utils/time'

// Same shape as CoreWave's AttendanceDay, only the fields this header reads.
export type AttendanceInsightsData = {
  live: { visitorsToday: number; visitsToday: number; insideNow: number; deniedToday: number; peakHour: number | null; peakCount: number; firstVisitsToday: number }
  heatmap: { weekday: number; hour: number; count: number }[]
}
export type AwayClient = { _id: string; name: string; days: number | null }

const hourLabel = (hour: number) => `${hour % 12 === 0 ? 12 : hour % 12}${hour >= 12 ? 'pm' : 'am'}`

type Props = { data: AttendanceInsightsData; away: AwayClient[]; onOpenClient: (id: string) => void }

// A few names are enough above the day's check-ins; the rest open on demand.
const AWAY_PREVIEW = 5

export const AttendanceInsights = ({ data, away, onOpenClient }: Props) => {
  const [showAll, setShowAll] = useState(false)
  const { theme: { colors, spacing }, themed } = useAppTheme()
  const { live } = data
  const stats = [
    { label: 'Visitors', value: live.visitorsToday, color: colors.success },
    { label: 'Refused', value: live.deniedToday, color: colors.error },
    { label: 'Second visits', value: Math.max(0, live.visitsToday - live.visitorsToday), color: colors.text },
    { label: 'Here (2h)', value: live.insideNow, color: colors.primary },
  ]
  const max = Math.max(1, ...data.heatmap.map((cell) => cell.count))
  const hours = Array.from({ length: 18 }, (_, index) => index + 5)

  return (
    <View style={{ gap: spacing.sm, marginBottom: spacing.sm }}>
      <View style={themed($card)}>
        <View style={{ flexDirection: 'row' }}>
          {stats.map((item) => (
            <View key={item.label} style={{ flex: 1, alignItems: 'center' }}>
              <Text weight="bold" size="lg" style={{ color: item.color }} text={String(item.value)} />
              <Text size="xxs" style={{ color: colors.textDim }} text={item.label} />
            </View>
          ))}
        </View>
        <Text
          size="xxs"
          style={{ color: colors.textDim, marginTop: spacing.xs }}
          text={`${live.peakHour !== null ? `Peak ${hourLabel(live.peakHour)} · ${live.peakCount} in` : 'No peak yet today'} · ${live.firstVisitsToday} first-ever visit${live.firstVisitsToday === 1 ? '' : 's'}`}
        />
      </View>

      <View style={themed($card)}>
        <Text weight="semiBold" size="xs" text="Busy hours, last 28 days" />
        <View style={{ marginTop: spacing.xs, gap: 2 }}>
          {WEEKDAYS_SHORT.map((label, weekday) => (
            <View key={label} style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
              <Text size="xxs" style={{ width: 28, color: colors.textDim }} text={label} />
              {hours.map((hour) => {
                const count = data.heatmap.find((cell) => cell.weekday === weekday && cell.hour === hour)?.count ?? 0
                return <View key={hour} style={{ flex: 1, height: 14, borderRadius: 3, backgroundColor: count ? colors.primary : colors.border, opacity: count ? 0.2 + 0.8 * (count / max) : 0.5 }} />
              })}
            </View>
          ))}
          <View style={{ flexDirection: 'row', marginLeft: 30, justifyContent: 'space-between' }}>
            {[5, 9, 13, 17, 22].map((hour) => <Text key={hour} size="xxs" style={{ color: colors.textDim }} text={hourLabel(hour)} />)}
          </View>
        </View>
      </View>

      {away.length > 0 ? (
        <View style={themed($card)}>
          <Text weight="semiBold" size="xs" text={`Away 10+ days (${away.length})`} />
          {away.slice(0, showAll ? away.length : AWAY_PREVIEW).map((client) => (
            <Pressable key={client._id} style={themed($awayRow)} onPress={() => onOpenClient(client._id)}>
              <ProfileInitialLogo name={client.name} size={32} sideMargin={false} />
              <Text style={{ flex: 1 }} numberOfLines={1} text={client.name} />
              <Text size="xxs" style={{ color: colors.textDim }} text={client.days === null ? 'Never visited' : `${client.days}d ago`} />
            </Pressable>
          ))}
          {away.length > AWAY_PREVIEW ? (
            <Pressable onPress={() => setShowAll((v) => !v)} hitSlop={8}>
              <Text size="xs" weight="semiBold" style={{ color: colors.tint, marginTop: spacing.xs }} text={showAll ? 'Show less' : `Show all ${away.length}`} />
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  )
}

const $card: ThemedStyle<ViewStyle> = ({ colors, spacing }) => ({
  padding: spacing.sm,
  borderRadius: 16,
  backgroundColor: colors.surface,
  borderWidth: 1,
  borderColor: colors.border,
})

const $awayRow: ThemedStyle<ViewStyle> = ({ spacing }) => ({
  flexDirection: 'row',
  alignItems: 'center',
  gap: spacing.sm,
  paddingTop: spacing.xs,
})
