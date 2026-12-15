import { rupees } from '@/utils/money'
import React, { useEffect, useState } from 'react'
import { Pressable, TextStyle, View, ViewStyle } from 'react-native'
import { BottomSheetTextInput } from '@gorhom/bottom-sheet'
import { format } from 'date-fns'
import DateTimePickerModal from 'react-native-modal-datetime-picker'
import Toast from 'react-native-toast-message'
import { Calendar, Trash2 } from 'lucide-react-native'
import { useAppTheme } from '@/theme/context'
import { Text } from '@/components/Text'
import { Button } from '@/components/Button'
import { ThemedStyle } from '@/theme/types'
import { api } from '@/services/Api'
import { AppSheet } from '@/components/common/AppSheet'
import {
  PAYMENT_METHODS,
  PaymentMethodSplit,
  PaymentSplit,
  splitsError,
  splitsMethod,
  splitsPayload,
} from '@/components/payments/PaymentMethodSplit'

export type EditablePayment = {
  _id: string
  amount: number
  method?: string
  date?: string
  remarks?: string
  splits?: PaymentSplit[]
}

type Props = {
  visible: boolean
  onClose: () => void
  clientId: string
  payment: EditablePayment | null
  canEdit: boolean
  canDelete: boolean
  onSaved: () => void
}

const initialSplits = (payment: EditablePayment): PaymentSplit[] => {
  if (payment.splits && payment.splits.length > 1) {
    return PAYMENT_METHODS.map(({ id }) => ({ method: id, amount: payment.splits!.find((s) => s.method === id)?.amount ?? 0 }))
  }
  const method = PAYMENT_METHODS.find((m) => m.id.toLowerCase() === (payment.method ?? '').toLowerCase())?.id ?? 'Cash'
  return [{ method, amount: 0 }]
}

