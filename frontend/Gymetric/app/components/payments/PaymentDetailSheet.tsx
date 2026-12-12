import React, { useMemo, useState } from 'react'
import { View, ViewStyle } from 'react-native'
import { format } from 'date-fns'
import Toast from 'react-native-toast-message'
import { Ionicons } from '@expo/vector-icons'
import { Pencil, RotateCw } from 'lucide-react-native'
import { useAppTheme } from '@/theme/context'
import { ThemedStyle } from '@/theme/types'
import { Text } from '@/components/Text'
import { Button, tonalColors } from '@/components/Button'
import { AppSheet } from '@/components/common/AppSheet'
import { ShareReceiptButton } from '@/components/ShareReceiptButton'
import { api } from '@/services/Api'
import { rupees } from '@/utils/money'
import { receiptNoFor } from '@/utils/receiptNo'
import { whatsappStatusLabel } from '@/utils/whatsappLabels'
import { useAppSelector } from '@/redux/Hooks'
import { selectGymInfo } from '@/redux/state/GymStates'
import { useFeatures, usePermissions } from '@/utils/permissions'
import type { PaymentSplit } from './PaymentMethodSplit'

export type PaymentMessage = { logId: string; status: string; errorMessage?: string; sentAt?: string; canResend?: boolean; template?: string }

export type ClientPayment = {
  _id: string
  amount: number
  method?: string
  date?: string
  remarks?: string
  membershipId?: string
  splits?: PaymentSplit[]
  lastMessage?: PaymentMessage
}

type Props = {
  visible: boolean
  onClose: () => void
  client: any
  payment: ClientPayment | null
  onEdit?: (payment: ClientPayment) => void
  /** Refetch the client after a send, so the row shows the new WhatsApp status. */
  onChanged: () => void
}

