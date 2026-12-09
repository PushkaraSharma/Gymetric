import React from 'react'
import { Pressable, ScrollView, View, ViewStyle } from 'react-native'
import { ChevronRight } from 'lucide-react-native'
import { Screen } from '@/components/Screen'
import { Header } from '@/components/Header'
import { Text } from '@/components/Text'
import { useAppTheme } from '@/theme/context'
import { ThemedStyle } from '@/theme/types'
import { goBack, navigate } from '@/navigators/navigationUtilities'
import { useFeatures } from '@/utils/permissions'
import { showPremium } from '@/utils/premium'
import { PlanChip } from '@/components/premium/PlanChip'
import { REPORT_KINDS } from './reportKinds'

// The list of reports; each opens on its own page with a date range and downloads.
const ReportsScreen = () => {
  const { theme: { colors, spacing }, themed } = useAppTheme()
  const hasFeature = useFeatures()

  return (
    <Screen preset="fixed" safeAreaEdges={['bottom']} systemBarStyle="light" contentContainerStyle={{ flex: 1 }}>
      <Header title="Reports" leftIcon="caretLeft" onLeftPress={goBack} backgroundColor={colors.primary} foregroundColor={colors.white} safeAreaTop />
      <ScrollView contentContainerStyle={{ padding: spacing.md }}>
        <View style={themed($group)}>
          {REPORT_KINDS.map((item, index) => {
            const locked = !!item.feature && !hasFeature(item.feature)
            return (
              <Pressable
                key={item.key}
                onPress={() => (locked ? showPremium(item.feature!, `reports_${item.key}`) : navigate('Report Detail', { kind: item.key }))}
                style={({ pressed }) => [themed($row), index > 0 && { borderTopWidth: 1, borderTopColor: colors.border }, pressed && { backgroundColor: colors.background }]}
                accessibilityRole="button"
              >
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text weight="semiBold" text={item.label} />
                    {locked ? <PlanChip feature={item.feature!} /> : null}
                  </View>
                  <Text size="xs" style={{ color: colors.textDim, marginTop: 2 }} text={item.hint} />
                </View>
                <ChevronRight size={18} color={colors.textDim} />
              </Pressable>
            )
          })}
        </View>
      </ScrollView>
    </Screen>
  )
}

export default ReportsScreen

const $group: ThemedStyle<ViewStyle> = ({ colors }) => ({
  borderRadius: 16,
  borderWidth: 1,
  borderColor: colors.border,
  backgroundColor: colors.surface,
  overflow: 'hidden',
})

const $row: ThemedStyle<ViewStyle> = ({ spacing }) => ({
  flexDirection: 'row',
  alignItems: 'center',
  gap: spacing.sm,
  paddingHorizontal: spacing.md,
  paddingVertical: spacing.md,
})
