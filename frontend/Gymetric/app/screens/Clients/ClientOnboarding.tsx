import { rupees } from '@/utils/money'
import { Platform, ScrollView, StyleSheet, View, ViewStyle } from 'react-native'
import React, { useEffect, useState } from 'react'
import { Screen } from '@/components/Screen'
import { $styles } from '@/theme/styles'
import { Ionicons } from '@expo/vector-icons'
import { goBack, navigate } from '@/navigators/navigationUtilities'
import { Button } from '@/components/Button'
import { api } from '@/services/Api'
import DateTimePickerModal from "react-native-modal-datetime-picker"
import { useAppDispatch, useAppSelector } from '@/redux/Hooks'
import { selectGymInfo, selectLoading, setLoading } from '@/redux/state/GymStates'
import Toast from 'react-native-toast-message'
import { CustomModal } from '@/components/CustomModal'
import { ClientDateType, ClientOnBoardingType, STEPS } from '@/utils/types'
import PersonalInfo from './CreateUpdateClient/PersonalInfo'
import { ClientWizardStepper } from '@/components/clients/ClientWizardStepper'
import SelectMembership from './ClientMembership/SelectMembership'
import MembershipPayment from './ClientMembership/MembershipPayment'
import Animated, { useSharedValue, useAnimatedStyle, withTiming } from 'react-native-reanimated'
import { DEVICE_WIDTH } from '@/utils/Constants'
import { alreadyExists, phoneOk } from '@/utils/Helper'
import { differenceInYears, format } from 'date-fns'
import { useAppTheme } from '@/theme/context'
import { incrementActionAndReview } from '@/services/storeReviewService'
import { trackEvent, AnalyticsEvents } from '@/services/analyticsService'
import { spacing } from '@/theme/spacing'
import { useNavigation } from '@react-navigation/native'
import { splitsError, splitsMethod, splitsPayload } from '@/components/payments/PaymentMethodSplit'

