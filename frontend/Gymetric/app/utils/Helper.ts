import { store } from "@/redux/Store";
import { getHours } from "date-fns";
import { Linking } from "react-native";
import { ClientOnBoardingType } from "./types";
import Toast from "react-native-toast-message";

export const sleep = (ms: number) =>
  new Promise(resolve => setTimeout(resolve, ms));


export const getInitials = (name: string) => {
  return name.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2);
};

export function openLinkInBrowser(url: string) {
  Linking.canOpenURL(url).then((canOpen) => canOpen && Linking.openURL(url))
};

export const alreadyExists = (ph: string) => {
  if (!ph) return false;
  const allClients = store.getState().GymStates.allClients;
  return allClients?.some((item) => item.phoneNumber === ph);
};

// Gyms can make the client phone optional in Settings > Client preferences.
export const requiresClientPhone = () => store.getState().GymStates.gymInfo?.requireClientPhone !== false;

// A phone is valid when it has 10 digits, or is blank and the gym doesn't require one.
export const phoneOk = (phone?: string | null, required = requiresClientPhone()) => {
  const value = (phone ?? '').trim();
  return value.length === 10 || (!required && !value);
};

export const validateNextStep = (form: ClientOnBoardingType, selectedMembership: { [key: string]: any }[]) => {
  const invalidDependent = form.dependents.find(dep => !dep.name?.trim() || !phoneOk(dep.phoneNumber));
  if (invalidDependent) {
    Toast.show({ type: 'error', text1: 'Incomplete depedent details' });
    return false;
  } else if (selectedMembership?.[0]?.planType === 'couple' && (form.primaryDetails.gender === form.dependents?.[0]?.gender)) {
    Toast.show({ type: 'error', text1: 'For Couple plan gender cannot be same' });
    return false;
  }
  return true;
};
// "+919711583364" or "9711583364" → "+91 97115 83364"; anything else is returned as is.
export const formatPhone = (phone?: string | null) => {
  const digits = (phone ?? '').replace(/\D/g, '')
  const local = digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits.length === 10 ? digits : null
  return local ? `+91 ${local.slice(0, 5)} ${local.slice(5)}` : phone ?? ''
}

// Plain-language text for Firebase phone-auth failures, shown under the phone and code fields.
export const phoneAuthMessage = (e: any, fallback = "Couldn't send the code. Try again.") => {
  switch (e?.code) {
    case 'auth/popup-closed-by-user':
    case 'auth/web-context-cancelled':
    case 'auth/captcha-check-failed':
      return "We couldn't finish the security check. Tap Continue to try again."
    case 'auth/too-many-requests':
    case 'auth/quota-exceeded':
      return 'Too many tries. Wait a few minutes and try again.'
    case 'auth/invalid-phone-number':
      return 'Check the number and try again.'
    case 'auth/network-request-failed':
      return 'No internet connection. Check it and try again.'
    case 'auth/invalid-verification-code':
      return "That code doesn't match. Check the SMS and try again."
    case 'auth/code-expired':
    case 'auth/session-expired':
      return 'This code has expired. Tap Resend code.'
    default:
      return fallback
  }
}