// Correct a recorded payment: fix the amount or method, or delete it. Either way the difference goes back on
// the client's balance, and a reason is kept in the activity log.
const EditPaymentModal = ({ visible, onClose, clientId, payment, canEdit, canDelete, onSaved }: Props) => {
  const { theme: { colors, spacing }, themed } = useAppTheme()
  const [amount, setAmount] = useState('')
  const [splits, setSplits] = useState<PaymentSplit[]>([{ method: 'UPI', amount: 0 }])
  const [paymentDate, setPaymentDate] = useState<Date | null>(null)
  const [showDatePicker, setShowDatePicker] = useState(false)
  const [reason, setReason] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!visible || !payment) return
    setAmount(String(payment.amount ?? ''))
    setSplits(initialSplits(payment))
    setPaymentDate(payment.date ? new Date(payment.date) : null)
    setShowDatePicker(false)
    setReason('')
    setConfirmDelete(false)
  }, [visible, payment])

  const finish = (message: string) => {
    Toast.show({ type: 'success', text1: message })
    onSaved()
    onClose()
  }

  const save = async () => {
    if (!payment) return
    const value = Number(amount)
    if (!value || value <= 0) return Toast.show({ type: 'error', text1: 'Enter a valid amount' })
    const splitError = splitsError(splits, value)
    if (splitError) return Toast.show({ type: 'error', text1: splitError })
    if (!reason.trim()) return Toast.show({ type: 'error', text1: 'Add a reason for the change' })
    setSaving(true)
    const response = await api.editPayment(clientId, payment._id, {
      amount: value,
      method: splitsMethod(splits),
      splits: splitsPayload(splits),
      ...(paymentDate ? { date: paymentDate.toISOString() } : {}),
      reason: reason.trim(),
    })
    setSaving(false)
    if (response.kind === 'ok') finish('Payment updated')
  }

  const remove = async () => {
    if (!payment) return
    if (!reason.trim()) return Toast.show({ type: 'error', text1: 'Add a reason for deleting this payment' })
    setSaving(true)
    const response = await api.deletePayment(clientId, payment._id, reason.trim())
    setSaving(false)
    if (response.kind === 'ok') finish('Payment deleted')
  }

  return (
    <AppSheet visible={visible && !!payment} onClose={onClose} dismissible={!saving} scrollable>
      {payment ? (
        <>
          <Text preset="subheading" weight="bold" text={confirmDelete ? 'Delete this payment?' : 'Edit payment'} />
          <Text style={{ color: colors.textDim, marginTop: spacing.xxs, marginBottom: spacing.md }}>
            {`${rupees(payment.amount)} · ${payment.method ?? ''}${payment.date ? ` · ${format(new Date(payment.date), 'dd MMM yyyy')}` : ''}`}
          </Text>

          {confirmDelete ? (
            <Text size="sm" style={{ marginBottom: spacing.md }} text={`${rupees(payment.amount)} goes back on the client's balance. This can't be undone.`} />
          ) : canEdit ? (
            <>
              <BottomSheetTextInput placeholder="Amount" keyboardType="number-pad" value={amount} onChangeText={setAmount} style={themed($input)} placeholderTextColor={colors.textDim} accessibilityLabel="Amount" />
              <PaymentMethodSplit total={Number(amount) || 0} splits={splits} onChange={setSplits} compact />
              <Pressable
                onPress={() => setShowDatePicker(true)}
                style={themed($paidDateRow)}
                accessibilityRole="button"
                accessibilityLabel="Payment date"
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Calendar size={14} color={colors.textDim} />
                  <Text size="xs" style={{ color: colors.textDim }}>Paid on</Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text size="xs" weight="medium" style={{ color: colors.text }}>
                    {paymentDate ? format(paymentDate, 'dd MMM yyyy') : 'Today'}
                  </Text>
                  <Text size="xxs" style={{ color: colors.primary }}>Change</Text>
                </View>
              </Pressable>
              <DateTimePickerModal
                isVisible={showDatePicker}
                mode="date"
                maximumDate={new Date()}
                date={paymentDate ?? new Date()}
                onConfirm={(date) => {
                  setPaymentDate(date)
                  setShowDatePicker(false)
                }}
                onCancel={() => setShowDatePicker(false)}
              />
            </>
          ) : null}

          {canEdit || confirmDelete ? (
            <BottomSheetTextInput placeholder="Reason (required)" value={reason} onChangeText={setReason} style={themed($input)} placeholderTextColor={colors.textDim} accessibilityLabel="Reason" />
          ) : null}

          {confirmDelete ? (
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <Button title="Back" variant="tonal" style={{ flex: 1 }} onPress={() => setConfirmDelete(false)} disabled={saving} />
              <Button title={saving ? 'Deleting...' : 'Delete'} style={{ flex: 1, backgroundColor: colors.error }} onPress={remove} disabled={saving} />
            </View>
          ) : (
            <>
              <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                <Button title="Close" variant="tonal" style={{ flex: 1 }} onPress={onClose} disabled={saving} />
                {canEdit ? <Button title={saving ? 'Saving...' : 'Save'} style={{ flex: 1 }} onPress={save} disabled={saving} /> : null}
              </View>
              {canDelete ? (
                <Pressable style={$deleteRow} onPress={() => setConfirmDelete(true)} accessibilityRole="button">
                  <Trash2 size={16} color={colors.error} />
                  <Text size="sm" weight="semiBold" style={{ color: colors.error }} text="Delete payment" />
                </Pressable>
              ) : null}
            </>
          )}
        </>
      ) : null}
    </AppSheet>
  )
}

export default EditPaymentModal

const $input: ThemedStyle<TextStyle> = ({ colors, spacing }) => ({
  borderWidth: 1,
  borderColor: colors.border,
  borderRadius: 12,
  padding: 12,
  marginBottom: spacing.md,
  color: colors.text,
  backgroundColor: colors.background,
})

const $deleteRow: ViewStyle = { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 16, paddingVertical: 4 }

const $paidDateRow: ThemedStyle<ViewStyle> = ({ spacing }) => ({
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'space-between',
  marginTop: spacing.sm,
  marginBottom: spacing.sm,
  paddingVertical: spacing.xs,
})
