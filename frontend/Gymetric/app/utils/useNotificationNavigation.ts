import { useEffect, useRef } from 'react'
import { AppState } from 'react-native'
import * as Notifications from 'expo-notifications'
import { useMMKVString } from 'react-native-mmkv'
import { useAppSelector } from '@/redux/Hooks'
import { selectGymInfo } from '@/redux/state/GymStates'
import { navigate, navigationRef } from '@/navigators/navigationUtilities'
import { usePermissions, useWhatsAppOn } from '@/utils/permissions'
import { refreshChatUnread, clearChatBadge, notifyChatActivity } from '@/utils/chatUnread'

type Target = { screen: 'Home' } | { screen: 'WhatsApp Chat'; params: { memberId?: string | null; phone?: string; name?: string | null } }

const toTarget = (data: any): Target | null => {
  if (!data) return null
  if (data.type === 'whatsapp') {
    return {
      screen: 'WhatsApp Chat',
      params: { memberId: data.memberId ?? null, phone: data.phone, name: data.name ?? null },
    }
  }
  if (data.screen === 'Home') return { screen: 'Home' }
  return null
}

// Module-level so a remount (e.g. logging out and back in) doesn't replay the cold-start tap.
const handledIds = new Set<string>()

// Handles notification taps (warm and cold start), refreshes the unread badge on pushes and on returning to the app.
export function useNotificationNavigation() {
  const [authToken] = useMMKVString('authToken')
  const gymInfo = useAppSelector(selectGymInfo)
  const can = usePermissions()
  const whatsAppOn = useWhatsAppOn()
  const pending = useRef<Target | null>(null)
  const latest = useRef({ authToken, gymInfo, can, whatsAppOn })
  latest.current = { authToken, gymInfo, can, whatsAppOn }

  // Runs the pending target once the user is logged in, gym info (permissions) has loaded and navigation is ready.
  const flush = () => {
    const target = pending.current
    if (!target) return
    const { authToken: token, gymInfo: info, can: allowed, whatsAppOn: waOn } = latest.current
    if (!token || !info || !navigationRef.isReady()) return
    pending.current = null
    if (target.screen === 'WhatsApp Chat' && waOn && allowed('whatsapp.chat') && target.params.phone) {
      navigate('WhatsApp Chat', target.params)
    } else {
      navigate('Home')
    }
  }

  const enqueue = (response: Notifications.NotificationResponse | null) => {
    if (!response) return
    const id = response.notification.request.identifier
    if (handledIds.has(id)) return
    handledIds.add(id)
    const target = toTarget(response.notification.request.content.data)
    if (!target) return
    pending.current = target
    flush()
  }

  useEffect(() => {
    Notifications.getLastNotificationResponseAsync().then(enqueue).catch(() => {})
    const tap = Notifications.addNotificationResponseReceivedListener(enqueue)
    const received = Notifications.addNotificationReceivedListener((notification) => {
      if (notification.request.content.data?.type === 'whatsapp') notifyChatActivity()
    })
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active' && latest.current.authToken) refreshChatUnread()
    })
    // Navigation may not be ready (or gym info not loaded) when the tap arrives; retry while a target is pending.
    const retry = setInterval(flush, 400)
    return () => {
      tap.remove()
      received.remove()
      appState.remove()
      clearInterval(retry)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    flush()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authToken, gymInfo])

  // Forced logouts (expired token) also clear the app icon badge.
  useEffect(() => {
    if (!authToken) clearChatBadge()
  }, [authToken])
}
