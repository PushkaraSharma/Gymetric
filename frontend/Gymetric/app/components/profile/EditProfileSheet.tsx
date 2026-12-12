import React, { forwardRef, useCallback, useImperativeHandle, useRef, useState } from 'react'
import { View, ViewStyle, TextStyle } from 'react-native'
import { BottomSheetModal, BottomSheetTextInput, BottomSheetView } from '@gorhom/bottom-sheet'
import { BlurBackdrop } from '@/components/common/BlurBackdrop'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Lock } from 'lucide-react-native'
import Toast from 'react-native-toast-message'
import { Text } from '@/components/Text'
import { Button } from '@/components/Button'
import { useAppTheme } from '@/theme/context'
import { ThemedStyle } from '@/theme/types'
import { api } from '@/services/Api'

export type EditProfileSheetRef = { present: () => void }

type Props = { name: string; phoneNumber: string; onSaved: (me: any) => void }

// Edit your own name. The phone number is the login, so it is shown but not editable here.
export const EditProfileSheet = forwardRef<EditProfileSheetRef, Props>(function EditProfileSheet({ name, phoneNumber, onSaved }, ref) {
  const sheetRef = useRef<BottomSheetModal>(null)
  const { bottom } = useSafeAreaInsets()
  const { themed, theme: { colors, spacing } } = useAppTheme()
  const [draft, setDraft] = useState(name)
  const [saving, setSaving] = useState(false)

  useImperativeHandle(ref, () => ({
    present: () => {
      setDraft(name)
      sheetRef.current?.present()
    },
  }))

  const renderBackdrop = useCallback(
    (props: any) => <BlurBackdrop {...props} />,
    [],
  )

  const trimmed = draft.trim()
  const changed = trimmed.length > 0 && trimmed !== name

  const save = async () => {
    setSaving(true)
    const response = await api.updateMe({ name: trimmed })
    setSaving(false)
    if (response.kind !== 'ok') return
    onSaved(response.data)
    sheetRef.current?.dismiss()
    Toast.show({ type: 'success', text1: 'Profile updated' })
    api.gymInfo() // the greeting on Home uses this name
  }

  return (
    <BottomSheetModal
      ref={sheetRef}
      enableDynamicSizing
      keyboardBehavior="interactive"
      keyboardBlurBehavior="restore"
      android_keyboardInputMode="adjustResize"
      backdropComponent={renderBackdrop}
      backgroundStyle={{ backgroundColor: colors.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28 }}
      handleIndicatorStyle={{ backgroundColor: colors.border }}
    >
      <BottomSheetView style={{ paddingHorizontal: spacing.md, paddingBottom: bottom + spacing.md }}>
        <Text weight="semiBold" size="lg" text="Edit profile" />

        <Text size="xs" weight="medium" style={themed($label)} text="Your name" />
        <BottomSheetTextInput
          value={draft}
          onChangeText={setDraft}
          autoCapitalize="words"
          autoCorrect={false}
          returnKeyType="done"
          onSubmitEditing={() => changed && save()}
          placeholder="Your name"
          placeholderTextColor={colors.textDim}
          accessibilityLabel="Your name"
          style={[themed($input), { borderColor: colors.primary }]}
        />

        <Text size="xs" weight="medium" style={themed($label)} text="Phone number" />
        <View style={themed($locked)}>
          <Text style={{ flex: 1, color: colors.textDim }} text={phoneNumber} />
          <Lock size={16} color={colors.textDim} />
        </View>
        <Text size="xxs" style={{ color: colors.textDim, marginTop: 6 }} text="This is your login number. To change it, chat with us from Help." />

        <Button title="Save" loading={saving} disabled={!changed || saving} onPress={save} style={{ marginTop: spacing.lg }} />
      </BottomSheetView>
    </BottomSheetModal>
  )
})

const $label: ThemedStyle<TextStyle> = ({ colors, spacing }) => ({ color: colors.textDim, marginTop: spacing.md, marginBottom: 6 })

const $input: ThemedStyle<TextStyle> = ({ colors }) => ({
  height: 50,
  borderWidth: 1.5,
  borderRadius: 12,
  paddingHorizontal: 14,
  fontSize: 16,
  color: colors.text,
  backgroundColor: colors.surface,
})

const $locked: ThemedStyle<ViewStyle> = ({ colors }) => ({
  height: 50,
  borderRadius: 12,
  paddingHorizontal: 14,
  flexDirection: 'row',
  alignItems: 'center',
  borderWidth: 1,
  borderColor: colors.border,
  backgroundColor: colors.background,
})
