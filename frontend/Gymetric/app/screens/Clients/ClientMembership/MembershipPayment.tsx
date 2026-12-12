import { rupees } from '@/utils/money'
import { Pressable, TextInput, View, ViewStyle } from 'react-native'
import { PaymentMethodSplit, splitsMethod } from '@/components/payments/PaymentMethodSplit'
import { useAppTheme } from '@/theme/context'
import { ThemedStyle } from '@/theme/types'
import React, { FC, useEffect, useState } from 'react'
import { Text } from '@/components/Text'
import { spacing } from '@/theme/spacing'
import { ClientOnBoardingType, MembershipRenewType } from '@/utils/types'
import { ClientSectionLabel } from '@/components/clients/ClientSectionLabel'
import { Check, Wallet, AlertCircle, Calendar } from 'lucide-react-native'
import { formatDate, isToday } from 'date-fns'
import { membershipEndDate } from '@/utils/membershipEnd'
import { usePermission } from '@/utils/permissions'
import DateTimePickerModal from 'react-native-modal-datetime-picker'

type Props = {
    handleForm: (field: string, value: any) => void,
    form: ClientOnBoardingType | MembershipRenewType,
    selectedMembership: { [key: string]: any }
}

const MembershipPayment: FC<Props> = ({ form, handleForm, selectedMembership }) => {
    const { theme: { colors }, themed } = useAppTheme()
    const [showPaidDatePicker, setShowPaidDatePicker] = useState(false)

    useEffect(() => {
        if (form.amount > 0 && form.amountReceived === undefined) {
            handleForm('amountReceived', form.amount)
        }
    }, [form.amount])

    const getDurationLabel = () => {
        if (!selectedMembership) return '—'
        if (selectedMembership?.durationInMonths > 0) {
            const m = selectedMembership.durationInMonths
            return m === 1 ? '1 month' : `${m} months`
        }
        const d = selectedMembership.durationInDays
        return d === 1 ? '1 day' : `${d} days`
    }

    // The plan price is fixed; a discount (with bill.discount) is the only way to change the total.
    const canDiscount = usePermission('bill.discount')
    const price = Number(selectedMembership?.price ?? (form.amount || 0) + (form.discount || 0))
    const discount = form.discount || 0
    const setDiscount = (value: number) => {
        const next = Math.min(Math.max(0, value), price)
        const total = price - next
        handleForm('discount', next)
        handleForm('amount', total)
        // Keep "received" at the full total unless it was lowered on purpose.
        if ((form.amountReceived ?? 0) > total || (form.amountReceived ?? 0) === (form.amount || 0)) handleForm('amountReceived', total)
    }

    const balanceDue = Math.max(0, (form.amount || 0) - (form.amountReceived || 0))
    const received = form.amountReceived ?? form.amount ?? 0
    const splits = form.splits?.length ? form.splits : [{ method: form.method || 'UPI', amount: 0 }]
    const paidDate = form.paymentDate && !isToday(form.paymentDate) ? form.paymentDate : null
    const startLabel = 'startDate' in form && form.startDate ? formatDate(form.startDate, 'dd MMM yyyy') : null
    // Shown before charging so the owner can check the term; starts today when no date was picked.
    const endDate = membershipEndDate(new Date(('startDate' in form && form.startDate) || Date.now()), selectedMembership)

    return (
        <View>
            <ClientSectionLabel title="Order Summary" subtitle="Review before completing" />

            <View style={themed($summaryCard)}>
                <View style={themed($summaryRow)}>
                    <Text size="sm" style={{ color: colors.textDim }}>Plan</Text>
                    <Text weight="semiBold" size="sm">{selectedMembership?.planName || '—'}</Text>
                </View>
                <View style={themed($summaryRow)}>
                    <Text size="sm" style={{ color: colors.textDim }}>Duration</Text>
                    <Text weight="medium" size="sm">{getDurationLabel()}</Text>
                </View>
                {startLabel && (
                    <View style={themed($summaryRow)}>
                        <Text size="sm" style={{ color: colors.textDim }}>Starts</Text>
                        <Text weight="medium" size="sm">{startLabel}</Text>
                    </View>
                )}
                {endDate && (
                    <View style={themed($summaryRow)}>
                        <Text size="sm" style={{ color: colors.textDim }}>Ends</Text>
                        <Text weight="medium" size="sm">{formatDate(endDate, 'dd MMM yyyy')}</Text>
                    </View>
                )}
                <View style={themed($summaryRow)}>
                    <Text size="sm" style={{ color: colors.textDim }}>Plan price</Text>
                    <Text weight="medium" size="sm">{rupees(price)}</Text>
                </View>
                {discount > 0 && (
                    <View style={themed($summaryRow)}>
                        <Text size="sm" style={{ color: colors.success }}>Discount</Text>
                        <Text weight="medium" size="sm" style={{ color: colors.success }}>− {rupees(discount)}</Text>
                    </View>
                )}
                <View style={[themed($summaryRow), { borderTopWidth: 1, borderColor: colors.border, paddingTop: spacing.sm, marginTop: spacing.xs }]}>
                    <Text weight="semiBold">Total payable</Text>
                    <Text weight="bold" size="lg">{rupees(form.amount || 0)}</Text>
                </View>
            </View>

            {canDiscount && price > 0 ? (
                <View style={[themed($amountCard), $inlineCard]}>
                    <View style={{ flex: 1 }}>
                        <Text size="xs" weight="semiBold" style={{ color: colors.textDim }}>DISCOUNT</Text>
                        <Text size="xxs" style={{ color: colors.textDim, marginTop: 2 }}>Up to the plan price</Text>
                    </View>
                    {/* ₹ sits inside the box, right next to the amount. */}
                    <View style={[$discountBox, { borderColor: discount ? colors.primary : colors.border }]}>
                        <Text weight="bold" style={{ color: colors.textDim, fontSize: 20 }}>₹</Text>
                        <TextInput
                            keyboardType="number-pad"
                            value={discount ? String(discount) : ''}
                            placeholder="0"
                            placeholderTextColor={colors.textDim}
                            onChangeText={(val) => setDiscount(Number(val.replace(/\D/g, '')) || 0)}
                            returnKeyType="done"
                            accessibilityLabel="Discount"
                            style={{ fontSize: 20, fontWeight: '700', color: colors.text, minWidth: 48, marginLeft: 4, paddingVertical: 0 }}
                        />
                    </View>
                </View>
            ) : null}

            <ClientSectionLabel title="Payment" subtitle="Amount received now; the rest goes on the client's balance" />

            <View style={themed($amountCard)}>
                <Text size="xs" style={{ color: colors.textDim, marginBottom: 6 }}>AMOUNT RECEIVED NOW</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <Text size="xl" weight="bold" style={{ marginRight: 4 }}>₹</Text>
                    <TextInput
                        keyboardType="number-pad"
                        value={(form.amountReceived ?? form.amount)?.toString()}
                        onChangeText={(val) => handleForm('amountReceived', Number(val) || 0)}
                        returnKeyType="done"
                        style={{ fontSize: 26, fontWeight: '700', color: colors.text, flex: 1 }}
                    />
                </View>
                {balanceDue > 0 ? (
                    <View style={[themed($hint), { backgroundColor: colors.errorBackground }]}>
                        <AlertCircle size={14} color={colors.error} />
                        <Text size="xs" style={{ color: colors.error, marginLeft: 6, flex: 1 }}>
                            {rupees(balanceDue)} will be added to the client's balance
                        </Text>
                    </View>
                ) : (form.amountReceived || 0) > 0 ? (
                    <View style={[themed($hint), { backgroundColor: colors.successBackground }]}>
                        <Check size={14} color={colors.success} />
                        <Text size="xs" style={{ color: colors.success, marginLeft: 6 }}>Full payment — no balance due</Text>
                    </View>
                ) : null}
            </View>

            {received > 0 ? (
                <View style={{ marginTop: spacing.sm, marginBottom: spacing.md }}>
                    <PaymentMethodSplit
                        total={received}
                        splits={splits}
                        onChange={(next) => {
                            handleForm('splits', next)
                            handleForm('method', splitsMethod(next))
                        }}
                    />
                    <Pressable
                        onPress={() => setShowPaidDatePicker(true)}
                        style={themed($paidDateRow)}
                        accessibilityRole="button"
                        accessibilityLabel="Payment collected date"
                    >
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                            <Calendar size={14} color={colors.textDim} />
                            <Text size="xs" style={{ color: colors.textDim }}>Paid on</Text>
                        </View>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                            <Text size="xs" weight={paidDate ? 'semiBold' : 'medium'} style={{ color: paidDate ? colors.primary : colors.textDim }}>
                                {paidDate ? formatDate(paidDate, 'dd MMM yyyy') : 'Today'}
                            </Text>
                            <Text size="xxs" style={{ color: colors.primary }}>Change</Text>
                        </View>
                    </Pressable>
                    <DateTimePickerModal
                        isVisible={showPaidDatePicker}
                        mode="date"
                        maximumDate={new Date()}
                        date={form.paymentDate ?? new Date()}
                        onConfirm={(date) => {
                            handleForm('paymentDate', isToday(date) ? undefined : date)
                            setShowPaidDatePicker(false)
                        }}
                        onCancel={() => setShowPaidDatePicker(false)}
                    />
                </View>
            ) : null}

            <View style={[themed($footerNote), { marginBottom: spacing.xl }]}>
                <Wallet size={16} color={colors.textDim} />
                <Text size="xxs" style={{ color: colors.textDim, marginLeft: 8, flex: 1 }}>
                    Payment is recorded immediately. You can share the receipt on the next screen.
                </Text>
            </View>
        </View>
    )
}

export default MembershipPayment

const $summaryCard: ThemedStyle<ViewStyle> = ({ colors, spacing }) => ({
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.sm,
    gap: spacing.xs,
})

const $summaryRow: ThemedStyle<ViewStyle> = () => ({
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
})

const $amountCard: ThemedStyle<ViewStyle> = ({ colors, spacing }) => ({
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.sm,
})

const $hint: ThemedStyle<ViewStyle> = ({ spacing }) => ({
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.sm,
    padding: spacing.sm,
    borderRadius: 10,
})

const $footerNote: ThemedStyle<ViewStyle> = ({ colors, spacing }) => ({
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
})

const $inlineCard: ViewStyle = { flexDirection: 'row', alignItems: 'center', gap: 8 }

const $discountBox: ViewStyle = {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 48,
}

const $paidDateRow: ThemedStyle<ViewStyle> = ({ spacing }) => ({
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.sm,
    paddingVertical: spacing.xs,
    paddingHorizontal: 2,
})
