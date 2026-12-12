import React, { useEffect, useState } from 'react'
import { View, TextStyle } from 'react-native'
import { BottomSheetTextInput } from '@gorhom/bottom-sheet'
import { useAppTheme } from '@/theme/context'
import { Text } from '@/components/Text'
import { Button } from '@/components/Button'
import { ThemedStyle } from '@/theme/types'
import { api } from '@/services/Api'
import Toast from 'react-native-toast-message'
import { useNavigation } from '@react-navigation/native'
import { AppSheet } from '@/components/common/AppSheet'
import { PaymentMethodSplit, PaymentSplit, splitsError, splitsMethod, splitsPayload } from '@/components/payments/PaymentMethodSplit'

type Props = {
    visible: boolean
    onClose: () => void
    client: any
    onSuccess: () => void
}

const CollectPaymentModal = ({ visible, onClose, client, onSuccess }: Props) => {
    const { theme: { colors, spacing }, themed } = useAppTheme()
    const navigation = useNavigation<any>()
    const [amount, setAmount] = useState('')
    const [splits, setSplits] = useState<PaymentSplit[]>([{ method: 'Cash', amount: 0 }])
    const [remarks, setRemarks] = useState('')
    const [loading, setLoading] = useState(false)

    // Opens ready to clear the whole balance; the amount can still be lowered for a part payment.
    useEffect(() => {
        if (!visible) return
        setAmount(client?.balance > 0 ? String(client.balance) : '')
        setSplits([{ method: 'Cash', amount: 0 }])
        setRemarks('')
    }, [visible, client?.balance])

    const total = Number(amount) || 0

    const handleCollect = async () => {
        if (!total || total <= 0) {
            Toast.show({ type: 'error', text1: 'Enter a valid amount' })
            return
        }
        if (total > (client?.balance || 0)) {
            Toast.show({ type: 'error', text1: 'Amount exceeds balance' })
            return
        }
        const splitError = splitsError(splits, total)
        if (splitError) {
            Toast.show({ type: 'error', text1: splitError })
            return
        }
        const sent = splitsPayload(splits)
        const method = splitsMethod(splits)
        setLoading(true)
        const response = await api.collectPayment({
            clientId: client._id,
            amount: total,
            method,
            splits: sent,
            remarks: remarks || undefined,
        })
        setLoading(false)
        if (response.kind === 'ok') {
            // Ends on the same success screen as adding or renewing, with the balance left and a Share receipt button.
            navigation.navigate('Membership Success', {
                kind: 'payment', clientId: client._id, clientName: client?.name ?? '', paid: total, method, splits: sent, remarks: remarks || undefined,
                paymentId: response.paymentId,
            })
            onSuccess()
            onClose()
        }
    }

    return (
        <AppSheet visible={visible} onClose={onClose} dismissible={!loading}>
            <Text preset="subheading" weight="bold">Collect payment</Text>
            <Text style={{ color: colors.textDim, marginTop: spacing.xxs, marginBottom: spacing.md }}>
                {client?.name ? `${client.name} · ` : ''}₹{Number(client?.balance || 0).toLocaleString('en-IN')} due
            </Text>
            <BottomSheetTextInput
                placeholder="Amount (₹)"
                keyboardType="number-pad"
                value={amount}
                onChangeText={setAmount}
                style={themed($input)}
                placeholderTextColor={colors.textDim}
                accessibilityLabel="Amount"
            />
            <PaymentMethodSplit total={total} splits={splits} onChange={setSplits} compact />
            <BottomSheetTextInput
                placeholder="Remarks (optional)"
                value={remarks}
                onChangeText={setRemarks}
                style={[themed($input), { marginTop: spacing.md }]}
                placeholderTextColor={colors.textDim}
                accessibilityLabel="Remarks"
            />
            <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm }}>
                <Button title="Cancel" variant="tonal" style={{ flex: 1 }} onPress={onClose} disabled={loading} />
                <Button title={loading ? 'Collecting...' : 'Collect'} style={{ flex: 1 }} onPress={handleCollect} disabled={loading} />
            </View>
        </AppSheet>
    )
}

export default CollectPaymentModal

const $input: ThemedStyle<TextStyle> = ({ colors, spacing }) => ({
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 12,
    marginBottom: spacing.md,
    color: colors.text,
    backgroundColor: colors.background,
})
