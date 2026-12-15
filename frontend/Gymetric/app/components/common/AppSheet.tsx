import React, { useCallback, useEffect, useRef } from 'react'
import { StyleProp, ViewStyle } from 'react-native'
import { BottomSheetModal, BottomSheetScrollView, BottomSheetView, type BottomSheetBackdropProps } from '@gorhom/bottom-sheet'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useAppTheme } from '@/theme/context'
import { BlurBackdrop } from './BlurBackdrop'

type Props = {
  visible: boolean
  onClose: () => void
  children: React.ReactNode
  /** Blocks tap-outside and swipe-down while something is saving. */
  dismissible?: boolean
  scrollable?: boolean
  /** Caps dynamic height so long sheets scroll instead of covering the screen. */
  maxHeight?: number
  contentStyle?: StyleProp<ViewStyle>
}

/** A bottom sheet driven by a `visible` flag, with the shared blurred backdrop. */
export function AppSheet({ visible, onClose, children, dismissible = true, scrollable, maxHeight, contentStyle }: Props) {
  const ref = useRef<BottomSheetModal>(null)
  const presented = useRef(false)
  const { theme: { colors, spacing } } = useAppTheme()
  const { bottom } = useSafeAreaInsets()

  useEffect(() => {
    if (visible && !presented.current) {
      presented.current = true
      ref.current?.present()
    } else if (!visible && presented.current) {
      presented.current = false
      ref.current?.dismiss()
    }
  }, [visible])

  // onClose only fires when the user dismissed the sheet; the parent hiding it is not a cancel.
  const handleDismiss = useCallback(() => {
    if (!presented.current) return
    presented.current = false
    onClose()
  }, [onClose])

  const backdrop = useCallback(
    (props: BottomSheetBackdropProps) => <BlurBackdrop {...props} dismissible={dismissible} />,
    [dismissible],
  )

  const style = [{ paddingHorizontal: spacing.lg, paddingTop: spacing.xs, paddingBottom: Math.max(bottom, spacing.md) + spacing.sm }, contentStyle]

  return (
    <BottomSheetModal
      ref={ref}
      enableDynamicSizing
      maxDynamicContentSize={maxHeight}
      enablePanDownToClose={dismissible}
      onDismiss={handleDismiss}
      backdropComponent={backdrop}
      backgroundStyle={{ backgroundColor: colors.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28 }}
      handleIndicatorStyle={{ backgroundColor: colors.border, width: 40 }}
      keyboardBehavior="interactive"
      keyboardBlurBehavior="restore"
      android_keyboardInputMode="adjustResize"
    >
      {scrollable ? (
        <BottomSheetScrollView contentContainerStyle={style} keyboardShouldPersistTaps="handled">{children}</BottomSheetScrollView>
      ) : (
        <BottomSheetView style={style}>{children}</BottomSheetView>
      )}
    </BottomSheetModal>
  )
}
