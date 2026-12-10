import React, { useState } from "react"
import { View, Pressable, ActivityIndicator, TouchableOpacity, StyleSheet, Text, ScrollView, Platform } from "react-native"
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
import { Eye, EyeOff, ChevronLeft } from "lucide-react-native"
import { formatPhone, phoneAuthMessage } from "@/utils/Helper"
import { getAuth, signInWithPhoneNumber } from '@react-native-firebase/auth';
import { VersionFooter } from "@/components/VersionFooter"

export const PasswordLoginScreen = () => {
    const { theme } = useAppTheme()
    const styles = getStyles(theme)
    const navigation = useNavigation<any>()
    const route = useRoute<any>()
    const dispatch = useAppDispatch()

    const initialPhone = route.params?.phoneNumber || ""
    const username = route.params?.username || ""

    const phoneNumber = initialPhone
    const [password, setPassword] = useState("")
    const [isPasswordVisible, setIsPasswordVisible] = useState(false)
    const [isLoading, setIsLoading] = useState(false)
    const [isOtpLoading, setIsOtpLoading] = useState(false)
    const [error, setError] = useState("")

    const handleLoginWithOtp = async () => {
        if (!phoneNumber) return;
        setIsOtpLoading(true);
        setError("")
        try {
            const formattedNumber = phoneNumber.startsWith('+') ? phoneNumber : `+91${phoneNumber}`;
            const confirmation = await signInWithPhoneNumber(getAuth(), formattedNumber);
            navigation.navigate("OTPVerification", { confirmation, phoneNumber: formattedNumber });
        } catch (e: any) {
            console.warn(e);
            setError(phoneAuthMessage(e))
        } finally {
            setIsOtpLoading(false);
        }
    }

    const handleLogin = async () => {
        if (!password) {
            setError("Enter your password")
            return
        }

        setIsLoading(true)
        setError("")

        try {
            const formattedNumber = phoneNumber.startsWith('+') ? phoneNumber : `+91${phoneNumber}`;

            const response = await api.passwordLogin(formattedNumber, password)
            if (response.kind === 'ok') {
                saveString("authToken", response.data.token);
                api.setAuthToken(response.data.token);
                save("userData", response.data);
                dispatch(setLoggedInUser(response.data));
                trackEvent(AnalyticsEvents.SIGN_IN)
                setAnalyticsUser({ id: response.data?.userId ?? formattedNumber, username: response.data?.username ?? '' })
                setCrashlyticsUser(response.data?.userId ?? null)
            } else {
                setError(response.status === 401
                    ? "That password isn't right. Try again, or log in with OTP."
                    : response.status ? "Couldn't log you in. Try again." : "Couldn't reach GymKarta. Check your internet and try again.")
            }

        } catch (e: any) {
            console.error(e);
            setError("Couldn't log in. Check your connection and try again.")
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
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                    <ChevronLeft color={theme.colors.text} size={32} />
                </TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
                <Text style={styles.title}>Welcome back{username ? `, ${String(username).split(' ')[0]}` : ''}</Text>
                <Text style={styles.subtitle}>Enter the password for {formatPhone(phoneNumber)}.</Text>

                <TextField
                    value={password}
                    onChangeText={(text) => { setPassword(text); if (error) setError("") }}
                    label="Password"
                    placeholder="Enter your password"
                    placeholderTextColor={theme.colors.palette.slate400}
                    secureTextEntry={!isPasswordVisible}
                    autoFocus
                    autoCapitalize="none"
                    autoCorrect={false}
                    textContentType="password"
                    containerStyle={{ marginBottom: theme.spacing.lg }}
                    RightAccessory={() => (
                        <Pressable
                            style={{ paddingHorizontal: 12, alignSelf: "stretch", justifyContent: "center" }}
                            onPress={() => setIsPasswordVisible(!isPasswordVisible)}
                            accessibilityRole="button"
                            accessibilityLabel={isPasswordVisible ? "Hide password" : "Show password"}
                        >
                            {isPasswordVisible
                                ? <EyeOff size={20} color={theme.colors.textDim} />
                                : <Eye size={20} color={theme.colors.textDim} />}
                        </Pressable>
                    )}
                    onSubmitEditing={handleLogin}
                    returnKeyType="done"
                />

                {error ? <Text style={styles.errorText}>{error}</Text> : null}

                <Button
                    title={isLoading ? "Logging in…" : "Log in"}
                    variant="primary"
                    onPress={handleLogin}
                    disabled={isLoading || isOtpLoading}
                    style={{ marginBottom: theme.spacing.md }}
                    icon={isLoading ? <ActivityIndicator size="small" color="white" /> : undefined}
                />

                {isOtpLoading ? <ActivityIndicator size="small" color={theme.colors.primary} style={{ marginTop: 5 }} /> : <Button
                    title="Forgot password? Log in with OTP"
                    variant="ghost"
                    onPress={handleLoginWithOtp}
                    textStyle={{ color: theme.colors.primary, fontSize: 14 }}
                />}
            </ScrollView>
            <VersionFooter />
        </Screen>
    )
}

const getStyles = (theme: any) => StyleSheet.create({
    header: {
        paddingHorizontal: theme.spacing.lg,
        paddingTop: theme.spacing.md,
    },
    backButton: {
        padding: theme.spacing.xs,
        marginLeft: -theme.spacing.xs,
    },
    scrollContent: {
        flexGrow: 1,
        paddingHorizontal: theme.spacing.lg,
        paddingVertical: theme.spacing.md,
        paddingBottom: 80,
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
    errorText: {
        color: theme.colors.error,
        marginBottom: theme.spacing.md,
    },
});
