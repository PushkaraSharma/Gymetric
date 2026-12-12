import React, { useState } from 'react'
import { View, ViewStyle, TextStyle, Pressable, LayoutChangeEvent } from 'react-native'
import { BarChart3 } from 'lucide-react-native'
import { useAppTheme } from '@/theme/context'
import { ThemedStyle } from '@/theme/types'
import { Text } from '@/components/Text'
import { rupeesShort } from '@/utils/money'

interface TrendItem {
  label: string
  year?: number
  amount: number
}

interface RevenueTrendChartProps {
  trends: TrendItem[]
}

const CHART_HEIGHT = 100
const AMOUNT_LABEL_HEIGHT = 22
const MIN_BAR_HEIGHT = 4

const monthLabel = (item?: TrendItem) => (item ? (item.year ? `${item.label} '${String(item.year).slice(-2)}` : item.label) : '—')

export function RevenueTrendChart({ trends }: RevenueTrendChartProps) {
  const { themed, theme: { colors } } = useAppTheme()
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null)
  const [chartWidth, setChartWidth] = useState(0)
  const maxVal = Math.max(...trends.map(t => t.amount), 1)
  const totalRevenue = trends.reduce((s, t) => s + t.amount, 0)
  const bestMonth = [...trends].sort((a, b) => b.amount - a.amount)[0]
  const thisMonth = trends[trends.length - 1]

  if (totalRevenue === 0) {
    return (
      <View style={themed($container)}>
        <Text style={themed($title)} text="Revenue Trends" />
        <View style={themed($emptyState)}>
          <View style={[themed($emptyIconBox), { backgroundColor: colors.primaryBackground }]}>
            <BarChart3 size={28} color={colors.primary} />
          </View>
          <Text style={themed($emptyTitle)} text="No Trends Yet" />
          <Text style={themed($emptyText)} text="Trends will appear after payments are recorded." />
        </View>
      </View>
    )
  }

  const slot = trends.length > 0 ? chartWidth / trends.length : 0
  const barWidth = Math.max(8, Math.min(28, slot - 16))
  const onLayout = (e: LayoutChangeEvent) => setChartWidth(e.nativeEvent.layout.width)

  return (
    <View style={themed($container)}>
      <Text style={themed($title)} text="Last 6 Months" />
      <Text style={themed($hint)} text="Tap a bar for amount" />
      <View onLayout={onLayout} style={[themed($chartContainer), { height: CHART_HEIGHT + AMOUNT_LABEL_HEIGHT + 24 }]}>
        {chartWidth > 0 && trends.map((item, i) => {
          const barH = item.amount > 0 ? Math.max((item.amount / maxVal) * CHART_HEIGHT, MIN_BAR_HEIGHT) : MIN_BAR_HEIGHT
          const isSelected = selectedIndex === i
          const empty = item.amount === 0
          return (
            <Pressable
              key={`${item.label}-${item.year ?? i}`}
              onPress={() => setSelectedIndex(prev => (prev === i ? null : i))}
              accessibilityRole="button"
              accessibilityLabel={`${monthLabel(item)}: ₹${item.amount.toLocaleString('en-IN')}`}
              style={{ position: 'absolute', left: i * slot, width: slot, bottom: 0, alignItems: 'center' }}
            >
              {isSelected ? (
                <Text style={themed($amountLabel)} text={rupeesShort(item.amount)} numberOfLines={1} />
              ) : (
                <View style={{ height: AMOUNT_LABEL_HEIGHT }} />
              )}
              <View
                style={[
                  themed($bar),
                  {
                    width: barWidth,
                    height: barH,
                    backgroundColor: empty ? colors.border : isSelected ? colors.palette.indigo600 : colors.primary,
                    opacity: selectedIndex !== null && !isSelected ? 0.45 : 1,
                  },
                ]}
              />
              <Text style={themed($barLabel)} text={item.label} numberOfLines={1} />
            </Pressable>
          )
        })}
      </View>
      <View style={themed($statsRow)}>
        <View style={themed($statItem)}>
          <Text style={themed($statValue)} text={rupeesShort(totalRevenue)} />
          <Text style={themed($statLabel)} text="6M Total" />
        </View>
        <View style={[themed($statItem), themed($statBorder)]}>
          <Text style={themed($statValue)} text={monthLabel(bestMonth)} />
          <Text style={themed($statLabel)} text="Best Month" />
        </View>
        <View style={themed($statItem)}>
          <Text style={themed($statValue)} text={rupeesShort(thisMonth?.amount ?? 0)} />
          <Text style={themed($statLabel)} text="This Month" />
        </View>
      </View>
    </View>
  )
}

const $container: ThemedStyle<ViewStyle> = ({ colors, spacing }) => ({
  backgroundColor: colors.surface,
  borderRadius: 20,
  padding: spacing.md,
  marginBottom: spacing.md,
  borderWidth: 1,
  borderColor: colors.border,
})
const $title: ThemedStyle<TextStyle> = ({ typography, colors }) => ({
  fontWeight: typography.bold,
  fontSize: 16,
  color: colors.text,
})
const $hint: ThemedStyle<TextStyle> = ({ colors, spacing }) => ({
  fontSize: 11,
  color: colors.textDim,
  marginTop: 2,
  marginBottom: spacing.sm,
})
const $chartContainer: ThemedStyle<ViewStyle> = () => ({ position: 'relative', width: '100%', overflow: 'hidden' })
const $bar: ThemedStyle<ViewStyle> = () => ({ borderRadius: 6 })
const $amountLabel: ThemedStyle<TextStyle> = ({ typography, colors }) => ({
  fontSize: 10,
  fontWeight: typography.bold,
  color: colors.text,
  height: AMOUNT_LABEL_HEIGHT,
  textAlign: 'center',
})
const $barLabel: ThemedStyle<TextStyle> = ({ colors }) => ({ fontSize: 10, color: colors.textDim, marginTop: 6, fontWeight: '600' })
const $statsRow: ThemedStyle<ViewStyle> = ({ colors, spacing }) => ({
  flexDirection: 'row',
  backgroundColor: colors.background,
  borderRadius: 14,
  paddingVertical: spacing.sm,
  marginTop: spacing.xs,
})
const $statItem: ThemedStyle<ViewStyle> = () => ({ flex: 1, alignItems: 'center' })
const $statBorder: ThemedStyle<ViewStyle> = ({ colors }) => ({ borderLeftWidth: 1, borderRightWidth: 1, borderColor: colors.border })
const $statValue: ThemedStyle<TextStyle> = ({ typography, colors }) => ({ fontSize: 16, fontWeight: typography.bold, color: colors.text })
const $statLabel: ThemedStyle<TextStyle> = ({ colors }) => ({ fontSize: 10, color: colors.textDim, marginTop: 2 })
const $emptyState: ThemedStyle<ViewStyle> = ({ spacing }) => ({ alignItems: 'center', paddingVertical: spacing.lg })
const $emptyIconBox: ThemedStyle<ViewStyle> = ({ spacing }) => ({ width: 56, height: 56, borderRadius: 18, justifyContent: 'center', alignItems: 'center', marginBottom: spacing.md })
const $emptyTitle: ThemedStyle<TextStyle> = ({ typography, colors, spacing }) => ({ fontWeight: typography.bold, fontSize: 16, color: colors.text, marginBottom: spacing.xs })
const $emptyText: ThemedStyle<TextStyle> = ({ colors }) => ({ fontSize: 13, color: colors.textDim, textAlign: 'center', lineHeight: 20 })
