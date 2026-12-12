import { rupees } from '@/utils/money'
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native'
import React, { useEffect, useState } from 'react'
import { Screen } from '@/components/Screen';
import { $styles } from '@/theme/styles';
import DateTimePickerModal from "react-native-modal-datetime-picker";
import { ClientWizardStepper } from '@/components/clients/ClientWizardStepper';
import { ClientOnBoardingType, MembershipRenewType, STEPS } from '@/utils/types';
import SelectMembership from './SelectMembership';
import { api } from '@/services/Api';
import MembershipPayment from './MembershipPayment';
import { Button } from '@/components/Button';
import { colors } from '@/theme/colors';
import { selectGymInfo, selectLoading, setLoading } from '@/redux/state/GymStates';
import { useAppDispatch, useAppSelector } from '@/redux/Hooks';
import { Ionicons } from '@expo/vector-icons';
import Toast from 'react-native-toast-message';
import { goBack } from '@/navigators/navigationUtilities';
import { incrementActionAndReview } from '@/services/storeReviewService';
import { trackEvent, AnalyticsEvents } from '@/services/analyticsService';
import { format } from 'date-fns';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { DEVICE_WIDTH } from '@/utils/Constants';
import { validateNextStep } from '@/utils/Helper';
import { useNavigation } from '@react-navigation/native';
import { getRenewalStartDate, getRenewalStartDateNote } from '@/utils/renewalStartDate';
import { ConfirmationModal } from '@/components/common/ConfirmationModal';
import { splitsError, splitsMethod, splitsPayload } from '@/components/payments/PaymentMethodSplit';

