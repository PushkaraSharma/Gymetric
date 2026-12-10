import React, { useState, useRef } from "react"
import { View, ActivityIndicator, StyleSheet, Text, ScrollView, Platform, Pressable, TextInput } from "react-native"
import { Screen } from "@/components/Screen"
import { TextField } from "@/components/TextField"
import { Button } from "@/components/Button"
import { useAppTheme } from "@/theme/context"
import { useNavigation, useRoute } from "@react-navigation/native"
import { api } from "@/services/Api"
import { useAppDispatch } from "@/redux/Hooks"
import { setLoggedInUser } from "@/redux/state/GymStates"
import { saveString, save } from "@/utils/LocalStorage"
import { trackEvent, AnalyticsEvents, setAnalyticsUser } from '@/services/analyticsService'
import { setCrashlyticsUser } from '@/services/crashlyticsService'
import { Eye, EyeOff, BadgeCheck } from "lucide-react-native"
import { formatPhone } from "@/utils/Helper"

export const GymOnboardingScreen = () => {
    const { theme } = useAppTheme()
    const styles = getStyles(theme)
    const navigation = useNavigation<any>()
    const route = useRoute<any>()
    const dispatch = useAppDispatch()
    const { idToken, phoneNumber } = route.params || {}

    const [gymName, setGymName] = useState("")
    const [ownerName, setOwnerName] = useState("")
    const [gymAddress, setGymAddress] = useState("")
    const [password, setPassword] = useState("")
    const [isPasswordVisible, setIsPasswordVisible] = useState(false)
    const [isLoading, setIsLoading] = useState(false)
    const [error, setError] = useState("")
    const [fieldErrors, setFieldErrors] = useState<{ gymName?: string; ownerName?: string; password?: string }>({})

    const ownerRef = useRef<TextInput>(null)
    const addressRef = useRef<TextInput>(null)
    const passwordRef = useRef<TextInput>(null)

    const handleOnboard = async () => {
        const errors = {
            gymName: gymName.trim() ? undefined : "Enter your gym's name",
            ownerName: ownerName.trim() ? undefined : "Enter your name",
            password: password.length >= 6 ? undefined : "Use at least 6 characters",
        }
        setFieldErrors(errors)
        if (errors.gymName || errors.ownerName || errors.password) return

        setIsLoading(true)
        setError("")

        try {
            const payload = {
                firebaseIdToken: idToken,
                gymName: gymName.trim(),
                ownerName: ownerName.trim(),
                gymAddress: gymAddress.trim(),
                password
            }

            const response = await api.onboard(payload)

            if (response.kind === 'ok') {
                const token = response.data.token;
                saveString("authToken", token);
                save("userData", response.data);
                api.setAuthToken(token);
                dispatch(setLoggedInUser(response.data));
                trackEvent(AnalyticsEvents.SIGN_IN)
                setAnalyticsUser({ id: response.data?.userId ?? phoneNumber, username: response.data?.username ?? ownerName })
                setCrashlyticsUser(response.data?.userId ?? null)
            } else {
                setError(response.status ? "Couldn't create your gym. Try again." : "Couldn't reach GymKarta. Check your internet and try again.")
            }

        } catch (e: any) {
            console.error(e);
            setError("Something went wrong. Try again.")
        } finally {
            setIsLoading(false)
        }
    }

    return (
        <Screen
            preset="fixed"
            safeAreaEdges={["top", "bottom"]}
            {...(Platform.OS === "android" ? { KeyboardAvoidingViewProps: { behavior: undefined } } : {})}
        >
            <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
                <Text style={styles.title}>Set up your gym</Text>
                <Text style={styles.subtitle}>A few details and you're in. You can change them later.</Text>
                {phoneNumber ? (
                    <View style={styles.verified}>
                        <BadgeCheck size={18} color={theme.colors.success} />
                        <Text style={styles.verifiedText}>{formatPhone(phoneNumber)} verified</Text>
                    </View>
                ) : null}

                <TextField
                    value={gymName}
                    onChangeText={(t) => { setGymName(t); setFieldErrors(e => ({ ...e, gymName: undefined })) }}
                    label="Gym name"
                    placeholder="Iron Temple Fitness"
                    status={fieldErrors.gymName ? "error" : undefined}
                    helper={fieldErrors.gymName}
                    autoCapitalize="words"
                    containerStyle={{ marginBottom: theme.spacing.md }}
                    returnKeyType="next"
                    onSubmitEditing={() => ownerRef.current?.focus()}
                />

                <TextField
                    ref={ownerRef}
                    value={ownerName}
                    onChangeText={(t) => { setOwnerName(t); setFieldErrors(e => ({ ...e, ownerName: undefined })) }}
                    label="Your name"
                    placeholder="Vikram Rao"
                    status={fieldErrors.ownerName ? "error" : undefined}
                    helper={fieldErrors.ownerName}
                    autoCapitalize="words"
                    containerStyle={{ marginBottom: theme.spacing.md }}
                    returnKeyType="next"
                    onSubmitEditing={() => addressRef.current?.focus()}
                />

                <TextField
                    ref={addressRef}
                    value={gymAddress}
                    onChangeText={setGymAddress}
                    label="Area or address (optional)"
                    placeholder="Kalyani Nagar, Pune"
                    helper="Shown on your receipts"
                    containerStyle={{ marginBottom: theme.spacing.md }}
                    returnKeyType="next"
                    onSubmitEditing={() => passwordRef.current?.focus()}
                />

                <TextField
                    ref={passwordRef}
                    value={password}
                    onChangeText={(t) => { setPassword(t); setFieldErrors(e => ({ ...e, password: undefined })) }}
                    label="Create a password"
                    placeholder="At least 6 characters"
                    status={fieldErrors.password ? "error" : undefined}
                    helper={fieldErrors.password ?? "For logging in with your phone number and password"}
                    secureTextEntry={!isPasswordVisible}
                    containerStyle={{ marginBottom: theme.spacing.lg }}
                    returnKeyType="done"
                    onSubmitEditing={handleOnboard}
                    RightAccessory={() => (
                        <Pressable style={{ paddingRight: 12 }} onPress={() => setIsPasswordVisible(!isPasswordVisible)} accessibilityLabel={isPasswordVisible ? "Hide password" : "Show password"}>
                            {isPasswordVisible
                                ? <EyeOff size={20} color={theme.colors.textDim} />
                                : <Eye size={20} color={theme.colors.textDim} />}
                        </Pressable>
                    )}
                />

                {error ? <Text style={styles.errorText}>{error}</Text> : null}

                <Button
                    title={isLoading ? "Creating your gym…" : "Create my gym"}
                    variant="primary"
                    onPress={handleOnboard}
                    disabled={isLoading}
                    style={{ marginTop: theme.spacing.md }}
                    icon={isLoading ? <ActivityIndicator size="small" color="white" /> : undefined}
                />
            </ScrollView>
        </Screen>
    )
}

const getStyles = (theme: any) => StyleSheet.create({
    scrollContent: {
        flexGrow: 1,
        paddingHorizontal: theme.spacing.lg,
        paddingVertical: theme.spacing.xl,
        paddingBottom: 40,
    },
    title: {
        fontSize: theme.typography.xxl,
        fontWeight: theme.typography.bold,
        color: theme.colors.text,
        marginBottom: theme.spacing.xs,
    },
    subtitle: {
        fontSize: theme.typography.m,
        color: theme.colors.textDim,
        marginBottom: theme.spacing.xl,
    },
    verified: {
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        alignSelf: "flex-start",
        backgroundColor: theme.colors.successBackground,
        borderRadius: 999,
        paddingHorizontal: 12,
        paddingVertical: 6,
        marginTop: -theme.spacing.md,
        marginBottom: theme.spacing.lg,
    },
    verifiedText: {
        color: theme.colors.success,
        fontWeight: theme.typography.semiBold,
    },
    errorText: {
        color: theme.colors.error,
        marginBottom: theme.spacing.md,
    },
});
