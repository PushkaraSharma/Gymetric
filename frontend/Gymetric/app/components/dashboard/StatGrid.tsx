import React from 'react'
import { Pressable, View, ViewStyle, TextStyle } from 'react-native'
import { TrendingUp, TrendingDown, ChevronRight } from 'lucide-react-native'
import { useAppTheme } from '@/theme/context'
import { ThemedStyle } from '@/theme/types'
import { Text } from '@/components/Text'
import { trackEvent, AnalyticsEvents } from '@/services/analyticsService'

export interface StatItem {
  label: string
  value: number | string
  trend?: number | null
  icon: React.ReactNode
  color: string
  filter?: string
  onPress?: () => void
}

interface StatGridProps {
  stats: StatItem[]
  onStatPress: (filter: string) => void
}

function StatCard({ label, value, trend, icon, color, onPress, tappable }: StatItem & { onPress: () => void; tappable: boolean }) {
  const { themed, theme: { colors } } = useAppTheme()
  return (
    <Pressable
      accessibilityRole={tappable ? 'button' : undefined}
      accessibilityHint={tappable ? `Opens ${label}` : undefined}
      style={({ pressed }) => [themed($statCard), { opacity: pressed && tappable ? 0.8 : 1 }]}
      onPress={tappable ? onPress : undefined}
    >
      <View style={$statHeader}>
        <View style={[$iconContainer, { backgroundColor: color + '15' }]}>{icon}</View>
        <Text style={themed($statValue)} text={String(value)} />
        {trend != null && trend !== 0 && (
          <View style={[$trendBadge, { backgroundColor: trend < 0 ? colors.errorBackground : colors.successBackground }]}>
            {trend < 0
              ? <TrendingDown size={12} color={colors.error} />
              : <TrendingUp size={12} color={colors.success} />}
            <Text size="xxs" style={{ color: trend < 0 ? colors.error : colors.success, marginLeft: 4 }} text={`${trend}%`} />
          </View>
        )}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <Text style={themed($statLabel)} numberOfLines={1} text={label} />
        {tappable ? <ChevronRight size={14} color={colors.textDim} /> : null}
      </View>
    </Pressable>
  )
}

export function StatGrid({ stats, onStatPress }: StatGridProps) {
  const rows: StatItem[][] = []
  for (let i = 0; i < stats.length; i += 2) rows.push(stats.slice(i, i + 2))

  return (
    <View style={$grid}>
      {rows.map((row, rowIndex) => (
        <View key={rowIndex} style={$statsGrid}>
          {row.map((stat) => (
            <StatCard
              key={stat.label}
              {...stat}
              tappable={!!(stat.filter || stat.onPress)}
              onPress={() => {
                if (stat.onPress) return stat.onPress()
                if (stat.filter) {
                  trackEvent(AnalyticsEvents.DASHBOARD_STAT_TAPPED, { stat: stat.label })
                  onStatPress(stat.filter)
                }
              }}
            />
          ))}
        </View>
      ))}
    </View>
  )
}

const $grid: ViewStyle = { gap: 8, marginBottom: 16 }
const $statsGrid: ViewStyle = { flexDirection: 'row', gap: 8 }
const $statCard: ThemedStyle<ViewStyle> = ({ colors, spacing }) => ({
  backgroundColor: colors.surface,
  flex: 1,
  borderRadius: 16,
  padding: spacing.sm,
  borderWidth: 1,
  borderColor: colors.border,
})
const $statHeader: ViewStyle = { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 }
const $iconContainer: ViewStyle = { width: 28, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center' }
const $trendBadge: ViewStyle = { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 8 }
const $statValue: ThemedStyle<TextStyle> = ({ colors, typography }) => ({ flex: 1, fontSize: 20, fontWeight: typography.bold, color: colors.text })
const $statLabel: ThemedStyle<TextStyle> = ({ colors }) => ({ flex: 1, fontSize: 11, color: colors.textDim, letterSpacing: 0.3 })
