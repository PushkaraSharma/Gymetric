import React from 'react'
import { Pressable, StyleSheet } from 'react-native'
import Animated, { Extrapolation, interpolate, useAnimatedStyle } from 'react-native-reanimated'
import { BlurView } from 'expo-blur'
import { useBottomSheet, type BottomSheetBackdropProps } from '@gorhom/bottom-sheet'
import { useAppTheme } from '@/theme/context'

type Props = BottomSheetBackdropProps & { dismissible?: boolean }

/** Frosted backdrop for bottom sheets: fades in with the sheet, tap outside to close. */
export function BlurBackdrop({ animatedIndex, style, dismissible = true }: Props) {
  const { isDark } = useAppTheme()
  const { close } = useBottomSheet()
  const fade = useAnimatedStyle(() => ({
    opacity: interpolate(animatedIndex.value, [-1, 0], [0, 1], Extrapolation.CLAMP),
  }))

  return (
    <Animated.View style={[style, fade]}>
      <BlurView intensity={isDark ? 30 : 20} tint={isDark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />
      <Pressable
        style={[StyleSheet.absoluteFill, { backgroundColor: isDark ? 'rgba(0,0,0,0.45)' : 'rgba(15,23,42,0.35)' }]}
        onPress={dismissible ? () => close() : undefined}
        accessibilityRole="button"
        accessibilityLabel="Close"
      />
    </Animated.View>
  )
}

export const renderBlurBackdrop = (props: BottomSheetBackdropProps) => <BlurBackdrop {...props} />
