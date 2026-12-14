import React, { useEffect, useMemo, useState } from 'react'
import { ScrollView, View, ViewStyle, TextStyle } from 'react-native'
import { MotiView } from 'moti'
import { format, isSameDay } from 'date-fns'
import { Check, MessageCircle } from 'lucide-react-native'
import { Screen } from '@/components/Screen'
import { Text } from '@/components/Text'
import { Button } from '@/components/Button'
import { useAppTheme } from '@/theme/context'
import { ThemedStyle } from '@/theme/types'
import { api } from '@/services/Api'
import { useAppSelector } from '@/redux/Hooks'
import { selectGymInfo } from '@/redux/state/GymStates'
import { useFeature, usePermissions, useWhatsAppOn } from '@/utils/permissions'
import { FingerprintCard } from '@/components/biometric/FingerprintCard'
import { ShareReceiptButton } from '@/components/ShareReceiptButton'
import { ReceiptInput } from '@/utils/useReceipt'
import { rupees } from '@/utils/money'
import { receiptNoFor } from '@/utils/receiptNo'

type Split = { method: string; amount: number }

export type MembershipSuccessParams =
  | { kind: 'new' | 'renew'; clientId: string; clientName: string; planName: string; startDate: string; total: number; discount: number; paid: number; method: string; splits?: Split[]; paymentId?: string }
  // A due collected from an existing client: no plan sold, just the payment and what is left.
  | { kind: 'payment'; clientId: string; clientName: string; paid: number; method: string; splits?: Split[]; remarks?: string; paymentId?: string }


