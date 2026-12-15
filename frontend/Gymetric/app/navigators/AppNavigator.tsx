import { NavigationContainer, NavigationState, DefaultTheme, DarkTheme } from "@react-navigation/native"
import { createNativeStackNavigator } from "@react-navigation/native-stack"

import Config from "@/config"
import { ErrorBoundary } from "@/screens/ErrorScreen/ErrorBoundary"
import { PhoneLoginScreen } from "@/screens/Auth/PhoneLoginScreen"
import { OTPVerificationScreen } from "@/screens/Auth/OTPVerificationScreen"
import { GymOnboardingScreen } from "@/screens/Auth/GymOnboardingScreen"
import { PasswordLoginScreen } from "@/screens/Auth/PasswordLoginScreen"
import { useAppTheme } from "@/theme/context"

import type { NavigationProps } from "./navigationTypes"
import { navigationRef, useBackButtonHandler } from "./navigationUtilities"
import { useMMKVBoolean, useMMKVString } from "react-native-mmkv"
import { MainNavigator } from "./MainNavigator"
import CreateClient from "@/screens/Clients/ClientOnboarding"
import ClientDetails from "@/screens/Clients/ClientDetails"
import UpdateClientbasicInfo from "@/screens/Clients/CreateUpdateClient/UpdateClientBasicInfo"
import Memberships from "@/screens/Setting/Memberships/Memberships"
import CreateEditMembership from "@/screens/Setting/Memberships/CreateEditMembership"
import StarterPlans from "@/screens/Setting/Memberships/StarterPlans"
import GymInfoScreen from "@/screens/Setting/GymInfoScreen"
import Setting from "@/screens/Setting/Setting"
import RenewMembership from "@/screens/Clients/ClientMembership/RenewMembership"
import SearchClient from "@/screens/Clients/SearchClient"
import { OnboardingScreen } from "@/screens/OnboardingScreen"
import HelpCenter from "@/screens/Setting/HelpCenter"
import NotificationSetting from "@/screens/Setting/NotificationSetting"
import ChangePassword from "@/screens/Setting/ChangePassword"
import { useAppSelector } from "@/redux/Hooks"
import { selectLoading } from "@/redux/state/GymStates"
import { ActivityIndicator, TextStyle, View } from "react-native"
import { ThemedStyle } from "@/theme/types"
import Revenue from "@/screens/Revenue/Revenue"
import Activity from "@/screens/Home/Activity"
import { WhatsAppPremium } from "@/screens/Setting/WhatsAppPremium"
import WhatsAppMessages from "@/screens/Setting/WhatsAppMessages"
import ChatThreadScreen from "@/screens/WhatsApp/ChatThreadScreen"
import EditMembershipScreen from "@/screens/Clients/EditMembershipScreen"
import ReceiptSettingsScreen from "@/screens/Setting/ReceiptSettingsScreen"
import PushNotificationSettings from "@/screens/Setting/PushNotificationSettings"
import SeedDataScreen from "@/screens/Setting/SeedDataScreen"
import MyProfileScreen from "@/screens/Profile/MyProfileScreen"
import PlansScreen from "@/screens/Plans/PlansScreen"
import UpgradeMembershipScreen from "@/screens/Clients/UpgradeMembershipScreen"
import MembershipSuccessScreen from "@/screens/Clients/MembershipSuccessScreen"
import StaffScreen from "@/screens/Setting/Staff/StaffScreen"
import StaffFormScreen from "@/screens/Setting/Staff/StaffFormScreen"
import StaffProfileScreen from "@/screens/Setting/Staff/StaffProfileScreen"
import EntranceScreen from "@/screens/Setting/EntranceScreen"
import AttendanceScreen from "@/screens/Attendance/AttendanceScreen"
import GateLogScreen from "@/screens/Attendance/GateLogScreen"
import ReportsScreen from "@/screens/Reports/ReportsScreen"
import ReportDetailScreen from "@/screens/Reports/ReportDetailScreen"
import AccessControlScreen from "@/screens/Setting/Access/AccessControlScreen"
import RoleScreen from "@/screens/Setting/Access/RoleScreen"
import { trackScreenView } from "@/services/analyticsService"
import { registerPushToken } from "@/services/pushNotificationService"
import { SessionBootstrapOverlay } from "@/components/SessionBootstrapOverlay"
import { useNotificationNavigation } from "@/utils/useNotificationNavigation"
import React, { useEffect } from "react"

const getActiveRouteName = (state: NavigationState | undefined): string | undefined => {
  if (!state) return undefined
  const route = state.routes[state.index]
  if (route.state) return getActiveRouteName(route.state as NavigationState)
  return route.name
}

const exitRoutes = Config.exitRoutes

const Stack = createNativeStackNavigator();

