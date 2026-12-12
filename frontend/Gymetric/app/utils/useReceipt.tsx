import React, { useEffect, useMemo, useRef, useState } from 'react'
import { StyleSheet } from 'react-native'
import * as Print from 'expo-print'
import * as Sharing from 'expo-sharing'
import * as FileSystem from 'expo-file-system/legacy'
import { format } from 'date-fns'
import Toast from 'react-native-toast-message'
import { WebView } from 'react-native-webview'
import ViewShot from 'react-native-view-shot'
import { api } from '@/services/Api'
import { generatePaymentReceiptHTML } from '@/utils/paymentReceiptTemplate'
import { rupees } from '@/utils/money'

export type ReceiptInput = {
  gym: any
  client: any
  payment: { amount?: number; method?: string; splits?: { method: string; amount: number }[]; date?: Date | string; remarks?: string } | null
  membership?: { planName?: string; startDate?: Date | string; endDate?: Date | string } | null
  receiptConfig?: any
  // Invoice number from the payment (receiptNoFor). Without one, a temporary number is used.
  receiptNo?: string
}

const day = (value?: Date | string) => (value ? format(new Date(value), 'dd MMM yyyy') : undefined)

// "Cash ₹500 + UPI ₹500" for a split payment, otherwise the one method.
const methodLabel = (payment: ReceiptInput['payment']) =>
  payment?.splits && payment.splits.length > 1
    ? payment.splits.map((s) => `${s.method} ${rupees(s.amount)}`).join(' + ')
    : payment?.method ?? ''

// Builds a payment receipt and shares it as an image or PDF. `captureView` must be rendered (it is off-screen):
// the image is a snapshot of it. `active` loads the gym's receipt settings (logo, signature, footer).
export function useReceipt({ gym, client, payment, membership, receiptConfig, receiptNo: invoiceNo }: ReceiptInput, active = true) {
  const viewShotRef = useRef<any>(null)
  const [webViewReady, setWebViewReady] = useState(false)
  const [configLoaded, setConfigLoaded] = useState(false)
  const [serverConfig, setServerConfig] = useState<any>(null)
  const [sharing, setSharing] = useState<'image' | 'pdf' | null>(null)
  // One number per receipt, so the image, the PDF and the file names agree.
  const receiptNo = useMemo(
    () => invoiceNo ?? `GK-${Date.now().toString().slice(-8)}`,
    [invoiceNo, client?._id, payment?.amount, payment?.date],
  )

  useEffect(() => {
    if (!active) {
      setWebViewReady(false)
      setConfigLoaded(false)
      return
    }
    api.getSettings()
      .then((res) => {
        if (res.kind === 'ok') setServerConfig(res.data?.receipt || null)
      })
      .finally(() => setConfigLoaded(true))
  }, [active])

  const config = useMemo(
    () => ({ ...(serverConfig || {}), ...(receiptConfig || {}), logo: receiptConfig?.logo || serverConfig?.logo || gym?.logo }),
    [gym?.logo, receiptConfig, serverConfig],
  )

  const html = useMemo(() => {
    const balance = client?.balance || 0
    return generatePaymentReceiptHTML({
      gym: { name: gym?.name || 'Gym', address: gym?.address, phone: gym?.contactNumber, gstin: gym?.gstin, logo: config?.logo || gym?.logo },
      client: { name: client?.name, phoneNumber: client?.phoneNumber },
      payment: { amount: payment?.amount ?? 0, method: methodLabel(payment), date: day(payment?.date ?? new Date())!, remarks: payment?.remarks },
      membership: membership?.planName ? { planName: membership.planName, startDate: day(membership.startDate), endDate: day(membership.endDate) } : undefined,
      balance,
      receiptNo,
      receiptConfig: config,
      status: balance > 0 || payment?.remarks?.includes('Partial') ? 'PARTIAL' : 'PAID',
    })
  }, [client, gym, membership, config, payment, receiptNo])

  const fileName = (ext: 'pdf' | 'png') =>
    `Receipt-${receiptNo}-${(client?.name || 'Client').replace(/[^a-zA-Z0-9]/g, '-').replace(/-+/g, '-')}.${ext}`

  const named = async (uri: string, ext: 'pdf' | 'png') => {
    const dest = `${FileSystem.cacheDirectory}${fileName(ext)}`
    await FileSystem.copyAsync({ from: uri, to: dest })
    return dest
  }

  const sharePdf = async () => {
    setSharing('pdf')
    try {
      const { uri } = await Print.printToFileAsync({ html })
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(await named(uri, 'pdf'), { mimeType: 'application/pdf', dialogTitle: 'Share receipt' })
      }
      return true
    } catch {
      Toast.show({ type: 'error', text1: 'Could not create the receipt' })
      return false
    } finally {
      setSharing(null)
    }
  }

  const shareImage = async () => {
    if (!webViewReady) {
      Toast.show({ type: 'info', text1: 'Receipt is still loading' })
      return false
    }
    setSharing('image')
    try {
      const uri = await viewShotRef.current?.capture?.()
      if (uri && (await Sharing.isAvailableAsync())) {
        await Sharing.shareAsync(await named(uri, 'png'), { mimeType: 'image/png', dialogTitle: 'Share receipt' })
      }
      return true
    } catch {
      Toast.show({ type: 'error', text1: 'Could not create the receipt image' })
      return false
    } finally {
      setSharing(null)
    }
  }

  const captureView = active ? (
    <ViewShot ref={viewShotRef} style={styles.capture} options={{ format: 'png', quality: 0.95 }}>
      <WebView originWhitelist={['*']} source={{ html }} style={styles.page} scrollEnabled={false} onLoadEnd={() => setWebViewReady(true)} />
    </ViewShot>
  ) : null

  return { html, captureView, shareImage, sharePdf, sharing, ready: webViewReady && configLoaded, configLoaded, webViewReady }
}

// The receipt page is 1080 × 1520 (a crisp image for WhatsApp); it is drawn off-screen and snapshotted.
export const RECEIPT_PAGE = { width: 1080, height: 1520 }

const styles = StyleSheet.create({
  capture: { position: 'absolute', left: -10000, top: 0, ...RECEIPT_PAGE, backgroundColor: '#FFFFFF', overflow: 'hidden' },
  page: { ...RECEIPT_PAGE, backgroundColor: '#FFFFFF' },
})
