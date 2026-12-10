import { useEffect, useState } from 'react'
import * as Notifications from 'expo-notifications'
import { api } from '@/services/Api'

let unread = 0
const listeners = new Set<(count: number) => void>()

export const refreshChatUnread = async () => {
  const response = await api.chatUnread()
  if (response.kind !== 'ok') return
  unread = response.data?.count ?? 0
  listeners.forEach((listener) => listener(unread))
  Notifications.setBadgeCountAsync(unread).catch(() => {})
}

export const clearChatBadge = () => {
  unread = 0
  listeners.forEach((listener) => listener(0))
  Notifications.setBadgeCountAsync(0).catch(() => {})
}

export function useChatUnread(poll = false) {
  const [count, setCount] = useState(unread)
  useEffect(() => {
    listeners.add(setCount)
    if (!poll) return () => { listeners.delete(setCount) }
    refreshChatUnread()
    const timer = setInterval(refreshChatUnread, 60_000)
    return () => {
      listeners.delete(setCount)
      clearInterval(timer)
    }
  }, [poll])
  return count
}

// What chat the user has on screen, so a reply there refreshes it instead of showing a banner.
type ChatView = { kind: 'list' } | { kind: 'thread'; memberId?: string | null; phone?: string }
let onScreen: ChatView | null = null
const activityListeners = new Set<() => void>()

export const showingChat = (view: ChatView) => {
  onScreen = view
  return () => { if (onScreen === view) onScreen = null }
}

export const isReplyOnScreen = (data: any) => {
  if (!onScreen || data?.type !== 'whatsapp') return false
  if (onScreen.kind === 'list') return true
  if (data.memberId && data.memberId === onScreen.memberId) return true
  return !!data.phone && !!onScreen.phone && String(data.phone).slice(-10) === onScreen.phone.slice(-10)
}

export const onChatActivity = (listener: () => void) => {
  activityListeners.add(listener)
  return () => { activityListeners.delete(listener) }
}

// A client replied: update the badge and whichever chat screen is open.
export const notifyChatActivity = () => {
  refreshChatUnread()
  activityListeners.forEach((listener) => listener())
}
