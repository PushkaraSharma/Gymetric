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
  const allClients = store.getState().GymStates.allClients;
  return allClients?.some((item) => item.phoneNumber === ph);
};

export const validateNextStep = (form: ClientOnBoardingType, selectedMembership: { [key: string]: any }[]) => {
  const invalidDependent = form.dependents.find(dep => !dep.name?.trim() || !(dep.phoneNumber.length === 10));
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
