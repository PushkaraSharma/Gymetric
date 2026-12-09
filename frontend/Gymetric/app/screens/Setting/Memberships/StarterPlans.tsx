import React, { useState } from 'react'
import { Pressable, TextInput, View, ViewStyle } from 'react-native'
import { useNavigation, useRoute } from '@react-navigation/native'
import Toast from 'react-native-toast-message'
import { Screen } from '@/components/Screen'
import { Header } from '@/components/Header'
import { Text } from '@/components/Text'
import { Button } from '@/components/Button'
import { useAppTheme } from '@/theme/context'
import { ThemedStyle } from '@/theme/types'
import { useAppDispatch } from '@/redux/Hooks'
import { setGymInfo } from '@/redux/state/GymStates'
import { api } from '@/services/Api'
import { goBack } from '@/navigators/navigationUtilities'
import { trackEvent, AnalyticsEvents } from '@/services/analyticsService'

// The plans most gyms sell. The owner only types prices; a plan is added when it has one.
const PRESETS = [
    { planName: 'Monthly', months: 1 },
    { planName: 'Quarterly', months: 3 },
    { planName: 'Half-yearly', months: 6 },
    { planName: 'Yearly', months: 12 },
]

/**
 * First-run plan setup: price the common plans in one go instead of creating them one by one.
 * Opened from Home's checklist, the empty Memberships screen, and Add Client when no plan exists
 * (route param `next: 'Add Client'` sends the owner back there once plans are saved).
 */
const StarterPlans = () => {
    const { theme: { colors, spacing }, themed } = useAppTheme()
    const navigation = useNavigation<any>()
    const route = useRoute<any>()
    const dispatch = useAppDispatch()
    const next: string | undefined = route.params?.next
    const [prices, setPrices] = useState<Record<string, string>>({})
    const [saving, setSaving] = useState(false)

    const chosen = PRESETS.filter(p => Number(prices[p.planName]) > 0)

    const save = async () => {
        setSaving(true)
        let added = 0
        for (const [index, plan] of chosen.entries()) {
            const response = await api.createMembership({
                planName: plan.planName,
                description: '',
                price: Number(prices[plan.planName]),
                durationInMonths: plan.months,
                durationInDays: 0,
                isTrial: false,
                active: true,
                planType: 'indivisual',
                membersAllowed: 1,
                index,
            })
            if (response.kind !== 'ok') break
            added++
            dispatch(setGymInfo({ gymInfo: response.data }))
            trackEvent(AnalyticsEvents.MEMBERSHIP_PLAN_CREATED)
        }
        setSaving(false)
        if (!added) return
        Toast.show({ type: 'success', text1: added === 1 ? 'Plan added' : `${added} plans added` })
        if (next) navigation.replace(next)
        else goBack()
    }

    return (
        <Screen preset="scroll" safeAreaEdges={['bottom']} contentContainerStyle={{ paddingBottom: spacing.xl }}>
            <Header title="Add your plans" leftIcon="caretLeft" onLeftPress={goBack} safeAreaTop backgroundColor={colors.surface} />
            <View style={{ padding: spacing.md, gap: spacing.md }}>
                <Text style={{ color: colors.textDim }}>
                    Enter a price for each plan you sell. Leave the rest empty; you can add or change plans later in Memberships.
                </Text>

                <View style={themed($block)}>
                    {PRESETS.map((plan, i) => {
                        const value = prices[plan.planName] ?? ''
                        const on = Number(value) > 0
                        return (
                            <View key={plan.planName} style={[themed($row), i === PRESETS.length - 1 && { borderBottomWidth: 0 }]}>
                                <View style={{ flex: 1 }}>
                                    <Text weight="semiBold">{plan.planName}</Text>
                                    <Text size="xs" style={{ color: colors.textDim }}>
                                        {plan.months === 1 ? '1 month' : `${plan.months} months`} · 1 person
                                    </Text>
                                </View>
                                <View style={[$priceBox, { borderColor: on ? colors.primary : colors.border }]}>
                                    <Text weight="semiBold" style={{ color: on ? colors.text : colors.textDim }}>₹</Text>
                                    <TextInput
                                        value={value}
                                        onChangeText={(t) => setPrices(p => ({ ...p, [plan.planName]: t.replace(/\D/g, '') }))}
                                        keyboardType="number-pad"
                                        placeholder="0"
                                        placeholderTextColor={colors.textDim}
                                        maxLength={6}
                                        accessibilityLabel={`${plan.planName} price`}
                                        style={{ flex: 1, fontSize: 18, color: colors.text, marginLeft: 4, paddingVertical: 0 }}
                                    />
                                </View>
                            </View>
                        )
                    })}
                </View>

                <Pressable onPress={() => navigation.navigate('Create Edit Membership')} hitSlop={8}>
                    <Text size="sm" weight="semiBold" style={{ color: colors.primary }}>
                        Need a couple, group, trial or day plan? Add it here
                    </Text>
                </Pressable>

                <Button
                    title={saving ? 'Adding…' : chosen.length ? `Add ${chosen.length} plan${chosen.length === 1 ? '' : 's'}` : 'Enter at least one price'}
                    variant="primary"
                    disabled={!chosen.length || saving}
                    onPress={save}
                />
            </View>
        </Screen>
    )
}

export default StarterPlans

const $block: ThemedStyle<ViewStyle> = ({ colors }) => ({
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
})

const $row: ThemedStyle<ViewStyle> = ({ colors, spacing }) => ({
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
})

const $priceBox: ViewStyle = {
    flexDirection: 'row',
    alignItems: 'center',
    width: 120,
    height: 44,
    borderWidth: 1.5,
    borderRadius: 12,
    paddingHorizontal: 12,
}
