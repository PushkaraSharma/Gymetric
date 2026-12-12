import React, { useRef } from 'react'
import { Pressable, TextInput, TextStyle, View, ViewStyle } from 'react-native'
import { BottomSheetTextInput } from '@gorhom/bottom-sheet'
import { MaterialCommunityIcons } from '@expo/vector-icons'
import { Check, Split, X } from 'lucide-react-native'
import { useAppTheme } from '@/theme/context'
import { ThemedStyle } from '@/theme/types'
import { Text } from '@/components/Text'
import { tonalColors } from '@/components/Button'
import { rupees } from '@/utils/money'

export type PaymentSplit = { method: string; amount: number }

export const PAYMENT_METHODS = [
  { id: 'Cash', icon: 'cash-multiple' as const },
  { id: 'UPI', icon: 'qrcode-scan' as const },
  { id: 'Card', icon: 'credit-card' as const },
  { id: 'Transfer', icon: 'bank' as const },
]

const usedSplits = (splits: PaymentSplit[]) => splits.filter((s) => s.amount > 0)

/** What goes in `payments.method`: the one method used, or `Split` when the amount was shared. */
export const splitsMethod = (splits: PaymentSplit[]) => {
  if (splits.length <= 1) return splits[0]?.method ?? 'Cash'
  const used = usedSplits(splits)
  return used.length > 1 ? 'Split' : used[0]?.method ?? splits[0].method
}

/** Splits to send to the server, or undefined when only one method was used. */
export const splitsPayload = (splits: PaymentSplit[]) => {
  const used = usedSplits(splits)
  return splits.length > 1 && used.length > 1 ? used : undefined
}

export const splitsError = (splits: PaymentSplit[], total: number) => {
  if (splits.length <= 1 || total <= 0) return null
  const used = usedSplits(splits)
  if (!used.length) return 'Enter how much was paid by each method'
  const sum = used.reduce((s, x) => s + x.amount, 0)
  return sum === total ? null : `Methods add up to ${rupees(sum)}, not ${rupees(total)}`
}

type Props = {
  total: number
  splits: PaymentSplit[]
  onChange: (splits: PaymentSplit[]) => void
  /** Section heading shown on the left of the Split payment toggle. */
  label?: string
  /** Smaller chips for sheets. */
  compact?: boolean
  /** Inputs must be BottomSheetTextInput inside a bottom sheet so the keyboard lifts the sheet. */
  inSheet?: boolean
}

/**
 * One method by default; "Split payment" shows an amount box per method so a bill can be paid
 * half by cash and half by UPI. One entry means a single method, four entries means split mode.
 */
