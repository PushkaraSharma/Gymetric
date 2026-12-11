import { Platform } from "react-native";
import Constants from "expo-constants";

// On Android, use Metro's LAN IP so emulators and devices reach the local API without a hardcoded IP.
// On iOS Simulator, use localhost so iOS App Transport Security (ATS) allows plain HTTP.
const devHost = Constants.expoConfig?.hostUri?.split(":")[0] ?? "localhost";
const defaultUrl = Platform.OS === "android" ? `http://${devHost}:8080` : "http://localhost:8080";

// EXPO_PUBLIC_API_URL points a dev build at another local API (e.g. a second server on another port).
export default {
  API_URL: process.env.EXPO_PUBLIC_API_URL || defaultUrl,
};
