import React, { useCallback, useRef, useState } from 'react'
import { Pressable, Switch, View, ViewStyle } from 'react-native'
import { BottomSheetModal, BottomSheetView } from '@gorhom/bottom-sheet'
import { BlurBackdrop } from '@/components/common/BlurBackdrop'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { FileText, Image as ImageIcon, Share2 } from 'lucide-react-native'
import { Button, tonalColors } from '@/components/Button'
import { Text } from '@/components/Text'
import { useAppTheme } from '@/theme/context'
import { ThemedStyle } from '@/theme/types'
import { ReceiptInput, useReceipt } from '@/utils/useReceipt'
import { getReceiptFormatPreference, saveReceiptFormatPreference } from '@/utils/receiptPreferences'

type Props = { receipt: ReceiptInput; style?: ViewStyle; variant?: 'primary' | 'tonal' }

// One tap to share a receipt. With a saved format (Receipt settings) it goes straight to the share sheet;
// otherwise a small sheet asks image or PDF, and can remember the answer.
export const ShareReceiptButton = ({ receipt: input, style, variant = 'primary' }: Props) => {
  const { themed, theme, isDark } = useAppTheme()
  const { colors, spacing } = theme
  const iconColor = variant === 'tonal' ? tonalColors(theme, isDark).text : '#FFFFFF'
  const { bottom } = useSafeAreaInsets()
  const sheetRef = useRef<BottomSheetModal>(null)
  const receipt = useReceipt(input, true)
  const [remember, setRemember] = useState(false)

  const shareAs = async (format: 'image' | 'pdf') => {
    sheetRef.current?.dismiss()
    if (remember) saveReceiptFormatPreference(format)
    await (format === 'image' ? receipt.shareImage() : receipt.sharePdf())
  }

  const onPress = () => {
    const preference = getReceiptFormatPreference()
    if (preference === 'ask') sheetRef.current?.present()
    else shareAs(preference)
  }

  const renderBackdrop = useCallback(
    (props: any) => <BlurBackdrop {...props} />,
    [],
  )

  const options = [
    { format: 'image' as const, title: 'Image', hint: 'Best for WhatsApp', Icon: ImageIcon, disabled: !receipt.ready },
    { format: 'pdf' as const, title: 'PDF', hint: 'For email or printing', Icon: FileText, disabled: !receipt.configLoaded },
  ]

  return (
    <>
      {receipt.captureView}
      <Button
        title="Share receipt"
        icon={<Share2 size={18} color={iconColor} />}
        variant={variant}
        style={style}
        onPress={onPress}
        loading={!receipt.ready || !!receipt.sharing}
      />
      <BottomSheetModal
        ref={sheetRef}
        enableDynamicSizing
        stackBehavior="push"
        backdropComponent={renderBackdrop}
        backgroundStyle={{ backgroundColor: colors.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28 }}
        handleIndicatorStyle={{ backgroundColor: colors.border }}
      >
        <BottomSheetView style={{ paddingHorizontal: spacing.md, paddingBottom: bottom + spacing.md }}>
          <Text weight="semiBold" size="lg" text="Share receipt as" />
          <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md }}>
            {options.map(({ format, title, hint, Icon, disabled }) => (
              <Pressable
                key={format}
                disabled={disabled}
                onPress={() => shareAs(format)}
                style={({ pressed }) => [themed($option), pressed && { backgroundColor: colors.primaryBackground }, disabled && { opacity: 0.5 }]}
                accessibilityRole="button"
                accessibilityLabel={`Share as ${title}`}
              >
                <Icon size={26} color={colors.primary} />
                <Text weight="semiBold" style={{ marginTop: spacing.xs }} text={title} />
                <Text size="xxs" style={{ color: colors.textDim, marginTop: 2 }} text={hint} />
              </Pressable>
            ))}
          </View>
          <View style={themed($remember)}>
            <Text size="sm" style={{ flex: 1 }} text="Always use this format" />
            <Switch value={remember} onValueChange={setRemember} trackColor={{ true: colors.primary }} />
          </View>
          <Text size="xxs" style={{ color: colors.textDim }} text="You can change this later in Receipt settings." />
        </BottomSheetView>
      </BottomSheetModal>
    </>
  )
}

const $option: ThemedStyle<ViewStyle> = ({ colors, spacing }) => ({
  flex: 1,
  alignItems: 'center',
  paddingVertical: spacing.lg,
  borderRadius: 16,
  borderWidth: 1,
  borderColor: colors.border,
  backgroundColor: colors.surface,
})

const $remember: ThemedStyle<ViewStyle> = ({ spacing }) => ({
  flexDirection: 'row',
  alignItems: 'center',
  marginTop: spacing.md,
  marginBottom: spacing.xs,
})
