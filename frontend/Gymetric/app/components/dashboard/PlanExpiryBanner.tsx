import React, { useEffect, useRef, useState } from 'react'
import { AccessibilityInfo, Animated, Easing, TouchableOpacity, View, ViewStyle } from 'react-native'
import { differenceInCalendarDays, format, parseISO } from 'date-fns'
import { ChevronRight, Crown } from 'lucide-react-native'
import { Text } from '@/components/Text'
import { useAppTheme } from '@/theme/context'
import { useSubscription, useViewer, type Feature } from '@/utils/permissions'
import { PLAN_LABEL } from '@/utils/premium'
import { navigate } from '@/navigators/navigationUtilities'

const REMIND_WINDOW_DAYS = 5
const SCROLL_PX_PER_SEC = 40
const LOOP_GAP = 48

const KEEP: Record<Feature, string> = {
  whatsapp: 'WhatsApp reminders',
  staff: 'staff logins',
  reports: 'reports',
  biometric: 'fingerprint door',
}

const andList = (parts: string[]) => {
  if (parts.length === 0) return ''
  if (parts.length === 1) return parts[0]
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`
}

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
  const planName = PLAN_LABEL[subscription.plan]
  const when =
    daysLeft === 0
      ? 'expires today'
      : daysLeft === 1
        ? 'expires tomorrow'
        : `expires in ${daysLeft} days (${format(expiry, 'd MMM')})`
  const keep = andList(subscription.features.map((feature) => KEEP[feature]).filter(Boolean))
  const message = keep
    ? `${planName} ${when}. Renew now to keep ${keep} running.`
    : `${planName} ${when}. Renew now to stay on this plan.`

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
  const [trackWidth, setTrackWidth] = useState(0)
  const [reduceMotion, setReduceMotion] = useState(false)
  const offset = useRef(new Animated.Value(0)).current
  const needsScroll = textWidth > trackWidth && trackWidth > 0

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion)
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion)
    return () => sub.remove()
  }, [])

  useEffect(() => {
    if (!needsScroll || reduceMotion) return
    const distance = textWidth + LOOP_GAP
    let live = true
    const tick = () => {
      offset.setValue(0)
      Animated.timing(offset, {
        toValue: -distance,
        duration: (distance / SCROLL_PX_PER_SEC) * 1000,
        easing: Easing.linear,
        useNativeDriver: true,
        isInteraction: false,
      }).start(({ finished }) => {
        if (live && finished) tick()
      })
    }
    tick()
    return () => {
      live = false
      offset.stopAnimation()
    }
  }, [needsScroll, textWidth, reduceMotion, offset])

  if (reduceMotion) {
    return <Text size="xs" weight="semiBold" numberOfLines={2} style={{ flex: 1, color }} text={text} />
  }

  const copy = (
    <Text
      size="xs"
      weight="semiBold"
      numberOfLines={1}
      ellipsizeMode="clip"
      style={{ color, flexShrink: 0, width: textWidth || undefined }}
      text={text}
    />
  )

  return (
    <View style={$track} onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}>
      <View pointerEvents="none" style={{ position: 'absolute', opacity: 0, width: 4000 }}>
        <Text
          size="xs"
          weight="semiBold"
          numberOfLines={1}
          ellipsizeMode="clip"
          onTextLayout={(e) => {
            const width = e.nativeEvent.lines[0]?.width
            if (width) setTextWidth(Math.ceil(width))
          }}
          text={text}
        />
      </View>
      {needsScroll ? (
        <Animated.View style={[$row, { transform: [{ translateX: offset }] }]}>
          {copy}
          <View style={{ width: LOOP_GAP }} />
          {copy}
        </Animated.View>
      ) : (
        <Text size="xs" weight="semiBold" numberOfLines={1} style={{ color }} text={text} />
      )}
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
