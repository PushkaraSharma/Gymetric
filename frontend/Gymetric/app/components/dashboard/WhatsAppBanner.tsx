import React from 'react'
import { View, TouchableOpacity, ViewStyle, TextStyle } from 'react-native'
import { MotiView } from 'moti'
import { X } from 'lucide-react-native'
import { Ionicons } from '@expo/vector-icons'
import { useAppTheme } from '@/theme/context'
import { ThemedStyle } from '@/theme/types'
import { Text } from '@/components/Text'
import { Button } from '@/components/Button'
import { navigate } from '@/navigators/navigationUtilities'

interface WhatsAppBannerProps {
  // upgrade: the plan has no WhatsApp (Free), so this is the Pro pitch. connect: the plan has it but no number is connected.
  mode: 'upgrade' | 'connect'
  onDismiss: () => void
}

const COPY = {
  upgrade: {
    title: 'WhatsApp reminders · Pro',
    body: 'Welcome, renewal and expiry messages go out on WhatsApp by themselves, so fewer clients lapse.',
    action: 'See Pro',
  },
  connect: {
    title: 'Connect WhatsApp',
    body: 'Your plan includes WhatsApp. Connect your business number to start automatic messages.',
    action: 'Connect now',
  },
}

export function WhatsAppBanner({ mode, onDismiss }: WhatsAppBannerProps) {
  const copy = COPY[mode]
  const { themed, theme: { colors, spacing, typography } } = useAppTheme()

  return (
    <MotiView from={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} style={themed($banner)}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Ionicons name="logo-whatsapp" size={20} color="white" style={{ marginRight: 8 }} />
          <Text preset="bold" style={{ color: 'white', fontSize: 16 }} text={copy.title} />
        </View>
        <TouchableOpacity onPress={onDismiss} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
          <X color="white" size={20} />
        </TouchableOpacity>
      </View>
      <Text
        size="xs"
        style={{ color: 'rgba(255,255,255,0.9)', marginTop: 8, marginBottom: 12, lineHeight: 18 }}
        text={copy.body}
      />
      <Button
        title={copy.action}
        variant="primary"
        style={{ backgroundColor: 'white', height: 36, minHeight: 36, paddingVertical: 0, alignSelf: 'flex-start', paddingHorizontal: 16 }}
        textStyle={{ color: colors.primary, fontSize: 12, fontWeight: typography.bold }}
        onPress={() => navigate(mode === 'upgrade' ? 'Plans' : 'WhatsApp Premium')}
      />
    </MotiView>
  )
}

const $banner: ThemedStyle<ViewStyle> = ({ colors, spacing }) => ({
  backgroundColor: colors.palette.indigo500,
  borderRadius: 16,
  padding: spacing.md,
  marginBottom: spacing.md,
  shadowColor: colors.palette.indigo500,
  shadowOffset: { width: 0, height: 4 },
  shadowOpacity: 0.2,
  shadowRadius: 8,
  elevation: 4,
})
