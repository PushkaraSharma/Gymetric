import React from 'react'
import { View, ScrollView, Linking, ViewStyle } from 'react-native'
import { Screen } from '@/components/Screen'
import { Text } from '@/components/Text'
import { Header } from '@/components/Header'
import { Button } from '@/components/Button'
import { useAppTheme } from '@/theme/context'
import { ThemedStyle } from '@/theme/types'
import { useNavigation } from '@react-navigation/native'
import { Bell, CalendarX, CheckCircle, MessageCircle, RefreshCw } from 'lucide-react-native'
import { SUPPORT_PHONE, SUPPORT_PHONE_DISPLAY } from '@/utils/Constants'
import { Ionicons } from '@expo/vector-icons'
import { $styles } from '@/theme/styles'

const FeatureItem = ({ icon, title, description }: { icon: React.ReactNode, title: string, description: string }) => {
    const { themed, theme: { colors } } = useAppTheme()
    return (
        <View style={themed($featureItem)}>
            <View style={themed($iconContainer)}>{icon}</View>
            <View style={{ flex: 1 }}>
                <Text weight="semiBold" size="sm" style={{ lineHeight: 20 }}>{title}</Text>
                <Text size="xs" style={{ color: colors.textDim, lineHeight: 18 }}>{description}</Text>
            </View>
        </View>
    )
}

const CONNECT_MESSAGE = 'Hi GymKarta team, please help me connect WhatsApp for my gym.'

// Reached only by gyms whose plan includes WhatsApp but whose number isn't connected yet. The GymKarta team
// connects the number, so this page explains what turns on and how to reach them.
export const WhatsAppPremium = () => {
    const { themed, theme: { colors, spacing } } = useAppTheme()
    const navigation = useNavigation<any>()

    const features = [
        { icon: <Ionicons name="logo-whatsapp" size={20} color={colors.primary} />, title: 'Welcome message', description: 'Sent when a new client joins.' },
        { icon: <RefreshCw size={20} color={colors.primary} />, title: 'Renewal message', description: 'Sent when a membership is renewed.' },
        { icon: <Bell size={20} color={colors.primary} />, title: 'Reminder before the plan ends', description: 'Sent before a membership ends, so clients renew on time.' },
        { icon: <CalendarX size={20} color={colors.primary} />, title: 'Expiry message', description: 'Sent the day a membership ends.' },
        { icon: <MessageCircle size={20} color={colors.primary} />, title: 'Chat in the app', description: 'Read replies and answer clients from GymKarta.' },
    ]

    const messageUs = () =>
        Linking.openURL(`https://wa.me/${SUPPORT_PHONE.replace(/\D/g, '')}?text=${encodeURIComponent(CONNECT_MESSAGE)}`)
            .catch(() => Linking.openURL(`tel:${SUPPORT_PHONE}`))

    return (
        <Screen preset="fixed" contentContainerStyle={[$styles.flex1]} safeAreaEdges={["bottom"]}>
            <Header
                title="Connect WhatsApp"
                leftIcon="caretLeft"
                onLeftPress={() => navigation.goBack()}
                backgroundColor={colors.surface}
                safeAreaTop
            />
            <ScrollView contentContainerStyle={{ padding: spacing.md, paddingBottom: spacing.xl }}>
                <View style={themed($heroSection)}>
                    <View style={themed($heroIconWrapper)}>
                        <Ionicons name="logo-whatsapp" size={40} color="#fff" />
                    </View>
                    <Text weight="bold" size="lg" style={{ textAlign: 'center' }}>WhatsApp is on your plan</Text>
                    <Text size="sm" style={{ textAlign: 'center', color: colors.textDim, marginTop: spacing.xxs }}>
                        Our team connects your business number for you. It usually takes a day.
                    </Text>
                </View>

                <View style={themed($featuresSection)}>
                    <Text size="xxs" weight="semiBold" style={{ color: colors.textDim, letterSpacing: 0.8, marginBottom: spacing.sm }}>ONCE CONNECTED</Text>
                    {features.map((feature) => <FeatureItem key={feature.title} {...feature} />)}
                </View>

                <View style={themed($requirementsSection)}>
                    <Text size="xxs" weight="semiBold" style={{ color: colors.textDim, letterSpacing: 0.8, marginBottom: spacing.xs }}>YOU'LL NEED</Text>
                    {['A Facebook Business Manager account', 'A phone number that isn\'t on the WhatsApp app'].map((item) => (
                        <View key={item} style={{ flexDirection: 'row', alignItems: 'center', marginTop: spacing.xs }}>
                            <CheckCircle size={16} color={colors.success} style={{ marginRight: 8 }} />
                            <Text size="xs" style={{ flex: 1 }}>{item}</Text>
                        </View>
                    ))}
                </View>

                <Button title="Message us on WhatsApp" variant="primary" onPress={messageUs} style={{ marginTop: spacing.lg }} />
                <Button title={`Call ${SUPPORT_PHONE_DISPLAY}`} variant="outline" onPress={() => Linking.openURL(`tel:${SUPPORT_PHONE}`)} style={{ marginTop: spacing.xs }} />
            </ScrollView>
        </Screen>
    )
}

const $heroSection: ThemedStyle<ViewStyle> = ({ spacing, colors }) => ({
    alignItems: 'center',
    marginTop: spacing.md,
    marginBottom: spacing.lg,
})

const $heroIconWrapper: ThemedStyle<ViewStyle> = ({ colors, spacing }) => ({
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#25D366', // WhatsApp Green
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.md,
    shadowColor: '#25D366',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
})

const $featuresSection: ThemedStyle<ViewStyle> = ({ spacing, colors }) => ({
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
})

const $featureItem: ThemedStyle<ViewStyle> = ({ spacing, colors }) => ({
    flexDirection: 'row',
    marginBottom: spacing.md,
    alignItems: 'flex-start',
})

const $iconContainer: ThemedStyle<ViewStyle> = ({ spacing, colors }) => ({
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: colors.primaryBackground,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: spacing.sm,
})

const $requirementsSection: ThemedStyle<ViewStyle> = ({ spacing, colors }) => ({
    backgroundColor: colors.background,
    borderRadius: 12,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderStyle: 'dashed',
})
