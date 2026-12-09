import React, { useEffect, useRef } from 'react'
import { Modal, View, TouchableWithoutFeedback, ViewStyle, ActivityIndicator } from 'react-native'
import { Text } from '@/components/Text'
import { Button } from '@/components/Button'
import { useAppTheme } from '@/theme/context'
import { ThemedStyle } from '@/theme/types'
import { spacing } from '@/theme/spacing'
import { useReceipt } from '@/utils/useReceipt'
import { getReceiptFormatPreference } from '@/utils/receiptPreferences'

type Props = {
    visible: boolean
    onClose: () => void
    gym: any
    client: any
    payment: any
    membership?: any
    receiptConfig?: any
}

// Share a receipt after collecting a payment. Add client and renew use the success screen instead.
const ShareReceiptModal = ({ visible, onClose, gym, client, payment, membership, receiptConfig }: Props) => {
    const { themed, theme: { colors } } = useAppTheme()
    const receipt = useReceipt({ gym, client, payment, membership, receiptConfig }, visible)
    const autoShared = useRef(false)

    // A saved format preference shares straight away, as before.
    useEffect(() => {
        if (!visible) {
            autoShared.current = false
            return
        }
        if (autoShared.current || !receipt.configLoaded) return
        const preference = getReceiptFormatPreference()
        if (preference === 'pdf') {
            autoShared.current = true
            receipt.sharePdf().then(onClose)
        } else if (preference === 'image' && receipt.webViewReady) {
            autoShared.current = true
            receipt.shareImage().then(onClose)
        }
    }, [visible, receipt.configLoaded, receipt.webViewReady])

    return (
        <Modal transparent visible={visible} animationType="fade" onRequestClose={onClose}>
            {receipt.captureView}
            <TouchableWithoutFeedback onPress={onClose}>
                <View style={themed($overlay)}>
                    <TouchableWithoutFeedback>
                        <View style={themed($box)}>
                            <Text preset="subheading" weight="bold">Share Receipt</Text>
                            <Text size="xs" style={{ color: colors.textDim, marginVertical: spacing.sm }}>
                                Payment of ₹{payment?.amount} recorded successfully
                            </Text>
                            {receipt.sharing ? (
                                <ActivityIndicator color={colors.primary} />
                            ) : (
                                <>
                                    <Button title="Share as Image" onPress={() => receipt.shareImage().then((ok) => ok && onClose())} style={{ marginBottom: spacing.sm }} disabled={!receipt.ready} />
                                    <Button title="Share as PDF" onPress={() => receipt.sharePdf().then((ok) => ok && onClose())} variant="outline" style={{ marginBottom: spacing.sm }} disabled={!receipt.configLoaded} />
                                    <Button title="Skip" variant="outline" onPress={onClose} />
                                </>
                            )}
                        </View>
                    </TouchableWithoutFeedback>
                </View>
            </TouchableWithoutFeedback>
        </Modal>
    )
}

export default ShareReceiptModal

const $overlay: ThemedStyle<ViewStyle> = () => ({
    flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', padding: 20,
})

const $box: ThemedStyle<ViewStyle> = ({ colors, spacing: sp }) => ({
    backgroundColor: colors.background, borderRadius: 20, padding: sp.lg, width: '100%', maxWidth: 340,
})