const AppStack = () => {
  const [authToken] = useMMKVString('authToken');
  const [hasSeenOnboarding] = useMMKVBoolean('hasSeenOnboarding');
  const isLoading = useAppSelector(selectLoading);
  const { themed, theme: { colors } } = useAppTheme()

  useEffect(() => {
    if (authToken) {
      registerPushToken();
    }
  }, [authToken]);

  useNotificationNavigation();

  return (
    <>
      <Stack.Navigator
        screenOptions={{
          headerShown: false,
          navigationBarColor: colors.background,
          contentStyle: {
            backgroundColor: colors.background,
          },
        }}
      >
        {!hasSeenOnboarding ? (
          <Stack.Screen name="Onboarding" component={OnboardingScreen} />
        ) : authToken ? (
          <>
            <Stack.Screen name="Main" component={MainNavigator} />
            <Stack.Group>
              <Stack.Screen name="Add Client" component={CreateClient} />
              <Stack.Screen name="Client Profile" component={ClientDetails} />
              <Stack.Screen name="Update Basic Information" component={UpdateClientbasicInfo} />
              <Stack.Screen name="Renew Membership" component={RenewMembership} />
              <Stack.Screen name="Edit Membership" component={EditMembershipScreen} />
              <Stack.Screen name="Search Client" component={SearchClient} options={{ presentation: 'fullScreenModal' }} />
            </Stack.Group>
            <Stack.Group>
              <Stack.Group>
                <Stack.Screen name="Memberships" component={Memberships} />
                <Stack.Screen name="Create Edit Membership" component={CreateEditMembership} />
                <Stack.Screen name="Starter Plans" component={StarterPlans} />
              </Stack.Group>
              <Stack.Screen name="Gym Info" component={GymInfoScreen} />
              <Stack.Screen name="Settings" component={Setting} />
              <Stack.Screen name="Help Center" component={HelpCenter} />
              <Stack.Screen name="Notification Settings" component={NotificationSetting} />
              <Stack.Screen name="WhatsApp Premium" component={WhatsAppPremium} />
              <Stack.Screen name="WhatsApp Messages" component={WhatsAppMessages} />
              <Stack.Screen name="WhatsApp Chat" component={ChatThreadScreen} />
              <Stack.Screen name="Revenue" component={Revenue} />
              <Stack.Screen name="Activity" component={Activity} />
              <Stack.Screen name="GateLog" component={GateLogScreen} />
              <Stack.Screen name="Change Password" component={ChangePassword} />
              <Stack.Screen name="Receipt Settings" component={ReceiptSettingsScreen} />
              <Stack.Screen name="Push Notification Settings" component={PushNotificationSettings} />
              <Stack.Screen name="Seed Data" component={SeedDataScreen} />
              <Stack.Screen name="Entrance" component={EntranceScreen} />
              <Stack.Screen name="Attendance" component={AttendanceScreen} />
              <Stack.Screen name="Reports" component={ReportsScreen} />
              <Stack.Screen name="Report Detail" component={ReportDetailScreen} />
              <Stack.Screen name="Staff" component={StaffScreen} />
              <Stack.Screen name="Staff Member" component={StaffFormScreen} />
              <Stack.Screen name="Staff Profile" component={StaffProfileScreen} />
              <Stack.Screen name="Access Control" component={AccessControlScreen} />
              <Stack.Screen name="Role" component={RoleScreen} />
              <Stack.Screen
                name="My Profile"
                component={MyProfileScreen}
                options={{ animation: 'slide_from_left' }}
              />
              <Stack.Screen name="Plans" component={PlansScreen} />
              <Stack.Screen name="Upgrade Membership" component={UpgradeMembershipScreen} />
              <Stack.Screen name="Membership Success" component={MembershipSuccessScreen} options={{ gestureEnabled: false }} />
            </Stack.Group>
          </>
        ) : (
          <Stack.Group>
            <Stack.Screen name="PhoneLogin" component={PhoneLoginScreen} />
            <Stack.Screen name="OTPVerification" component={OTPVerificationScreen} />
            <Stack.Screen name="GymOnboarding" component={GymOnboardingScreen} />
            <Stack.Screen name="PasswordLogin" component={PasswordLoginScreen} />
          </Stack.Group>
        )}
      </Stack.Navigator>
      <SessionBootstrapOverlay />
      {isLoading && (
        <View style={themed($isLoading)}>
          <ActivityIndicator color={colors.primary} />
        </View>
      )}
    </>
  )
}

export const AppNavigator = (props: NavigationProps) => {
  const { theme, isDark } = useAppTheme()

  useBackButtonHandler((routeName) => exitRoutes.includes(routeName))

  const handleStateChange = (state: NavigationState | undefined) => {
    const routeName = getActiveRouteName(state)
    if (routeName) trackScreenView(routeName)
    props.onStateChange?.(state)
  }

  const baseTheme = isDark ? DarkTheme : DefaultTheme;
  const navTheme = {
    ...baseTheme,
    dark: isDark,
    colors: {
      ...baseTheme.colors,
      primary: theme.colors.primary,
      background: theme.colors.background,
      card: theme.colors.surface,
      text: theme.colors.text,
      border: theme.colors.border,
      notification: theme.colors.primary,
    },
  };

  return (
    <NavigationContainer ref={navigationRef} theme={navTheme} {...props} onStateChange={handleStateChange}>
      <ErrorBoundary catchErrors={Config.catchErrors}>
        <AppStack />
      </ErrorBoundary>
    </NavigationContainer>
  )
};

const $isLoading: ThemedStyle<TextStyle> = ({ colors }) => ({
  position: 'absolute',
  left: 0,
  right: 0,
  top: 0,
  bottom: 0,
  opacity: 0.5,
  backgroundColor: colors.palette.slate950,
  justifyContent: 'center',
  alignItems: 'center'
})
