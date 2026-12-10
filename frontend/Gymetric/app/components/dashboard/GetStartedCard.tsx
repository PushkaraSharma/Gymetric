import React, { useEffect, useState } from 'react'
import { View, Pressable, ViewStyle, TextStyle } from 'react-native'
import { CreditCard, UserPlus, ImagePlus, ChevronRight, Check, X } from 'lucide-react-native'
import { useAppTheme } from '@/theme/context'
import { ThemedStyle } from '@/theme/types'
import { Text } from '@/components/Text'
import { storage } from '@/utils/LocalStorage'
import { navigate } from '@/navigators/navigationUtilities'
import { useImagePicker } from '@/utils/useImagePicker'
import { api } from '@/services/Api'
import Toast from 'react-native-toast-message'

interface GetStartedCardProps {
  gymId?: string
  totalClients: number
  hasMembershipPlans: boolean
  hasLogo: boolean
}

// Saved per gym, so closing it on one gym doesn't hide it for a new gym on the same phone.
const ESTABLISHED_CLIENTS = 5
const dismissKey = (gymId?: string) => `@get_started_dismissed:${gymId ?? ''}`

export function GetStartedCard({ gymId, totalClients, hasMembershipPlans, hasLogo }: GetStartedCardProps) {
  const { themed, theme: { colors } } = useAppTheme()
  const [dismissed, setDismissed] = useState(false)
  // With no clients yet the checklist is the whole Home screen, so it can't be closed.
  const dismissible = totalClients > 0
  const { showImagePickerOptions, ImagePickerSheet } = useImagePicker()
  const [uploadingLogo, setUploadingLogo] = useState(false)

  // The logo step picks a photo right here; the upload saves it on the gym, and the refresh ticks the step.
  const saveLogo = async (uri: string) => {
    setUploadingLogo(true)
    const upload = await api.uploadGymLogo(uri)
    if (upload.kind === 'ok') {
      await api.gymInfo()
      Toast.show({ type: 'success', text1: 'Logo added' })
    }
    setUploadingLogo(false)
  }

  useEffect(() => {
    setDismissed(storage.getString(dismissKey(gymId)) === 'true')
  }, [gymId])

  const steps = [
    {
      id: 'plan',
      label: 'Add your plans',
      description: 'Monthly, quarterly, yearly, with prices',
      icon: CreditCard,
      completed: hasMembershipPlans,
      action: () => navigate(hasMembershipPlans ? 'Memberships' : 'Starter Plans'),
    },
    {
      id: 'client',
      label: 'Add your first client',
      description: 'Name, phone, plan and payment',
      icon: UserPlus,
      completed: totalClients > 0,
      action: () => navigate('Add Client'),
    },
    {
      id: 'logo',
      label: 'Add your gym logo',
      description: uploadingLogo ? 'Uploading…' : 'It shows on every receipt you share',
      icon: ImagePlus,
      completed: hasLogo,
      action: () => showImagePickerOptions(saveLogo),
    },
  ]

  const completedCount = steps.filter(s => s.completed).length
  const allDone = completedCount === steps.length

  // An established gym isn't new: the logo step alone shouldn't bring the setup card back for it.
  const established = totalClients >= ESTABLISHED_CLIENTS
  if ((dismissed && dismissible) || allDone || established) return null

  const handleDismiss = () => {
    storage.set(dismissKey(gymId), 'true')
    setDismissed(true)
  }

  return (
    <View style={themed($card)}>
      <View style={$header}>
        <View style={{ flex: 1 }}>
          <Text style={themed($title)} text="Set up your gym" />
          <Text style={themed($subtitle)} text={`${completedCount} of ${steps.length} done`} />
        </View>
        {dismissible ? (
          <Pressable onPress={handleDismiss} hitSlop={12} accessibilityLabel="Hide setup checklist">
            <X size={20} color={colors.textDim} />
          </Pressable>
        ) : null}
      </View>
      <View style={themed($progressTrack)}>
        <View style={[themed($progressFill), { width: `${(completedCount / steps.length) * 100}%` }]} />
      </View>
      {steps.map((step) => {
        const Icon = step.icon
        return (
          <Pressable key={step.id} style={themed($stepRow)} onPress={step.action} disabled={step.id === 'logo' && uploadingLogo}>
            <View style={[themed($stepIcon), step.completed && { backgroundColor: colors.successBackground }]}>
              {step.completed ? (
                <Check size={18} color={colors.success} />
              ) : (
                <Icon size={18} color={colors.primary} />
              )}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[themed($stepLabel), step.completed && { color: colors.textDim, textDecorationLine: 'line-through' }]} text={step.label} />
              <Text style={themed($stepDesc)} text={step.description} />
            </View>
            {!step.completed && <ChevronRight size={18} color={colors.textDim} />}
          </Pressable>
        )
      })}
      <ImagePickerSheet />
    </View>
  )
}

const $card: ThemedStyle<ViewStyle> = ({ colors, spacing }) => ({
  backgroundColor: colors.surface,
  borderRadius: 20,
  padding: spacing.md,
  marginBottom: spacing.md,
  borderWidth: 1,
  borderColor: colors.border,
})
const $header: ViewStyle = { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 12 }
const $title: ThemedStyle<TextStyle> = ({ typography, colors }) => ({ fontWeight: typography.bold, fontSize: 18, color: colors.text })
const $subtitle: ThemedStyle<TextStyle> = ({ colors }) => ({ fontSize: 12, color: colors.textDim, marginTop: 2 })
const $progressTrack: ThemedStyle<ViewStyle> = ({ colors, spacing }) => ({ height: 6, backgroundColor: colors.background, borderRadius: 3, marginBottom: spacing.md, overflow: 'hidden' })
const $progressFill: ThemedStyle<ViewStyle> = ({ colors }) => ({ height: '100%', backgroundColor: colors.primary, borderRadius: 3 })
const $stepRow: ThemedStyle<ViewStyle> = ({ spacing }) => ({ flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.sm, gap: 12 })
const $stepIcon: ThemedStyle<ViewStyle> = ({ colors }) => ({ width: 40, height: 40, borderRadius: 12, backgroundColor: colors.primaryBackground, alignItems: 'center', justifyContent: 'center' })
const $stepLabel: ThemedStyle<TextStyle> = ({ typography, colors }) => ({ fontWeight: typography.semiBold, fontSize: 14, color: colors.text })
const $stepDesc: ThemedStyle<TextStyle> = ({ colors }) => ({ fontSize: 12, color: colors.textDim, marginTop: 2 })