const CreateClient = () => {
    const dispatch = useAppDispatch()
    const loader = useAppSelector(selectLoading)
    const gymInfo = useAppSelector(selectGymInfo)
    const requirePhone = gymInfo?.requireClientPhone !== false
    const { theme: { colors } } = useAppTheme()

    const Steps = ["Personal Info", "Membership", "Payment"] as STEPS[]
    const [currentStep, setCurrentStep] = useState<STEPS>("Personal Info")
    const [form, setForm] = useState<ClientOnBoardingType>({
        primaryDetails: { name: '', phoneNumber: '', age: null, birthday: null, gender: 'Male', anniversaryDate: null, onboardingPurpose: 'General Fitness' },
        dependents: [], amount: 0, amountReceived: 0, method: 'UPI', startDate: new Date()
    })
    const [memberships, setMemberships] = useState<{ [key: string]: any }[]>([])
    const [selectedMembership, setSelectedMembership] = useState<{ [key: string]: any }[]>([])
    const [datePicker, setDatePicker] = useState<ClientDateType>({ visible: false, type: 'startDate' })
    const [validNumber, setValidNumber] = useState<boolean>(true)
    const [duplicateNo, setDuplicateNo] = useState<string>('')
    const [isNoMembershipModalVisible, setIsNoMembershipModalVisible] = useState(false)
    const [noActivePlans, setNoActivePlans] = useState(false)
    const navigation = useNavigation<any>()

    const translateX = useSharedValue(0)
    const animatedStyle = useAnimatedStyle(() => ({ transform: [{ translateX: translateX.value }] }))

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

    const validateSteps = () => {
        if (currentStep === 'Personal Info') {
            return memberships.length > 0 && !!form.primaryDetails?.name && phoneOk(form.primaryDetails?.phoneNumber, requirePhone) && validNumber
        }
        if (currentStep === 'Membership') {
            return !!selectedMembership?.[0] && !duplicateNo && !(form.dependents.length + 1 < selectedMembership?.[0]?.membersAllowed)
        }
        const received = form.amountReceived ?? 0
        return received >= 0 && received <= (form.amount || 0) && !splitsError(form.splits ?? [], received)
    }

    const handleForm = (field: string, value: any, scope: 'root' | 'primaryDetails' = 'root') => {
        setForm(prev => {
            if (scope === 'primaryDetails') {
                const updatedDetails = { ...prev.primaryDetails, [field]: value }
                if (field === 'birthday' && value) {
                    updatedDetails.age = differenceInYears(new Date(), value)
                }
                return { ...prev, primaryDetails: updatedDetails }
            }
            return { ...prev, [field]: value }
        })
        if (field === 'phoneNumber' && value.length === 10 && alreadyExists(value)) {
            setValidNumber(false)
        } else {
            setValidNumber(true)
        }
    }

    const moveStep = (direction: "next" | "prev") => {
        if (currentStep === 'Membership' && direction === 'next') {
            const invalidDependent = form.dependents.find(dep => !dep.name?.trim() || !phoneOk(dep.phoneNumber, requirePhone))
            if (invalidDependent) {
                Toast.show({ type: 'error', text1: 'Incomplete dependent details' })
                return
            }
            if (selectedMembership?.[0]?.planType === 'couple' && form.primaryDetails.gender === form.dependents?.[0]?.gender) {
                Toast.show({ type: 'error', text1: 'For Couple plan gender cannot be same' })
                return
            }
        }
        animateStep(direction)
        setCurrentStep((prevStep) => {
            const currentIndex = Steps.indexOf(prevStep)
            if (direction === "next") return Steps[Math.min(currentIndex + 1, Steps.length - 1)]
            return Steps[Math.max(currentIndex - 1, 0)]
        })
    }

    const handleStepperBack = () => {
        if (currentStep === 'Personal Info') goBack()
        else moveStep('prev')
    }

    const getMemberships = async () => {
        const response = await api.allMemberships()
        if (response.kind === 'ok') {
            const activePlans = response.data.filter((item: any) => item.active).map((item: any) => ({ ...item, label: `${item.planName} - ${rupees(item.price)}` }))
            // No plans yet, or every plan switched off: either way there is nothing to sell.
            if (activePlans.length === 0) {
                setNoActivePlans(response.data.length > 0)
                setIsNoMembershipModalVisible(true)
                return
            }
            const firstMem = activePlans?.[0]
            setSelectedMembership([firstMem])
            handleForm('amount', firstMem?.price)
            handleForm('amountReceived', firstMem?.price)
            setMemberships(activePlans)
        }
    }

    const handleCreate = async () => {
        dispatch(setLoading({ loading: true }))
        const splits = splitsPayload(form.splits ?? [])
        const body = {
            ...form,
            method: splitsMethod(form.splits?.length ? form.splits : [{ method: form.method, amount: 0 }]),
            splits,
            startDate: format(form.startDate, 'yyyy-MM-dd'),
            paymentDate: form.paymentDate ? form.paymentDate.toISOString() : undefined,
            planId: selectedMembership?.[0]?._id,
            primaryDetails: {
                ...form.primaryDetails,
                profilePicture: undefined,
                birthday: form.primaryDetails.birthday ? format(form.primaryDetails.birthday, 'yyyy-MM-dd') : null,
                anniversaryDate: form.primaryDetails.anniversaryDate ? format(form.primaryDetails.anniversaryDate, 'yyyy-MM-dd') : null,
            }
        }
        const response = await api.createClient(body)

        if (response.kind == 'ok') {
            const photo = form.primaryDetails.profilePicture
            // Uploading can take seconds on gym Wi-Fi; the client already exists, so don't hold the owner here.
            if (photo) api.uploadClientProfilePicture(response.data._id, photo)
            dispatch(setLoading({ loading: false }))
            trackEvent(AnalyticsEvents.CLIENT_ADDED)
            incrementActionAndReview()
            // The success screen shows what was sold and the receipt; it replaces this wizard.
            navigation.replace('Membership Success', {
                kind: 'new',
                clientId: response.data._id,
                clientName: response.data.name ?? form.primaryDetails.name,
                paymentId: response.paymentId,
                planName: selectedMembership?.[0]?.planName ?? '',
                startDate: format(form.startDate, 'yyyy-MM-dd'),
                total: form.amount || 0,
                discount: form.discount || 0,
                paid: form.amountReceived || 0,
                method: body.method,
                splits,
            })
        } else {
            dispatch(setLoading({ loading: false }))
        }
    }

    useEffect(() => { getMemberships() }, [])

    return (
        <Screen
            preset="fixed"
            contentContainerStyle={[$styles.flex1]}
            safeAreaEdges={['bottom']}
            {...(Platform.OS === "android" ? { KeyboardAvoidingViewProps: { behavior: undefined } } : {})}
        >
            <DateTimePickerModal
                isVisible={datePicker.visible}
                mode="date"
                minimumDate={datePicker.type === 'startDate' ? new Date(new Date().setFullYear(new Date().getFullYear() - 1)) : new Date('1900-01-01')}
                date={datePicker.type === 'birthday' ? (form.primaryDetails.birthday ?? new Date()) : datePicker.type === 'anniversaryDate' ? (form.primaryDetails.anniversaryDate ?? new Date()) : (form.startDate ?? new Date())}
                onConfirm={(date) => {
                    handleForm(datePicker.type, date, (datePicker.type === 'birthday' || datePicker.type === 'anniversaryDate') ? 'primaryDetails' : 'root')
                    setDatePicker({ visible: false, type: 'startDate' })
                }}
                onCancel={() => setDatePicker({ visible: false, type: 'startDate' })}
            />

            <ClientWizardStepper steps={Steps} currentStep={currentStep} onBack={handleStepperBack} title="Add Client" />

            <Animated.View style={[{ flex: 1 }, animatedStyle]}>
                <ScrollView
                    style={{ flex: 1 }}
                    contentContainerStyle={{ paddingHorizontal: spacing.md, paddingTop: spacing.sm, paddingBottom: spacing.xl }}
                    keyboardShouldPersistTaps="handled"
                    keyboardDismissMode="on-drag"
                    showsVerticalScrollIndicator={false}
                >
                    {currentStep === 'Personal Info' ? (
                        <PersonalInfo
                            handleForm={(field, value) => handleForm(field, value, 'primaryDetails')}
                            form={form.primaryDetails}
                            setDatePicker={setDatePicker}
                            validNumber={validNumber}
                        />
                    ) : currentStep === 'Membership' ? (
                        <SelectMembership
                            setForm={setForm}
                            memberships={memberships}
                            setSelectedMembership={setSelectedMembership}
                            selectedMembership={selectedMembership}
                            handleForm={handleForm}
                            handleDatePicker={() => setDatePicker({ visible: true, type: 'startDate' })}
                            form={form}
                            duplicateNo={duplicateNo}
                            setDuplicateNo={setDuplicateNo}
                        />
                    ) : (
                        <MembershipPayment handleForm={handleForm} form={form} selectedMembership={selectedMembership?.[0]} />
                    )}
                </ScrollView>
            </Animated.View>

            <View style={{ borderTopWidth: StyleSheet.hairlineWidth, padding: spacing.md, borderColor: colors.border, backgroundColor: colors.background }}>
                <Button
                    disabled={!validateSteps()}
                    title={currentStep === 'Payment' ? (loader ? 'Finishing...' : 'Complete Onboarding') : 'Continue'}
                    variant="primary"
                    RightAccessory={currentStep === 'Payment' ? undefined : () => <Ionicons name="arrow-forward" size={20} color={colors.white} style={{ marginLeft: 5 }} />}
                    onPress={async () => { currentStep === 'Payment' ? await handleCreate() : moveStep('next') }}
                />
            </View>

            <CustomModal
                visible={isNoMembershipModalVisible}
                title={noActivePlans ? "All your plans are off" : "Add your plans first"}
                message={noActivePlans ? "Turn on a plan in Memberships to add clients on it." : "Every client joins on a plan. Set your prices once and you'll come straight back here."}
                confirmText={noActivePlans ? "Open plans" : "Add plans"}
                cancelText="Not now"
                onCancel={() => { setIsNoMembershipModalVisible(false); goBack() }}
                onConfirm={() => { setIsNoMembershipModalVisible(false); navigation.replace(noActivePlans ? "Memberships" : "Starter Plans", noActivePlans ? undefined : { next: "Add Client" }) }}
            />
        </Screen>
    )
}

export default CreateClient