// Tapping a payment opens its invoice: what was paid and how, whether the WhatsApp receipt went, and actions to
// fix the bill, share the receipt, or send the invoice on WhatsApp again (CoreWave's invoice sheet).
export function PaymentDetailSheet({ visible, onClose, client, payment, onEdit, onChanged }: Props) {
  const { theme, themed, isDark } = useAppTheme()
  const { colors, spacing } = theme
  const tonal = tonalColors(theme, isDark)
  const gym = useAppSelector(selectGymInfo)
  const can = usePermissions()
  const has = useFeatures()
  const [busy, setBusy] = useState<'send' | 'resend' | null>(null)

  const membership = useMemo(
    () => client?.membershipHistory?.find((m: any) => m._id === payment?.membershipId) ?? null,
    [client?.membershipHistory, payment?.membershipId],
  )
  const receipt = useMemo(
    () => ({
      gym,
      client,
      payment: payment ? { amount: payment.amount, method: payment.method, splits: payment.splits, date: payment.date, remarks: payment.remarks } : null,
      membership,
      receiptNo: payment ? receiptNoFor(payment._id) : undefined,
    }),
    [gym, client, payment, membership],
  )

  const message = payment?.lastMessage
  const failed = message?.status === 'failed' || message?.status === 'skipped'
  const canSend = has('whatsapp') && can('clients.collect') && !!client?.phoneNumber
  const canRetry = !!message?.canResend && has('whatsapp') && (can('whatsapp.chat') || can('whatsapp.settings'))
  const canEdit = !!onEdit && (can('clients.edit') || can('data.delete'))
  const messageLabel = `WhatsApp ${message?.template === 'payment_invoice' ? 'invoice' : 'receipt'} ${whatsappStatusLabel(message?.status).toLowerCase()}`

  const sendInvoice = async () => {
    if (!payment) return
    setBusy('send')
    const response = await api.sendPaymentInvoice(client._id, payment._id)
    setBusy(null)
    if (response.kind === 'ok') Toast.show({ type: 'success', text1: 'Invoice sent on WhatsApp' })
    onChanged()
  }

  const retry = async () => {
    if (!message) return
    setBusy('resend')
    const response = await api.resendWhatsappLog(message.logId)
    setBusy(null)
    if (response.kind === 'ok') Toast.show({ type: 'success', text1: 'Message sent again' })
    onChanged()
  }

  const statusColor = failed ? colors.error : message?.status === 'delivered' || message?.status === 'read' ? colors.success : colors.textDim

  return (
    <AppSheet visible={visible && !!payment} onClose={onClose} dismissible={!busy}>
      {payment ? <>
      <Text size="xs" weight="semiBold" style={{ color: colors.textDim, letterSpacing: 0.5 }} text={receiptNoFor(payment._id)} />
      <Text weight="bold" style={{ fontSize: 32, lineHeight: 40, marginTop: 2 }} text={rupees(payment.amount)} />
      <Text size="sm" style={{ color: colors.textDim }}>
        {[payment.date ? format(new Date(payment.date), 'dd MMM yyyy, h:mm a') : null, payment.remarks].filter(Boolean).join(' · ')}
      </Text>

      <View style={themed($card)}>
        {payment.splits && payment.splits.length > 1 ? (
          payment.splits.map((s, i) => (
            <View key={s.method} style={[$row, i > 0 && { marginTop: spacing.xs }]}>
              <Text size="sm" style={{ color: colors.textDim }} text={s.method} />
              <Text size="sm" weight="semiBold" text={rupees(s.amount)} />
            </View>
          ))
        ) : (
          <View style={$row}>
            <Text size="sm" style={{ color: colors.textDim }} text="Paid by" />
            <Text size="sm" weight="semiBold" text={payment.method || '—'} />
          </View>
        )}
        {membership?.planName ? (
          <View style={[$row, { marginTop: spacing.xs }]}>
            <Text size="sm" style={{ color: colors.textDim }} text="Plan" />
            <Text size="sm" weight="semiBold" text={membership.planName} />
          </View>
        ) : null}
        {message ? (
          <View style={[themed($messageRow)]}>
            <Ionicons name="logo-whatsapp" size={16} color={colors.success} />
            <View style={{ flex: 1, marginLeft: spacing.xs }}>
              <Text size="xs" weight="semiBold" style={{ color: statusColor }} text={messageLabel} />
              {failed && message.errorMessage ? (
                <Text size="xxs" style={{ color: colors.textDim, marginTop: 2 }} text={message.errorMessage.replace(/^Skipped: /, '')} />
              ) : null}
            </View>
            {canRetry ? (
              <Button
                title={busy === 'resend' ? 'Sending…' : 'Retry'}
                variant="tonal"
                onPress={retry}
                disabled={!!busy}
                style={{ height: 34, paddingHorizontal: 12, borderRadius: 10 }}
                textStyle={{ fontSize: 13 }}
                icon={<RotateCw size={14} color={tonal.text} />}
              />
            ) : null}
          </View>
        ) : null}
      </View>

      <View style={{ gap: spacing.sm }}>
        {canSend ? (
          <Button
            title={busy === 'send' ? 'Sending…' : message ? 'Send invoice on WhatsApp again' : 'Send invoice on WhatsApp'}
            onPress={sendInvoice}
            disabled={!!busy}
            icon={<Ionicons name="logo-whatsapp" size={18} color="#FFFFFF" />}
          />
        ) : null}
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          {visible ? <ShareReceiptButton receipt={receipt} variant="tonal" style={{ flex: 1 }} /> : null}
          {canEdit ? (
            <Button
              title="Edit bill"
              variant="tonal"
              style={{ flex: 1 }}
              onPress={() => onEdit!(payment)}
              disabled={!!busy}
              icon={<Pencil size={16} color={tonal.text} />}
            />
          ) : null}
        </View>
      </View>
      </> : null}
    </AppSheet>
  )
}

const $card: ThemedStyle<ViewStyle> = ({ colors, spacing }) => ({
  backgroundColor: colors.background,
  borderRadius: 16,
  padding: spacing.md,
  marginTop: spacing.md,
  marginBottom: spacing.md,
})

const $row: ViewStyle = { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }

const $messageRow: ThemedStyle<ViewStyle> = ({ colors, spacing }) => ({
  flexDirection: 'row',
  alignItems: 'center',
  marginTop: spacing.sm,
  paddingTop: spacing.sm,
  borderTopWidth: 1,
  borderTopColor: colors.border,
})