const RenewMembership = ({ route }: any) => {
    const client = route?.params?.client;
    const { startDate: newStartDate, daysSinceEnd, showLapseConfirm } = getRenewalStartDate(client);
    const startDateNote = ['trial', 'trial_expired'].includes(client?.membershipStatus || '')
        ? undefined
        : getRenewalStartDateNote(client?.activeMembership?.endDate);

    const dispatch = useAppDispatch();
    const loader = useAppSelector(selectLoading);
    const gymInfo = useAppSelector(selectGymInfo);

    const [datePicker, setDatePicker] = useState<boolean>(false);
    const [form, setForm] = useState<ClientOnBoardingType>({ primaryDetails: { id: client?._id, name: client?.name, phoneNumber: client?.phoneNumber, gender: client?.gender }, amount: 0, amountReceived: 0, method: 'UPI', startDate: newStartDate, dependents: [] });
    const Steps = ["Membership", "Payment"] as STEPS[];
    const [currentStep, setCurrentStep] = useState<STEPS>("Membership");
    const [noActivePlans, setNoActivePlans] = useState(false);
    const [memberships, setMemberships] = useState<{ [key: string]: any }[]>([]);
    const [selectedMembership, setSelectedMembership] = useState<{ [key: string]: any }[]>([]);
    const [duplicateNo, setDuplicateNo] = useState<string>('');
    const navigation = useNavigation<any>();
    const [showLapseModal, setShowLapseModal] = useState(false);
    const [lapseAcknowledged, setLapseAcknowledged] = useState(false);
    const translateX = useSharedValue(0);

    const animatedStyle = useAnimatedStyle(() => ({
        transform: [{ translateX: translateX.value }],
    }));

    const handleForm = (field: string, value: any, scope: 'root' | 'primaryDetails' = 'root') => {
        setForm(prev => {
            if (scope === 'primaryDetails') {
                return { ...prev, primaryDetails: { ...prev.primaryDetails, [field]: value } };
            }
            return { ...prev, [field]: value };
        });
    };

    const animateStep = (direction: 'next' | 'prev') => {
        translateX.value = withTiming(
            direction === 'next' ? -DEVICE_WIDTH : DEVICE_WIDTH,
            { duration: 150 },
            () => {
                translateX.value = direction === 'next' ? DEVICE_WIDTH : -DEVICE_WIDTH
                translateX.value = withTiming(0, { duration: 150 })
            }
        )
    }

    const handleStepperBack = () => {
        if (currentStep === 'Membership') goBack()
        else moveStep('prev')
    };

    const moveStep = (direction: "next" | "prev") => {
        if (currentStep === 'Membership' && direction === 'next') {
            const isValid = validateNextStep(form, selectedMembership);
            if (!isValid) return;
        }
        animateStep(direction);
        setCurrentStep((prevStep) => {
            const currentIndex = Steps.indexOf(prevStep)
            if (direction === "next") {
                return Steps[Math.min(currentIndex + 1, Steps.length - 1)]
            }
            return Steps[Math.max(currentIndex - 1, 0)]
        })
    };

    const handleNextStep = () => {
        if (currentStep === 'Membership' && showLapseConfirm && !lapseAcknowledged) {
            if (!validateNextStep(form, selectedMembership)) return;
            setShowLapseModal(true);
            return;
        }
        moveStep('next');
    };

    const lapseMessage = () => {
        const daysLabel = daysSinceEnd === 1 ? '1 day' : `${daysSinceEnd} days`;
        const expiredOn = client?.activeMembership?.endDate
            ? ` on ${format(new Date(client.activeMembership.endDate), 'dd MMM yyyy')}`
            : '';
        const startsOn = form.startDate ? format(form.startDate, 'dd MMM yyyy') : 'today';
        return `This member's membership expired ${daysLabel} ago${expiredOn}. The new plan will start from ${startsOn}`;
    };

    const validateSteps = () => {
        if (currentStep === 'Membership') {
            return !duplicateNo && !(form.dependents.length + 1 < selectedMembership?.[0]?.membersAllowed);
        }
        const received = form.amountReceived ?? 0;
        return received >= 0 && received <= (form.amount || 0) && !splitsError(form.splits ?? [], received);
    };

    const getMemberships = async () => {
        const response = await api.allMemberships();
        if (response.kind === 'ok') {
            const memberships = response.data.filter((item: any) => item.active).map((item: any) => ({ ...item, label: `${item.planName} - ${rupees(item.price)}` }));
            if (memberships.length === 0) return setNoActivePlans(true);
            const defaultMem = memberships.find((item: any) => item._id === client?.activeMembership?.planId) ?? memberships?.[0];
            setSelectedMembership([defaultMem]);
            handleForm('amount', defaultMem?.price);
            handleForm('amountReceived', defaultMem?.price);
            setMemberships(memberships);
        }
    };

    const handleRenew = async () => {
        dispatch(setLoading({ loading: true }));
        const splits = splitsPayload(form.splits ?? []);
        const method = splitsMethod(form.splits?.length ? form.splits : [{ method: form.method, amount: 0 }]);
        const body = { ...form, method, splits, id: form.primaryDetails?.id, startDate: format(form.startDate, 'yyyy-MM-dd'), paymentDate: form.paymentDate ? form.paymentDate.toISOString() : undefined, planId: selectedMembership?.[0]?._id };
        const response = await api.renewMembership(body);
        dispatch(setLoading({ loading: false }));
        if (response.kind == 'ok') {
            trackEvent(AnalyticsEvents.MEMBERSHIP_RENEWED);
            incrementActionAndReview();
            // The success screen shows what was sold and the receipt; it replaces this wizard.
            navigation.replace('Membership Success', {
                kind: 'renew',
                clientId: form.primaryDetails?.id,
                clientName: form.primaryDetails?.name ?? client?.name ?? '',
                planName: selectedMembership?.[0]?.planName ?? '',
                startDate: format(form.startDate, 'yyyy-MM-dd'),
                total: form.amount || 0,
                discount: form.discount || 0,
                paid: form.amountReceived || 0,
                method,
                splits,
                paymentId: response.paymentId,
            });
        }
    };

    useEffect(() => {
        getMemberships();
    }, []);

    return (
        <Screen
            preset="fixed"
            contentContainerStyle={[$styles.flex1]}
            safeAreaEdges={["bottom"]}
            {...(Platform.OS === "android" ? { KeyboardAvoidingViewProps: { behavior: undefined } } : {})}
        >
            <DateTimePickerModal
                isVisible={datePicker}
                mode="date"
                minimumDate={new Date(new Date().setFullYear(new Date().getFullYear() - 1))}
                date={form.startDate ?? new Date()}
                onConfirm={async (date) => {
                    handleForm('startDate', date);
                    setDatePicker(false);
                }}
                onCancel={() => setDatePicker(false)}
            />
            <ConfirmationModal
                visible={noActivePlans}
                variant="warning"
                title="No plans to renew on"
                message="All your plans are switched off. Turn one on in Memberships, then renew."
                cancelText="Not now"
                confirmText="Open plans"
                onClose={() => { setNoActivePlans(false); goBack(); }}
                onConfirm={() => { setNoActivePlans(false); navigation.replace('Memberships'); }}
            />
            <ConfirmationModal
                visible={showLapseModal}
                variant="warning"
                title="Membership renew"
                message={lapseMessage()}
                cancelText="Cancel"
                confirmText="Confirm"
                onClose={() => setShowLapseModal(false)}
                onConfirm={() => {
                    setShowLapseModal(false);
                    setLapseAcknowledged(true);
                    moveStep('next');
                }}
            />
            <View style={{ flex: 1 }}>
                <ClientWizardStepper steps={Steps} currentStep={currentStep} onBack={handleStepperBack} title="Renew Membership" />
                <Animated.View style={[{ flex: 1 }, animatedStyle]}>
                    <ScrollView style={{ paddingHorizontal: 15, flex: 1 }}>
                        {
                            currentStep === 'Membership' ?
                                <SelectMembership setForm={setForm} memberships={memberships} setSelectedMembership={setSelectedMembership} selectedMembership={selectedMembership} handleForm={handleForm} handleDatePicker={() => { setDatePicker(true) }} form={form}
                                    duplicateNo={duplicateNo} setDuplicateNo={setDuplicateNo} startDateNote={startDateNote} />
                                :
                                <MembershipPayment handleForm={handleForm} form={form} selectedMembership={selectedMembership?.[0]} />
                        }
                    </ScrollView>
                </Animated.View>

                <View style={{ borderTopWidth: StyleSheet.hairlineWidth, padding: 15, borderColor: colors.border }}>
                    <Button disabled={!validateSteps()} title={currentStep === 'Payment' ? (loader ? 'Renewing...' : 'Renew Membership') : 'Next Step'} variant="primary" RightAccessory={currentStep === 'Payment' ? undefined : () => <Ionicons name='arrow-forward' size={20} color={colors.background} style={{ marginLeft: 5 }} />} onPress={async () => { currentStep == 'Payment' ? await handleRenew() : handleNextStep() }} />
                </View>
            </View>
        </Screen>
    )
}

export default RenewMembership

const styles = StyleSheet.create({})