// Shown after adding a client, renewing or collecting a due: what was sold or paid, what is still due, and a button
// to share the receipt. With WhatsApp on, a new or renewed client already got the confirmation, so there is nothing to
// share by hand; a collected due has no WhatsApp message, so it always offers the receipt.
const MembershipSuccessScreen = ({ route, navigation }: any) => {
  const params = route.params as MembershipSuccessParams
  const sale = params.kind === 'payment' ? null : params
  const { themed, theme: { colors, spacing } } = useAppTheme()
  const gym = useAppSelector(selectGymInfo)
  const whatsappOn = useWhatsAppOn()
  const hasReader = useFeature('biometric')
  const canEnroll = usePermissions()('clients.edit')
  const [client, setClient] = useState<any>(null)

  // The gym's WhatsApp switch can change outside this app (admin panel, another phone), so reload it when this screen opens.
  useEffect(() => {
    api.gymInfo()
  }, [])

  // Same rule the server uses before it sends: WhatsApp connected and switched on, and this message type turned on.
  const sendFlag = sale?.kind === 'new' ? (gym as any)?.whatsappSend?.onboarding : (gym as any)?.whatsappSend?.renewal
  // No phone on file means the server skips the message, so the owner shares the receipt by hand.
  const hasPhone = !!client?.phoneNumber
  const whatsappSends = !!sale && whatsappOn && sendFlag !== false && hasPhone

  // The saved membership gives the real end date and the balance after this payment.
  useEffect(() => {
    api.getClient(params.clientId).then((response) => {
      if (response.kind === 'ok') setClient(response.data)
    })
  }, [params.clientId])

  // The membership just sold: the one starting on the chosen day (a renewal may queue after the current one).
  const sold = [client?.upcomingMembership, client?.activeMembership].filter(Boolean)
  const membership = sale
    ? sold.find((m: any) => isSameDay(new Date(m.startDate), new Date(sale.startDate))) ?? (sale.kind === 'renew' ? sold[0] : client?.activeMembership)
    : client?.activeMembership
  const balance = client?.balance ?? (sale ? Math.max(0, sale.total - sale.paid) : 0)
  const showReceipt = params.paid > 0 && !whatsappSends
  // Memoised so the hidden receipt page is drawn once, not on every render.
  const receipt = useMemo<ReceiptInput>(
    () => ({
      gym,
      client: client ?? { name: params.clientName },
      payment: {
        amount: params.paid,
        method: params.method,
        splits: params.splits,
        date: new Date(),
        remarks: !sale
          ? (params.kind === 'payment' && params.remarks) || 'Balance payment'
          : sale.paid < sale.total ? `Partial payment (${rupees(sale.paid)} of ${rupees(sale.total)})` : sale.kind === 'new' ? 'Membership' : 'Membership renewal',
      },
      membership: sale
        ? { planName: sale.planName, startDate: membership?.startDate ?? sale.startDate, endDate: membership?.endDate }
        : membership ? { planName: membership.planName, startDate: membership.startDate, endDate: membership.endDate } : null,
      // Same number the WhatsApp receipt carries for this payment.
      receiptNo: params.paymentId ? receiptNoFor(params.paymentId) : undefined,
    }),
    [gym, client, params],
  )

  const done = () => navigation.goBack()
  const viewClient = () => navigation.replace('Client Profile', { data: { _id: params.clientId } })

  const paidBy = params.splits && params.splits.length > 1
    ? params.splits.map((s) => `${s.method} ${rupees(s.amount)}`).join(' + ')
    : params.method
  const paidRow: [string, string] = ['Paid now', params.paid > 0 ? (params.splits && params.splits.length > 1 ? paidBy : `${rupees(params.paid)} · ${paidBy}`) : '—']
  const rows: [string, string, string?][] = sale
    ? [
        ['Plan', sale.planName],
        ['Dates', membership?.endDate ? `${format(new Date(membership.startDate), 'd MMM')} – ${format(new Date(membership.endDate), 'd MMM yyyy')}` : format(new Date(sale.startDate), 'd MMM yyyy')],
        ...(sale.discount > 0 ? ([['Discount', `− ${rupees(sale.discount)}`]] as [string, string][]) : []),
        ['Total', rupees(sale.total)],
        paidRow,
        ...(balance > 0 ? ([['Balance due', rupees(balance), colors.error]] as [string, string, string][]) : []),
      ]
    : [paidRow, balance > 0 ? ['Still due', rupees(balance), colors.error] : ['Balance', 'Fully paid', colors.success]]

  return (
    <Screen preset="fixed" safeAreaEdges={['top', 'bottom']} contentContainerStyle={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xl, alignItems: 'center' }}>
        <MotiView
          from={{ scale: 0.4, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', damping: 12 }}
          style={[$check, { backgroundColor: colors.success }]}
        >
          <Check size={40} color="#FFFFFF" strokeWidth={3} />
        </MotiView>
        <Text preset="heading" style={$title} text={params.kind === 'new' ? 'Client added' : params.kind === 'renew' ? 'Membership renewed' : 'Payment collected'} />
        <Text style={{ color: colors.textDim, textAlign: 'center', marginTop: 4 }} text={params.clientName} />

        <View style={themed($card)}>
          {rows.map(([label, value, color], index) => (
            <View key={label} style={[$row, index > 0 && { borderTopWidth: 1, borderTopColor: colors.border }]}>
              <Text size="sm" style={{ color: colors.textDim }} text={label} />
              <Text size="sm" weight="semiBold" style={[{ flexShrink: 1, textAlign: 'right' }, color ? { color } : null]} text={value} />
            </View>
          ))}
        </View>

        {whatsappSends ? (
          <View style={[themed($note), { backgroundColor: colors.successBackground }]}>
            <MessageCircle size={18} color={colors.success} />
            <Text size="sm" style={{ color: colors.success, flex: 1 }} text={`${params.kind === 'new' ? 'Welcome' : 'Renewal'} message goes to ${params.clientName.split(' ')[0]} on WhatsApp automatically.`} />
          </View>
        ) : null}

        {params.kind === 'new' && hasReader ? (
          <View style={{ width: '100%', marginTop: spacing.md }}>
            <FingerprintCard kind="member" id={params.clientId} canEdit={canEnroll} autoStart />
          </View>
        ) : null}
      </ScrollView>

      <View style={themed($footer)}>
        {/* Rendered once the client is loaded, so the receipt carries the real end date and balance. */}
        {showReceipt && client ? <ShareReceiptButton receipt={receipt} /> : null}
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <Button title="View client" variant="outline" style={{ flex: 1 }} onPress={viewClient} />
          <Button title="Done" variant={showReceipt ? 'outline' : 'primary'} style={{ flex: 1 }} onPress={done} />
        </View>
      </View>
    </Screen>
  )
}

export default MembershipSuccessScreen

const $check: ViewStyle = { width: 80, height: 80, borderRadius: 40, alignItems: 'center', justifyContent: 'center', marginTop: 24 }

const $title: TextStyle = { marginTop: 16, textAlign: 'center' }

const $card: ThemedStyle<ViewStyle> = ({ colors, spacing }) => ({
  width: '100%',
  marginTop: spacing.lg,
  marginBottom: spacing.md,
  borderRadius: 16,
  borderWidth: 1,
  borderColor: colors.border,
  backgroundColor: colors.surface,
  paddingHorizontal: spacing.md,
})

const $row: ViewStyle = { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, paddingVertical: 12 }

const $note: ThemedStyle<ViewStyle> = ({ spacing }) => ({
  width: '100%',
  flexDirection: 'row',
  alignItems: 'center',
  gap: 10,
  padding: spacing.md,
  borderRadius: 14,
})

const $footer: ThemedStyle<ViewStyle> = ({ colors, spacing }) => ({
  gap: spacing.sm,
  padding: spacing.md,
  borderTopWidth: 1,
  borderTopColor: colors.border,
  backgroundColor: colors.background,
})
