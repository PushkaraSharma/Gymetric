import React, { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Pressable, View, ViewStyle } from 'react-native'
import { Fingerprint } from 'lucide-react-native'
import Toast from 'react-native-toast-message'
import { Text } from '@/components/Text'
import { Button } from '@/components/Button'
import { AppSheet } from '@/components/common/AppSheet'
import { useAppTheme } from '@/theme/context'
import { api } from '@/services/Api'
import { ThemedStyle } from '@/theme/types'
import { useFeature, useReaderReady } from '@/utils/permissions'

type View_ = {
  readerEnabled: boolean
  fingerprint: { status: 'none' | 'pending' | 'enrolled'; pin: number | null; canEnroll: boolean; doorLock: 'balance' | 'membership' | null }
}

type Props = {
  kind: 'member' | 'staff'
  id: string
  canEdit: boolean
  // Bumps when the parent changes something that affects the door (payment, renewal).
  refreshKey?: unknown
  // Open the register sheet as soon as the reader is ready (after adding a client or staff).
  autoStart?: boolean
  style?: ViewStyle
}

const calls = {
  member: {
    view: api.memberFingerprint,
    start: api.startMemberFingerprint,
    confirm: api.confirmMemberFingerprint,
    cancel: api.cancelMemberFingerprint,
  },
  staff: {
    view: api.staffFingerprint,
    start: api.startStaffFingerprint,
    confirm: api.confirmStaffFingerprint,
    cancel: api.cancelStaffFingerprint,
  },
}

// How often the open register sheet asks whether the reader has saved the finger (CoreWave web polls every 2s).
const POLL_MS = 2000

type Phase = 'starting' | 'waiting' | 'saving' | 'error'