export function PaymentMethodSplit({ total, splits, onChange, label = 'Payment Method', compact, inSheet = compact }: Props) {
  const { theme, themed, isDark } = useAppTheme()
  const { colors, spacing } = theme
  const tonal = tonalColors(theme, isDark)
  const split = splits.length > 1
  const selected = splits[0]?.method ?? 'Cash'
  const Input = inSheet ? BottomSheetTextInput : TextInput
  const inputRefs = useRef<Record<string, any>>({})

  const startSplit = () =>
    onChange(PAYMENT_METHODS.map(({ id }) => ({ method: id, amount: id === selected ? total : 0 })))

  const endSplit = () => {
    const first = usedSplits(splits)[0]?.method ?? selected
    onChange([{ method: first, amount: 0 }])
  }

  const setAmount = (method: string, text: string) =>
    onChange(splits.map((s) => (s.method === method ? { ...s, amount: Number(text.replace(/\D/g, '')) || 0 } : s)))

  const sum = usedSplits(splits).reduce((s, x) => s + x.amount, 0)
  const left = total - sum

  const tapSplitRow = (method: string, current: number) => {
    if (left > 0) {
      onChange(splits.map((s) => (s.method === method ? { ...s, amount: current + left } : s)))
    }
    inputRefs.current[method]?.focus?.()
  }

  return (
    <View>
      <View style={$headerRow}>
        <Text size="xs" weight="semiBold" style={themed($heading)}>
          {label.toUpperCase()}
        </Text>
        <Pressable onPress={split ? endSplit : startSplit} style={$toggle} accessibilityRole="button" hitSlop={8}>
          {split ? <X size={14} color={colors.primary} /> : <Split size={14} color={colors.primary} />}
          <Text size="xs" weight="semiBold" style={{ color: colors.primary }}>
            {split ? 'Use one method' : 'Split payment'}
          </Text>
        </Pressable>
      </View>

      {!split ? (
        <View style={$grid}>
          {PAYMENT_METHODS.map(({ id, icon }) => {
            const on = selected === id
            return (
              <Pressable
                key={id}
                onPress={() => onChange([{ method: id, amount: 0 }])}
                style={[themed(compact ? $chipCompact : $chip), { backgroundColor: on ? tonal.background : colors.background, borderColor: on ? colors.primary : colors.border }]}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                accessibilityLabel={id}
              >
                <MaterialCommunityIcons name={icon} size={compact ? 18 : 26} color={on ? tonal.text : colors.textDim} />
                <Text size="xs" weight={on ? 'semiBold' : 'normal'} style={{ color: on ? tonal.text : colors.textDim, marginLeft: compact ? 6 : 0, marginTop: compact ? 0 : 6 }}>
                  {id}
                </Text>
                {on && !compact ? (
                  <View style={[$check, { backgroundColor: colors.primary }]}>
                    <Check size={10} color={'#FFFFFF'} />
                  </View>
                ) : null}
              </Pressable>
            )
          })}
        </View>
      ) : (
        <View style={{ gap: spacing.xs }}>
          {splits.map(({ method, amount }) => {
            const icon = PAYMENT_METHODS.find((m) => m.id === method)?.icon ?? 'cash-multiple'
            const on = amount > 0
            return (
              <Pressable
                key={method}
                onPress={() => tapSplitRow(method, amount)}
                style={[themed($splitRow), on && { borderColor: colors.primary, backgroundColor: tonal.background }]}
              >
                <MaterialCommunityIcons name={icon} size={18} color={on ? tonal.text : colors.textDim} />
                <Text size="sm" weight={on ? 'semiBold' : 'normal'} style={{ flex: 1, marginLeft: spacing.xs, color: on ? tonal.text : colors.text }}>
                  {method}
                </Text>
                <View style={[themed($inputBox), on && { borderColor: colors.primary + '55' }]}>
                  <Text weight="bold" size="sm" style={{ color: colors.textDim }}>₹</Text>
                  <Input
                    ref={(el: any) => { inputRefs.current[method] = el }}
                    value={amount ? String(amount) : ''}
                    onChangeText={(t: string) => setAmount(method, t)}
                    keyboardType="number-pad"
                    placeholder="0"
                    placeholderTextColor={colors.textDim}
                    accessibilityLabel={`${method} amount`}
                    style={themed($splitInput)}
                  />
                </View>
              </Pressable>
            )
          })}
          <Text size="xs" weight="medium" style={{ color: left === 0 ? colors.success : colors.error, marginTop: 2 }}>
            {left === 0 ? `Adds up to ${rupees(total)}` : left > 0 ? `${rupees(left)} left to assign` : `${rupees(-left)} more than the total`}
          </Text>
        </View>
      )}
    </View>
  )
}

const $headerRow: ViewStyle = {
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'space-between',
  marginBottom: 8,
}

const $heading: ThemedStyle<TextStyle> = ({ colors }) => ({
  color: colors.textDim,
  letterSpacing: 0.8,
})

const $grid: ViewStyle = { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }

const $chip: ThemedStyle<ViewStyle> = ({ spacing }) => ({
  width: '48%',
  flexGrow: 1,
  alignItems: 'center',
  borderRadius: 14,
  borderWidth: 1,
  paddingVertical: spacing.md,
})

const $chipCompact: ThemedStyle<ViewStyle> = () => ({
  flexDirection: 'row',
  alignItems: 'center',
  paddingHorizontal: 12,
  height: 38,
  borderRadius: 12,
  borderWidth: 1,
})

const $check: ViewStyle = { position: 'absolute', top: 8, right: 8, width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center' }

const $splitRow: ThemedStyle<ViewStyle> = ({ colors }) => ({
  flexDirection: 'row',
  alignItems: 'center',
  borderWidth: 1,
  borderColor: colors.border,
  backgroundColor: colors.background,
  borderRadius: 12,
  paddingLeft: 12,
  paddingRight: 6,
  height: 50,
})

const $inputBox: ThemedStyle<ViewStyle> = ({ colors }) => ({
  flexDirection: 'row',
  alignItems: 'center',
  backgroundColor: colors.surface,
  borderWidth: 1,
  borderColor: colors.border,
  borderRadius: 8,
  paddingHorizontal: 10,
  height: 36,
  minWidth: 96,
})

const $splitInput: ThemedStyle<TextStyle> = ({ colors }) => ({
  flex: 1,
  fontSize: 15,
  fontWeight: '600',
  color: colors.text,
  paddingVertical: 0,
  marginLeft: 4,
})

const $toggle: ViewStyle = { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 2 }
