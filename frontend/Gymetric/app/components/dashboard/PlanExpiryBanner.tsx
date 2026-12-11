import React, { useEffect, useRef, useState } from 'react'
import { AccessibilityInfo, Animated, Easing, TouchableOpacity, View, ViewStyle } from 'react-native'
import { differenceInCalendarDays, format, parseISO } from 'date-fns'
import { ChevronRight, Crown } from 'lucide-react-native'
import { Text } from '@/components/Text'
import { useAppTheme } from '@/theme/context'
import { useSubscription, useViewer } from '@/utils/permissions'
import { navigate } from '@/navigators/navigationUtilities'

const REMIND_WINDOW_DAYS = 5
const PLAN_LABEL = { pro: 'Pro', max: 'Max' } as const
const SCROLL_PX_PER_SEC = 40
const LOOP_GAP = 48

export function PlanExpiryBanner() {
  const isOwner = useViewer().roleKey === 'owner'
  const subscription = useSubscription()
  const { theme: { colors } } = useAppTheme()

  if (!isOwner || (subscription.plan !== 'pro' && subscription.plan !== 'max') || !subscription.expiresAt) return null

  const expiry = parseISO(subscription.expiresAt)
  if (Number.isNaN(expiry.getTime())) return null

  const daysLeft = differenceInCalendarDays(expiry, new Date())
  if (daysLeft > REMIND_WINDOW_DAYS || daysLeft < 0) return null

  const urgent = daysLeft <= 2
  const bg = urgent ? colors.errorBackground : colors.warningBackground
  const accent = urgent ? colors.error : colors.warning
  const planName = `GymKarta ${PLAN_LABEL[subscription.plan]}`
  const when =
    daysLeft === 0
      ? 'expires today'
      : daysLeft === 1
        ? 'expires tomorrow'
        : `expires in ${daysLeft} days (${format(expiry, 'd MMM')})`
  const message = `${planName} ${when}. Renew now to keep WhatsApp reminders, staff logins and reports running.`

  return (
    <TouchableOpacity
      activeOpacity={0.8}
      onPress={() => navigate('Plans')}
      accessibilityRole="button"
      accessibilityLabel={`${planName} ${when}. Tap to renew.`}
      style={[$bar, { backgroundColor: bg, borderColor: accent }]}
    >
      <Crown size={14} color={accent} strokeWidth={2.2} />
      <Marquee text={message} color={colors.text} />
      <Text size="xs" weight="bold" style={{ color: accent }} text="Renew" />
      <ChevronRight size={14} color={accent} />
    </TouchableOpacity>
  )
}

function Marquee({ text, color }: { text: string; color: string }) {
  const [textWidth, setTextWidth] = useState(0)
  const [reduceMotion, setReduceMotion] = useState(false)
  const offset = useRef(new Animated.Value(0)).current

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion)
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion)
    return () => sub.remove()
  }, [])

  useEffect(() => {
    if (!textWidth || reduceMotion) return
    const distance = textWidth + LOOP_GAP
    offset.setValue(0)
    const loop = Animated.loop(
      Animated.timing(offset, {
        toValue: -distance,
        duration: (distance / SCROLL_PX_PER_SEC) * 1000,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    )
    loop.start()
    return () => loop.stop()
  }, [textWidth, reduceMotion, offset])

  if (reduceMotion) {
    return <Text size="xs" weight="semiBold" numberOfLines={1} style={{ flex: 1, color }} text={text} />
  }

  return (
    <View style={$track}>
      <Animated.View style={[$row, { transform: [{ translateX: offset }] }]}>
        <Text
          size="xs"
          weight="semiBold"
          numberOfLines={1}
          style={{ color }}
          text={text}
          onLayout={(e) => setTextWidth(e.nativeEvent.layout.width)}
        />
        <View style={{ width: LOOP_GAP }} />
        <Text size="xs" weight="semiBold" numberOfLines={1} style={{ color }} text={text} />
      </Animated.View>
    </View>
  )
}

const $bar: ViewStyle = {
  flexDirection: 'row',
  alignItems: 'center',
  gap: 8,
  paddingVertical: 8,
  paddingHorizontal: 12,
  borderRadius: 10,
  borderWidth: 1,
  marginBottom: 12,
}

const $track: ViewStyle = {
  flex: 1,
  height: 18,
  overflow: 'hidden',
  justifyContent: 'center',
}

const $row: ViewStyle = {
  position: 'absolute',
  left: 0,
  flexDirection: 'row',
  alignItems: 'center',
}