export function FingerprintCard({ kind, id, canEdit, refreshKey, autoStart, style }: Props) {
  const { themed, theme: { colors, spacing } } = useAppTheme()
  const hasReader = useFeature('biometric')
  const readerReady = useReaderReady()
  const [view, setView] = useState<View_ | null>(null)
  const [open, setOpen] = useState(false)
  const [reenroll, setReenroll] = useState(false)
  const [phase, setPhase] = useState<Phase>('starting')
  const [error, setError] = useState<string | null>(null)
  const [pin, setPin] = useState<number | null>(null)
  // Each open of the sheet is a session; once it ends (saved, cancelled or closed) its late replies are ignored.
  const session = useRef(0)
  const finished = useRef(true)
  const autoStarted = useRef(false)

  const load = useCallback(async () => {
    const response = await calls[kind].view(id)
    if (response.kind === 'ok') setView(response.data)
  }, [kind, id])

  useEffect(() => { if (hasReader) load() }, [hasReader, load, refreshKey])

  const finish = useCallback((snapshot?: View_) => {
    if (finished.current) return
    finished.current = true
    session.current++
    if (snapshot) setView(snapshot)
    setOpen(false)
    Toast.show({ type: 'success', text1: 'Fingerprint saved' })
    load()
  }, [load])

  // Like the web: the sheet starts registration on the reader as it opens.
  const openSheet = useCallback(async (opts?: { silent?: boolean }) => {
    if (!view?.readerEnabled || !readerReady) {
      if (!opts?.silent) {
        Toast.show({
          type: 'error',
          text1: 'Entrance reader is not set up',
          text2: view?.readerEnabled
            ? 'Connect it in Settings → Entrance reader, then register fingerprints.'
            : 'Turn it on in Settings → Entrance reader, then register fingerprints.',
        })
      }
      return
    }
    const run = ++session.current
    finished.current = false
    setReenroll(view?.fingerprint.status === 'enrolled')
    setError(null)
    setPin(view?.fingerprint.pin ?? null)
    setPhase('starting')
    const response = await calls[kind].start(id)
    if (run !== session.current) return
    if (response.kind !== 'ok') {
      finished.current = true
      return
    }
    setPin(response.data?.pin ?? null)
    setPhase('waiting')
    setOpen(true)
  }, [view, readerReady, kind, id])

  useEffect(() => {
    if (!autoStart || autoStarted.current || !view || !canEdit) return
    if (!view.readerEnabled || !readerReady) return
    if (view.fingerprint.status === 'enrolled' || view.fingerprint.doorLock) return
    autoStarted.current = true
    openSheet({ silent: true })
  }, [autoStart, view, canEdit, readerReady, openSheet])

  // Poll only after start succeeded, so every reply already reflects this registration, and close on its own once
  // the reader uploads the finger (the server marks it enrolled).
  useEffect(() => {
    if (!open || phase !== 'waiting') return
    const run = session.current
    const timer = setInterval(async () => {
      const response = await calls[kind].view(id)
      if (run !== session.current) return
      if (response.kind !== 'ok') {
        clearInterval(timer)
        setError('Lost touch with GymKarta. Close this and try again.')
        setPhase('error')
        return
      }
      if (response.data?.fingerprint?.status === 'enrolled') finish(response.data)
    }, POLL_MS)
    return () => clearInterval(timer)
  }, [open, phase, kind, id, finish])

  const markEnrolled = async () => {
    const run = session.current
    setPhase('saving')
    const response = await calls[kind].confirm(id)
    if (run !== session.current) return
    if (response.kind === 'ok') finish()
    else {
      setError(response.message ?? 'Could not save the fingerprint.')
      setPhase('waiting')
    }
  }

  // Cancel, swipe down or tap outside: tell the reader to stop registering.
  const dismiss = async () => {
    if (finished.current) return
    finished.current = true
    session.current++
    setOpen(false)
    await calls[kind].cancel(id)
    load()
  }

  if (!hasReader || !view) return null
  const { status, doorLock, canEnroll } = view.fingerprint
  const readerSet = view.readerEnabled && readerReady

  const title =
    !readerSet ? 'Entrance reader is not set up'
      : doorLock === 'balance' ? 'Door locked: balance due'
        : doorLock === 'membership' ? 'Door locked: no active plan'
          : status === 'enrolled' ? 'Fingerprint enrolled'
            : status === 'pending' ? 'Registration not finished'
              : 'Fingerprint not enrolled'

  const hint =
    !readerSet ? 'Set up the reader first, then register their fingerprint.'
      : doorLock === 'balance' ? 'Clear the balance and the reader opens for them again.'
        : doorLock === 'membership' ? 'Renew the plan to register or restore the fingerprint.'
          : status === 'pending' ? 'Tap Register fingerprint to try again.'
            : status === 'enrolled' ? 'They can open the door with their finger.'
              : 'Register once and they can walk in with their finger.'

  const locked = !!doorLock
  const blocked = !readerSet || locked
  const who = kind === 'member' ? 'client' : 'staff member'
  const waiting = phase === 'starting' || phase === 'waiting'
  const enrolledQuiet = status === 'enrolled' && readerSet && !locked

  const sheet = (
      <AppSheet visible={open} onClose={dismiss} dismissible={phase !== 'saving'}>
        <View style={{ gap: spacing.sm }}>
          <Text weight="semiBold" size="lg" text={reenroll ? 'Re-enroll fingerprint' : 'Register fingerprint'} />
          {error ? (
            <View style={[themed($alert), { backgroundColor: colors.errorBackground }]}>
              <Text size="xs" style={{ color: colors.error }} text={error} />
            </View>
          ) : null}
          <Text size="sm" text={`Ask the ${who} to put their finger on the door reader. They usually need to press it three times.`} />
          {[
            'Wait for the reader to ask for a finger.',
            'Press the same finger three times.',
            'This closes by itself once the reader saves it.',
            'Cancel tells the reader to stop registering.',
          ].map((step, index) => (
            <Text key={step} size="xs" style={{ color: colors.textDim }} text={`${index + 1}. ${step}`} />
          ))}
          {pin !== null ? <Text weight="semiBold" size="sm" text={`PIN ${pin}`} /> : null}
          {waiting && !error ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
              <ActivityIndicator size="small" color={colors.primary} />
              <Text size="xs" style={{ color: colors.textDim }} text={phase === 'starting' ? 'Starting on the reader…' : 'Waiting for the fingerprint…'} />
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm }}>
            <Button title="Cancel" variant="tonal" style={{ flex: 1 }} onPress={dismiss} disabled={phase === 'saving'} />
            <Button
              title="Mark enrolled"
              style={{ flex: 1 }}
              onPress={markEnrolled}
              disabled={phase !== 'waiting'}
              loading={phase === 'saving'}
            />
          </View>
        </View>
      </AppSheet>
  )

  // Enrolled is done; a full card is leftover space. Re-enroll stays as a small action.
  if (enrolledQuiet) {
    return (
      <View style={[themed($compact), style]}>
        <Fingerprint size={16} color={colors.success} />
        <Text size="xs" weight="semiBold" style={{ flex: 1 }} text="Fingerprint enrolled" />
        {canEdit && canEnroll ? (
          <Pressable onPress={() => openSheet()} hitSlop={8}>
            <Text size="xxs" weight="semiBold" style={{ color: colors.primary }} text="Re-enroll" />
          </Pressable>
        ) : null}
        {sheet}
      </View>
    )
  }

  return (
    <View style={[themed($card), style]}>
      <View style={[themed($icon), { backgroundColor: blocked ? colors.errorBackground : colors.primaryBackground }]}>
        <Fingerprint size={20} color={blocked ? colors.error : colors.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text weight="semiBold" size="xs" text={title} style={blocked ? { color: colors.error } : undefined} />
        <Text size="xxs" style={{ color: colors.textDim, marginTop: 2 }} text={hint} />
        {canEdit && (canEnroll || !readerSet) && (
          <View style={{ flexDirection: 'row', marginTop: spacing.xs }}>
            <Pressable style={[themed($btn), { backgroundColor: colors.primary, borderColor: colors.primary }]} onPress={() => openSheet()}>
              <Text size="xxs" weight="semiBold" style={{ color: colors.white }} text="Register fingerprint" />
            </Pressable>
          </View>
        )}
      </View>
      {sheet}
    </View>
  )
}

const $compact: ThemedStyle<ViewStyle> = ({ spacing }) => ({
  flexDirection: 'row',
  alignItems: 'center',
  gap: spacing.sm,
  paddingVertical: 4,
})

const $card: ThemedStyle<ViewStyle> = ({ colors, spacing }) => ({
  flexDirection: 'row',
  gap: spacing.sm,
  padding: spacing.md,
  borderRadius: 16,
  borderWidth: 1,
  borderColor: colors.border,
  backgroundColor: colors.surface,
})

const $icon: ThemedStyle<ViewStyle> = () => ({
  width: 40,
  height: 40,
  borderRadius: 12,
  alignItems: 'center',
  justifyContent: 'center',
})

const $btn: ThemedStyle<ViewStyle> = ({ colors, spacing }) => ({
  paddingVertical: 6,
  paddingHorizontal: spacing.sm,
  borderRadius: 999,
  borderWidth: 1,
  borderColor: colors.border,
})

const $alert: ThemedStyle<ViewStyle> = ({ spacing }) => ({
  padding: spacing.sm,
  borderRadius: 12,
})
