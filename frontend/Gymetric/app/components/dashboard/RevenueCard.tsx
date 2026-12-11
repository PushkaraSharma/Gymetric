import React, { useState } from 'react'
import { Pressable, View, ViewStyle, TextStyle, Modal, TouchableWithoutFeedback } from 'react-native'
import { LinearGradient } from 'expo-linear-gradient'
import { MotiView } from 'moti'
import { TrendingUp, TrendingDown, Wallet, Info, ChevronRight } from 'lucide-react-native'
import { useAppTheme } from '@/theme/context'
import { ThemedStyle } from '@/theme/types'
import { Text } from '@/components/Text'

interface RevenueCardProps {
  value: number
  trend: number | null
  retentionRate?: number
  avgRevenuePerMember?: number
  todayCollection?: number
  onPress?: () => void
  // The same purple card is reused for staff without revenue access ("My collections").
  label?: string
  footerLabel?: string | null
  stats?: { label: string; value: string }[]
}

export function RevenueCard({ value, trend, retentionRate, avgRevenuePerMember, todayCollection, onPress, label = 'REVENUE THIS MONTH', footerLabel = 'View breakdown', stats }: RevenueCardProps) {
  const { themed, theme: { colors, spacing } } = useAppTheme()
  const { palette } = colors
  const [tooltipVisible, setTooltipVisible] = useState<'retention' | 'avgMember' | null>(null)
  const trendText = `${trend != null && trend >= 0 ? '+' : ''}${trend}% vs same days last month`

  return (
    <>
      <Pressable
        onPress={onPress}
        disabled={!onPress}
        style={({ pressed }) => [{ opacity: pressed ? 0.85 : 1 }]}
      >
        <MotiView from={{ opacity: 0, translateY: 10 }} animate={{ opacity: 1, translateY: 0 }} style={themed($cardOuter)}>
          <LinearGradient
            colors={[palette.indigo400, colors.primary, palette.indigo700]}
            locations={[0, 0.45, 1]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={themed($card)}
          >
          <View style={$header}>
            <Text style={themed($label)} text={label} />
            <View style={$headerIcons}>
              <Wallet size={22} color={colors.white} opacity={0.8} />
              {onPress ? <ChevronRight size={20} color={colors.white} opacity={0.9} /> : null}
            </View>
          </View>
          <Text style={themed($value)} text={`₹${value.toLocaleString('en-IN')}`} />
          <View style={$footer}>
            {trend != null && (
              <View style={$trendBadge}>
                {trend < 0
                  ? <TrendingDown size={14} color={colors.white} />
                  : <TrendingUp size={14} color={colors.white} />}
                <Text style={themed($trendText)} size="xs" text={trendText} />
              </View>
            )}
            {footerLabel ? <Text style={themed($viewBreakdown)} text={footerLabel} /> : null}
          </View>
          {stats ? (
            <View style={[themed($statsRow), { marginTop: spacing.sm }]}>
              {stats.map((stat, index) => (
                <View key={stat.label} style={[themed($statItem), index > 0 && $statDivider]}>
                  <Text style={themed($statValue)} text={stat.value} />
                  <Text style={themed($statLabel)} text={stat.label} />
                </View>
              ))}
            </View>
          ) : (todayCollection !== undefined || retentionRate !== undefined || avgRevenuePerMember !== undefined) && (
            <View style={[themed($statsRow), { marginTop: spacing.sm }]}>
              {todayCollection !== undefined && (
                <View style={themed($statItem)}>
                  <Text style={themed($statValue)} text={`₹${todayCollection.toLocaleString('en-IN')}`} />
                  <Text style={themed($statLabel)} text="Today" />
                </View>
              )}
              {retentionRate !== undefined && (
                <View style={[themed($statItem), themed($statBorder)]}>
                  <View style={$statHeader}>
                    <Text style={themed($statValue)} text={`${retentionRate}%`} />
                    <Pressable
                      onPress={(e) => { e.stopPropagation?.(); setTooltipVisible('retention') }}
                      style={{ marginLeft: 4 }}
                    >
                      <Info size={12} color="rgba(255,255,255,0.7)" />
                    </Pressable>
                  </View>
                  <Text style={themed($statLabel)} text="Retention" />
                </View>
              )}
              {avgRevenuePerMember !== undefined && (
                <View style={[themed($statItem)]}>
                  <View style={$statHeader}>
                    <Text style={themed($statValue)} text={`₹${Math.round(avgRevenuePerMember).toLocaleString('en-IN')}`} />
                    <Pressable
                      onPress={(e) => { e.stopPropagation?.(); setTooltipVisible('avgMember') }}
                      style={{ marginLeft: 4 }}
                    >
                      <Info size={12} color="rgba(255,255,255,0.7)" />
                    </Pressable>
                  </View>
                  <Text style={themed($statLabel)} text="Avg / Client" />
                </View>
              )}
            </View>
          )}
          </LinearGradient>
        </MotiView>
      </Pressable>

      {/* Retention Tooltip */}
      <Modal transparent visible={tooltipVisible === 'retention'} animationType="fade" onRequestClose={() => setTooltipVisible(null)}>
        <TouchableWithoutFeedback onPress={() => setTooltipVisible(null)}>
          <View style={$tooltipOverlay}>
            <View style={themed($tooltipBox)}>
              <Text weight="bold" style={{ color: colors.text, marginBottom: spacing.sm }}>30-day renewal rate</Text>
              <Text size="sm" style={{ color: colors.textDim, lineHeight: 20 }}>
                Of memberships that ended in the last 30 days, the share of those members who are now active, on a future plan, or already assigned a newer membership.
              </Text>
            </View>
          </View>
        </TouchableWithoutFeedback>
      </Modal>

      {/* Avg Revenue Per Member Tooltip */}
      <Modal transparent visible={tooltipVisible === 'avgMember'} animationType="fade" onRequestClose={() => setTooltipVisible(null)}>
        <TouchableWithoutFeedback onPress={() => setTooltipVisible(null)}>
          <View style={$tooltipOverlay}>
            <View style={themed($tooltipBox)}>
              <Text weight="bold" style={{ color: colors.text, marginBottom: spacing.sm }}>Average ticket this month</Text>
              <Text size="sm" style={{ color: colors.textDim, lineHeight: 20 }}>
                Average collected per paying member this month.
              </Text>
            </View>
          </View>
        </TouchableWithoutFeedback>
      </Modal>
    </>
  )
}

const $cardOuter: ThemedStyle<ViewStyle> = ({ colors }) => ({
  borderRadius: 20,
  shadowColor: colors.palette.indigo600,
  shadowOffset: { width: 0, height: 8 },
  shadowOpacity: 0.2,
  shadowRadius: 12,
  elevation: 8,
})

const $card: ThemedStyle<ViewStyle> = ({ spacing }) => ({
  borderRadius: 20,
  padding: spacing.md,
  overflow: 'hidden',
})

const $header: ViewStyle = { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }
const $headerIcons: ViewStyle = { flexDirection: 'row', alignItems: 'center', gap: 6 }
const $viewBreakdown: ThemedStyle<TextStyle> = () => ({ color: 'rgba(255,255,255,0.7)', fontSize: 11, marginLeft: 10 })
const $label: ThemedStyle<TextStyle> = () => ({ color: 'rgba(255,255,255,0.7)', fontSize: 11, letterSpacing: 1, fontWeight: '700' })
const $value: ThemedStyle<TextStyle> = ({ typography }) => ({ color: '#FFFFFF', fontSize: 32, lineHeight: 40, fontWeight: typography.bold, marginBottom: 12 })
const $footer: ViewStyle = { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' }
const $trendBadge: ViewStyle = { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.15)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 }
const $trendText: ThemedStyle<TextStyle> = ({ typography }) => ({ color: '#FFFFFF', marginLeft: 4, fontWeight: typography.medium, fontSize: 12 })
const $statsRow: ThemedStyle<ViewStyle> = () => ({ flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: 12, paddingVertical: 10 })
const $statItem: ThemedStyle<ViewStyle> = () => ({ flex: 1, alignItems: 'center' })
const $statBorder: ThemedStyle<ViewStyle> = () => ({ borderLeftWidth: 1, borderRightWidth: 1, borderColor: 'rgba(255,255,255,0.2)' })
const $statValue: ThemedStyle<TextStyle> = ({ typography }) => ({ color: '#FFFFFF', fontSize: 16, fontWeight: typography.bold })
const $statLabel: ThemedStyle<TextStyle> = () => ({ color: 'rgba(255,255,255,0.7)', fontSize: 10, marginTop: 2 })
const $statHeader: ViewStyle = { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }
const $tooltipOverlay: ViewStyle = { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', padding: 20 }
const $tooltipBox: ThemedStyle<ViewStyle> = ({ colors, spacing }) => ({ backgroundColor: colors.background, borderRadius: 16, padding: spacing.lg, maxWidth: 320 })

const $statDivider: ViewStyle = { borderLeftWidth: 1, borderColor: 'rgba(255,255,255,0.2)' }
