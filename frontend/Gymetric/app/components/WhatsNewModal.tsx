import React from 'react'
import { View, ViewStyle, useWindowDimensions } from 'react-native'
import { BottomSheetScrollView } from '@gorhom/bottom-sheet'
import { Text } from '@/components/Text'
import { Button } from '@/components/Button'
import { AppSheet } from '@/components/common/AppSheet'
import { useAppTheme } from '@/theme/context'
import { ThemedStyle } from '@/theme/types'
import { spacing } from '@/theme/spacing'
import { OTA_VERSION } from '@/utils/Constants'
import { CURRENT_WHATS_NEW } from '@/utils/whatsNewContent'

type Props = {
  visible: boolean
  onClose: () => void
}

export const WhatsNewModal = ({ visible, onClose }: Props) => {
  const { themed, theme: { colors } } = useAppTheme()
  const { height } = useWindowDimensions()
  const content = CURRENT_WHATS_NEW
  const sheetMax = Math.round(height * 0.72)
  const listMax = Math.max(160, sheetMax - 220)

  if (!content) return null

  return (
    <AppSheet visible={visible} onClose={onClose} maxHeight={sheetMax}>
      <View style={$headerRow}>
        <Text preset="heading" weight="bold">{content.title}</Text>
        <View style={themed($badge)}>
          <Text size="xxs" weight="semiBold" style={{ color: colors.primary }}>v{OTA_VERSION}</Text>
        </View>
      </View>
      <Text size="xs" style={{ color: colors.textDim, marginBottom: spacing.md }}>
        Here's what changed in this update
      </Text>
      <BottomSheetScrollView
        style={{ maxHeight: listMax }}
        contentContainerStyle={{ paddingBottom: spacing.xs }}
        showsVerticalScrollIndicator
        nestedScrollEnabled
      >
        {content.highlights.map((item, index) => (
          <View key={index} style={$bulletRow}>
            <Text style={{ color: colors.primary, marginRight: spacing.sm, marginTop: 1 }}>•</Text>
            <View style={{ flex: 1 }}>
              <Text size="sm" weight="semiBold" style={{ color: colors.text }}>{item.title}</Text>
              <Text size="xs" style={{ color: colors.textDim, marginTop: 2 }}>{item.description}</Text>
            </View>
          </View>
        ))}
      </BottomSheetScrollView>
      <Button title="Got it" onPress={onClose} style={{ marginTop: spacing.sm }} />
    </AppSheet>
  )
}

const $headerRow: ViewStyle = {
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'space-between',
  marginBottom: spacing.xxs,
}

const $badge: ThemedStyle<ViewStyle> = ({ colors }) => ({
  backgroundColor: colors.primaryBackground,
  paddingHorizontal: spacing.sm,
  paddingVertical: 4,
  borderRadius: 8,
})

const $bulletRow: ViewStyle = {
  flexDirection: 'row',
  alignItems: 'flex-start',
  marginBottom: spacing.md,
}
