import { rupees } from '@/utils/money'
import React, { JSX } from 'react'
import { Pressable, View, ViewStyle, TextStyle } from 'react-native'
import { MotiView } from 'moti'
import { formatDistanceToNow } from 'date-fns'
import {
  UserPlus,
  RefreshCw,
  AlertCircle,
  Wallet,
  Activity as ActivityIconLucide,
} from 'lucide-react-native'
import { useAppTheme } from '@/theme/context'
import { ThemedStyle } from '@/theme/types'
import { Text } from '@/components/Text'
import { navigate } from '@/navigators/navigationUtilities'

export interface ActivityItem {
  _id?: string
  type?: string
  title?: string
  description?: string
  date?: string
  amount?: number
  memberId?: string
}

interface ActivityFeedProps {
  activities: ActivityItem[]
}

export function ActivityFeed({ activities }: ActivityFeedProps) {
  const { themed } = useAppTheme()

  if (!activities?.length) {
    return (
      <View style={themed($empty)}>
        <Text style={themed($emptyText)} text="No recent activity yet." />
      </View>
    )
  }

  return (
    <View style={[themed($listCard), $list]}>
      {activities.map((activity, index) => (
        <ActivityCard item={activity} key={activity._id || index} grouped showDivider={index > 0} />
      ))}
    </View>
  )
}

interface ActivityCardProps {
  item: ActivityItem
  /** Render as a row inside a grouped card (no own border/background/margin). */
  grouped?: boolean
  /** Grouped only: draw a divider above this row. */
  showDivider?: boolean
}

export const ActivityCard = React.memo(({ item, grouped, showDivider }: ActivityCardProps) => {
  const { themed, theme: { colors } } = useAppTheme()

  const ActivityIcons: { [key: string]: JSX.Element } = {
    ONBOARDING: <UserPlus size={18} color={colors.success} />,
    RENEWAL: <RefreshCw size={18} color={colors.primary} />,
    EXPIRY: <AlertCircle size={18} color={colors.error} />,
    PAYMENT: <Wallet size={18} color={colors.success} />,
    ADVANCE_RENEWAL: <RefreshCw size={18} color={colors.primary} />,
  }

  return (
    <MotiView from={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}>
      <Pressable
        style={[themed($activityCard), grouped && themed($activityRow), grouped && showDivider && themed($activityRowDivider)]}
        onPress={() => item?.memberId && navigate('Client Profile', { data: { _id: item.memberId } })}
      >
        <View style={themed($activityIconWrapper)}>
          {ActivityIcons[item?.type ?? ''] || <ActivityIconLucide size={18} color={colors.primary} />}
        </View>
        <View style={$activityContent}>
          <View style={$activityTopRow}>
            <Text style={themed($activityTitle)} numberOfLines={1} text={item?.title ?? ''} />
            {item?.amount ? <Text style={themed($activityAmount)} text={rupees(item.amount)} /> : null}
          </View>
          <Text
            style={themed($activityDesc)}
            numberOfLines={1}
            text={[item?.description, formatDistanceToNow(new Date(item?.date || new Date()), { addSuffix: true })].filter(Boolean).join(' · ')}
          />
        </View>
      </Pressable>
    </MotiView>
  )
})

const $list: ViewStyle = { marginBottom: 20 }
const $listCard: ThemedStyle<ViewStyle> = ({ colors }) => ({
  backgroundColor: colors.surface,
  borderRadius: 16,
  borderWidth: 1,
  borderColor: colors.border,
  overflow: 'hidden',
})
const $activityRow: ThemedStyle<ViewStyle> = () => ({
  backgroundColor: 'transparent',
  borderWidth: 0,
  borderRadius: 0,
  marginBottom: 0,
})
const $activityRowDivider: ThemedStyle<ViewStyle> = ({ colors }) => ({
  borderTopWidth: 1,
  borderTopColor: colors.border,
})
const $empty: ThemedStyle<ViewStyle> = ({ spacing }) => ({ padding: spacing.lg, alignItems: 'center' })
const $emptyText: ThemedStyle<TextStyle> = ({ colors }) => ({ color: colors.textDim, fontSize: 14 })
const $activityCard: ThemedStyle<ViewStyle> = ({ colors, spacing }) => ({
  flexDirection: 'row',
  alignItems: 'center',
  backgroundColor: colors.surface,
  paddingVertical: spacing.sm,
  paddingHorizontal: spacing.md,
  borderRadius: 16,
  marginBottom: 12,
  borderWidth: 1,
  borderColor: colors.border,
})
const $activityIconWrapper: ThemedStyle<ViewStyle> = ({ colors }) => ({
  width: 36, height: 36, borderRadius: 10, backgroundColor: colors.background,
  alignItems: 'center', justifyContent: 'center', marginRight: 12,
})
const $activityContent: ViewStyle = { flex: 1 }
const $activityTopRow: ViewStyle = { flexDirection: 'row', alignItems: 'center', gap: 8 }
const $activityTitle: ThemedStyle<TextStyle> = ({ typography, colors }) => ({ flex: 1, fontWeight: typography.semiBold, fontSize: 14, lineHeight: 19, color: colors.text })
const $activityDesc: ThemedStyle<TextStyle> = ({ colors }) => ({ fontSize: 12, lineHeight: 16, color: colors.textDim })
const $activityAmount: ThemedStyle<TextStyle> = ({ colors, typography }) => ({ fontSize: 14, lineHeight: 19, fontWeight: typography.bold, color: colors.text })
