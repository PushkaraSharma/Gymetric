import { rupees } from '@/utils/money'
import { Platform, Pressable, ScrollView, View, Linking, ViewStyle, Alert, StyleSheet } from 'react-native'
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Screen } from '@/components/Screen'
import { $styles } from '@/theme/styles'
import { useAppTheme } from '@/theme/context'
import { goBack, navigate } from '@/navigators/navigationUtilities'
import { Ionicons } from '@expo/vector-icons'
import { api } from '@/services/Api'
import { Text } from '@/components/Text'
import { differenceInCalendarDays, formatDate, startOfDay, parseISO } from 'date-fns'
import { useFocusEffect } from '@react-navigation/native'
import NoDataFound from '@/components/NoDataFound'
import Toast from 'react-native-toast-message'
import ProfileInitialLogo from '@/components/ProfileInitialLogo'
import { Skeleton } from '@/components/Skeleton'
import { CustomModal } from '@/components/CustomModal'
import CollectPaymentModal from './CollectPaymentModal'
import { ThemedStyle } from '@/theme/types'
import { spacing } from '@/theme/spacing'
import {
    Calendar, Pause, Play, Pencil, RefreshCw, Receipt, Activity, TrendingUp, ChevronRight, Wallet, MoreHorizontal, EllipsisVertical, Trash2, RotateCw,
    type LucideIcon,
} from 'lucide-react-native'
import { Header } from '@/components/Header'
import { ImagePreviewModal } from '@/components/common/ImagePreviewModal'
import { whatsappStatusLabel, whatsappTemplateLabel } from '@/utils/whatsappLabels'
import { LinearGradient } from 'expo-linear-gradient'
import { useFeatures, usePermissions } from '@/utils/permissions'
import EditPaymentModal from './EditPaymentModal'
import { PaymentDetailSheet } from '@/components/payments/PaymentDetailSheet'
import { tonalColors } from '@/components/Button'
import { FingerprintCard } from '@/components/biometric/FingerprintCard'
import { VisitCalendar } from '@/components/biometric/VisitCalendar'
import { formatPhone } from '@/utils/Helper'
import { membershipStatusTheme } from '@/utils/membershipStatusTheme'
import { BottomSheetModal, BottomSheetView } from '@gorhom/bottom-sheet'
import { BlurBackdrop } from '@/components/common/BlurBackdrop'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

type SheetItem = { key: string; label: string; Icon: LucideIcon; danger?: boolean; onPress: () => void }

const whatsappActivityTitle = (item: any) => {
    if (item.direction === 'in' || item.template === 'inbound') return 'WhatsApp reply from client'
    if (!item.template || item.template === 'chat') return 'WhatsApp message'
    return `WhatsApp: ${whatsappTemplateLabel(item.template)}`
}

const ACTIVITY_GROUPS = ['Membership', 'Payment', 'Freeze', 'Edits', 'WhatsApp'] as const
type ActivityGroup = 'All' | (typeof ACTIVITY_GROUPS)[number]

const groupOf = (item: any): ActivityGroup => {
    switch (item?.activityType) {
        case 'PAYMENT':
            return 'Payment'
        case 'PAUSE':
        case 'RESUME':
            return 'Freeze'
        case 'MEMBERSHIP_AMENDED':
            return 'Edits'
        case 'WHATSAPP':
            return 'WhatsApp'
        default:
            return 'Membership'
    }
}

const ClientDetails = ({ route }: any) => {
    const { theme, themed, isDark } = useAppTheme()
    const { colors } = theme

    const [client, setClient] = useState<{ [key: string]: any } | null>(null)
    const [membershipDays, setMembershipDays] = useState<{ total: number, remain: number, used: number, progress: number, endDate: string, leftLabel: string, started: boolean }>({ total: 0, remain: 0, used: 0, progress: 0, endDate: '-', leftLabel: '', started: true })
    const [isLoading, setIsLoading] = useState(true)
    const [showDeleteModal, setShowDeleteModal] = useState(false)
    const [showPause, setShowPause] = useState(false)
    const [loader, setLoader] = useState(false)
    const [showCollectModal, setShowCollectModal] = useState(false)
    // Opened from a list's Collect button: show the collect dialog once the client (and balance) has loaded.
    const openCollectOnLoad = useRef(!!route?.params?.openCollect)
    const [showImagePreview, setShowImagePreview] = useState(false)
    const [activity, setActivity] = useState<any[]>([])
    const [activeTab, setActiveTab] = useState<'Payments' | 'Activity' | 'History'>('Payments')
    const [activityGroup, setActivityGroup] = useState<ActivityGroup>('All')
    const [editingPayment, setEditingPayment] = useState<any>(null)
    const [viewingPaymentId, setViewingPaymentId] = useState<string | null>(null)
    const [resendingId, setResendingId] = useState<string | null>(null)
    const can = usePermissions()
    const has = useFeatures()
    const canResendWhatsApp = has('whatsapp') && (can('whatsapp.chat') || can('whatsapp.settings'))
    const tonal = tonalColors(theme, isDark)
    // In-app chat needs WhatsApp on the plan and chat access; otherwise WhatsApp opens on the phone.
    const inAppChat = has('whatsapp') && can('whatsapp.chat')
    const canFixPayments = can('clients.edit') || can('data.delete')

    const handleDelete = async () => {
        setLoader(true)
        const response = await api.deleteClient(client?._id)
        setLoader(false)
        setShowDeleteModal(false)
        if (response.kind === 'ok') {
            Toast.show({ type: 'success', text1: 'Client deleted successfully' })
            goBack()
        } else {
            Toast.show({ type: 'error', text1: 'Failed', text2: response.message || 'Could not delete client' })
        }
    }

    const getDaysProgress = (startStr: string, endStr: string) => {
        if (!startStr || !endStr) return
        const start = startOfDay(parseISO(startStr))
        const end = startOfDay(parseISO(endStr))
        const today = startOfDay(new Date())
        const total = differenceInCalendarDays(end, start) + 1
        let used = 0
        let remain = 0
        if (today < start) {
            used = 0
            remain = total
        } else {
            remain = Math.max(0, differenceInCalendarDays(end, today))
            used = Math.min(total, Math.max(0, differenceInCalendarDays(today, start) + 1))
        }
        const progress = total > 0 ? used / total : 0
        const leftLabel = today < start ? `Starts ${formatDate(start, 'd MMM')}`
            : today > end ? `Ended ${differenceInCalendarDays(today, end)} day${differenceInCalendarDays(today, end) === 1 ? '' : 's'} ago`
            : remain === 0 ? 'Ends today'
            : `${remain} day${remain === 1 ? '' : 's'} left`
        setMembershipDays({ total, remain, used, progress: Math.min(Math.max(progress, 0), 1), endDate: formatDate(end, 'dd MMM yyyy'), leftLabel, started: today >= start })
    }

    const clientInfo = async () => {
        !client && setIsLoading(true)
        const [clientRes, activityRes] = await Promise.all([
            api.getClient(route?.params?.data?._id),
            api.getClientActivity(route?.params?.data?._id),
        ])
        if (clientRes.kind === 'ok') {
            setClient(clientRes.data)
            const displayMembership = clientRes.data.activeMembership || clientRes.data.upcomingMembership
            if (displayMembership) getDaysProgress(displayMembership.startDate, displayMembership.endDate)
        }
        if (activityRes.kind === 'ok') setActivity(activityRes.data || [])
        setIsLoading(false)
    }

    const callNumber = async (phoneNumber: string) => { await Linking.openURL(`tel:${phoneNumber}`) }

    const openWhatsAppChat = async (phoneNumber: string, message = "") => {
        if (!phoneNumber) {
            Toast.show({ type: 'error', text1: 'Error', text2: 'Phone number is missing' })
            return
        }
        const formattedNumber = phoneNumber.replace(/\D/g, "")
        const url = `https://wa.me/${formattedNumber}?text=${encodeURIComponent(message)}`
        try { await Linking.openURL(url) }
        catch { Toast.show({ type: 'error', text1: 'Error', text2: 'Could not open WhatsApp' }) }
    }

    const handlePause = async () => {
        setLoader(true);
        const memb = client?.activeMembership
        setLoader(false);
        if (!memb) return
        setShowPause(false)
        const res = await api.pauseMembership({ membershipId: memb._id })
        if (res.kind === 'ok') { Toast.show({ type: 'success', text1: 'Membership paused' }); clientInfo() }
    }

    const handleResume = async () => {
        setLoader(true);
        const memb = client?.activeMembership
        setLoader(false);
        setShowPause(false)
        if (!memb) return
        const res = await api.resumeMembership({ membershipId: memb._id })
        if (res.kind === 'ok') { Toast.show({ type: 'success', text1: 'Membership resumed' }); clientInfo() }
    }

    const displayMembership = client?.activeMembership || client?.upcomingMembership
    const isPaused = client?.membershipStatus === 'paused'
    const canEdit = displayMembership && ['active', 'future', 'trial', 'paused'].includes(displayMembership?.status)
    // Same conditions the server checks: an active plan paid for by this client, nothing queued after it.
    const mayUpgrade = can('clients.upgrade') && client?.activeMembership?.status === 'active' && client?.role === 'primary' && !client?.upcomingMembership
    // Only offer Upgrade when the gym has a pricier plan of the same type to move to.
    const [upgradeOptions, setUpgradeOptions] = useState(0)
    useEffect(() => {
        if (!mayUpgrade || !client?._id) return setUpgradeOptions(0)
        api.upgradeOptions(client._id).then((response) => setUpgradeOptions(response.kind === 'ok' ? response.data?.options?.length ?? 0 : 0))
    }, [mayUpgrade, client?._id, client?.activeMembership?._id])
    const canUpgrade = mayUpgrade && upgradeOptions > 0

    useEffect(() => {
        if (!openCollectOnLoad.current || !client) return
        openCollectOnLoad.current = false
        if (client.balance > 0 && can('clients.collect')) setShowCollectModal(true)
    }, [client])

    const totalPaid = useMemo(() => {
        if (!client?.paymentHistory?.length) return 0
        return client.paymentHistory.reduce((sum: number, p: any) => sum + (p.amount || 0), 0)
    }, [client?.paymentHistory])

    const pastMemberships = useMemo(() =>
        client?.membershipHistory?.filter((m: any) =>
            m._id !== client?.activeMembership?._id && m._id !== client?.upcomingMembership?._id
        ) || [],
        [client]
    )

    const sortedPayments = useMemo(() =>
        client?.paymentHistory?.slice().sort((a: any, b: any) => new Date(b.date).getTime() - new Date(a.date).getTime()) || [],
        [client?.paymentHistory]
    )
    // By id, so the open invoice picks up the new WhatsApp status after a send refetches the client.
    const viewingPayment = useMemo(
        () => (viewingPaymentId ? sortedPayments.find((p: any) => p._id === viewingPaymentId) ?? null : null),
        [sortedPayments, viewingPaymentId],
    )

    const resendMessage = async (logId: string) => {
        setResendingId(logId)
        const response = await api.resendWhatsappLog(logId)
        setResendingId(null)
        if (response.kind === 'ok') Toast.show({ type: 'success', text1: 'Message sent again' })
        clientInfo()
    }

    // Chips only for groups that actually appear in this client's feed (CoreWave's activity filters).
    const activityGroups = useMemo(() => {
        const present = new Set(activity.map(groupOf))
        return (['All', ...ACTIVITY_GROUPS.filter((g) => present.has(g))] as ActivityGroup[])
    }, [activity])
    const visibleActivity = useMemo(
        () => (activityGroup === 'All' ? activity : activity.filter((a) => groupOf(a) === activityGroup)),
        [activity, activityGroup],
    )

    useFocusEffect(useCallback(() => { clientInfo() }, []))

    const { bottom } = useSafeAreaInsets()
    const sheetRef = useRef<BottomSheetModal>(null)
    const [sheet, setSheet] = useState<{ title: string; items: SheetItem[] }>({ title: '', items: [] })
    const openSheet = (title: string, items: SheetItem[]) => {
        setSheet({ title, items })
        sheetRef.current?.present()
    }
    const renderBackdrop = useCallback(
        (props: any) => <BlurBackdrop {...props} />,
        [],
    )
    const renderBackground = useCallback(
        ({ style }: any) => (
            <View
                style={[
                    style,
                    { backgroundColor: colors.surface, borderTopLeftRadius: 16, borderTopRightRadius: 16 },
                ]}
            />
        ),
        [colors.surface],
    )

    const today = startOfDay(new Date())
    const planEnd = displayMembership?.endDate ? startOfDay(parseISO(displayMembership.endDate)) : null
    const ended = !!planEnd && today > planEnd
    const canCollect = client?.role === 'primary' && (client?.balance ?? 0) > 0 && can('clients.collect')
    const canEditPlan = can('clients.edit') && canEdit

    // Status from the plan's own dates, so it never says Active on a plan that has ended.
    const statusTheme = membershipStatusTheme({
        status: client?.membershipStatus,
        hasPlan: !!displayMembership,
        paused: isPaused,
        ended,
        started: membershipDays.started,
        daysLeft: membershipDays.remain,
    }, isDark)
    const statusPill = { label: statusTheme.label, bg: statusTheme.pillBg, text: statusTheme.pillText }
    const cardGradient: [string, string, string] = [...statusTheme.gradient, colors.surface]
    const barColor = statusTheme.bar

    const renew = () => client?.upcomingMembership
        ? Toast.show({ type: 'info', text1: 'Already has an upcoming plan' })
        : client?.activeMembership && !membershipDays.started
            ? Toast.show({ type: 'info', text1: "Current plan hasn't started yet" })
            : navigate('Renew Membership', { client })

    const planMenu: SheetItem[] = [
        ...(canUpgrade ? [{ key: 'upgrade', label: 'Upgrade plan', Icon: TrendingUp, onPress: () => navigate('Upgrade Membership', { clientId: client?._id }) }] : []),
        ...(can('clients.freeze') && !ended && (client?.membershipStatus === 'active' || client?.membershipStatus === 'trial')
            ? [{ key: 'pause', label: 'Pause membership', Icon: Pause, onPress: () => setShowPause(true) }] : []),
        ...(can('clients.freeze') && isPaused ? [{ key: 'resume', label: 'Resume membership', Icon: Play, onPress: () => setShowPause(true) }] : []),
    ]

    if (isLoading) {
        return (
            <Screen preset="fixed" contentContainerStyle={[$styles.flex1]} safeAreaEdges={[]}>
                <Header
                    title='Client Profile'
                    backgroundColor={colors.surface}
                    leftIcon="caretLeft"
                    onLeftPress={goBack}
                    safeAreaTop={true}
                />
                <ScrollView contentContainerStyle={{ padding: spacing.md }}>
                    <Skeleton width="100%" height={180} borderRadius={20} style={{ marginBottom: spacing.md }} />
                    <View style={{ flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md }}>
                        <Skeleton width="48%" height={90} borderRadius={16} />
                        <Skeleton width="48%" height={90} borderRadius={16} />
                    </View>
                    <Skeleton width="100%" height={200} borderRadius={16} />
                </ScrollView>
            </Screen>
        )
    }

    return (
        <Screen preset="fixed" contentContainerStyle={[$styles.flex1]} safeAreaEdges={[]} {...(Platform.OS === "android" ? { KeyboardAvoidingViewProps: { behavior: undefined } } : {})}>
            <Header
                title='Client Profile'
                backgroundColor={colors.surface}
                leftIcon="caretLeft"
                onLeftPress={goBack}
                safeAreaTop={true}
                rightAction={can('clients.edit') || can('clients.archive') ? (
                    <View style={{ flexDirection: 'row' }}>
                        {can('clients.edit') ? (
                            <Pressable onPress={() => navigate('Update Basic Information', { client })} style={themed($iconBtn)} accessibilityRole="button" accessibilityLabel="Edit client">
                                <Pencil size={20} color={colors.text} />
                            </Pressable>
                        ) : null}
                        {can('clients.archive') ? (
                            <Pressable
                                onPress={() => openSheet(client?.name ?? 'Client', [{ key: 'delete', label: 'Delete client', Icon: Trash2, danger: true, onPress: () => setShowDeleteModal(true) }])}
                                style={themed($iconBtn)}
                                accessibilityRole="button"
                                accessibilityLabel="More options"
                            >
                                <EllipsisVertical size={20} color={colors.text} />
                            </Pressable>
                        ) : null}
                    </View>
                ) : undefined}
            />

            <CustomModal
                visible={showDeleteModal}
                title="Delete Client"
                message={`Are you sure you want to delete ${client?.name}?`}
                confirmText={loader ? "Deleting..." : "Delete"}
                cancelText="Cancel"
                onConfirm={handleDelete}
                onCancel={() => setShowDeleteModal(false)}
                type="destructive"
            />

            <CustomModal
                visible={showPause}
                title={`${isPaused ? "Resume" : "Pause"} Membership`}
                message={`Are you sure you want to ${isPaused ? "resume" : "pause"} ${client?.name}'s membership?`}
                confirmText={loader ? `${isPaused ? "Pausing..." : "Resuming..."}` : isPaused ? "Resume" : "Pause"}
                cancelText="Cancel"
                onConfirm={isPaused ? handleResume : handlePause}
                onCancel={() => setShowPause(false)}
                type="default"
            />

            <CollectPaymentModal visible={showCollectModal} onClose={() => setShowCollectModal(false)} client={client} onSuccess={clientInfo} />
            <PaymentDetailSheet
                visible={!!viewingPayment}
                onClose={() => setViewingPaymentId(null)}
                client={client}
                payment={viewingPayment}
                onEdit={canFixPayments ? (payment) => { setViewingPaymentId(null); setEditingPayment(payment) } : undefined}
                onChanged={clientInfo}
            />
            <EditPaymentModal
                visible={!!editingPayment}
                onClose={() => setEditingPayment(null)}
                clientId={client?._id}
                payment={editingPayment}
                canEdit={can('clients.edit')}
                canDelete={can('data.delete')}
                onSaved={clientInfo}
            />
            <ImagePreviewModal visible={showImagePreview} imageUrl={client?.profilePicture} onClose={() => setShowImagePreview(false)} />

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 60 }} keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled">
                {/* Top card: who they are, how to reach them, money at a glance */}
                <View style={[themed($heroCard), { margin: spacing.md }]}>
                    <LinearGradient
                        colors={[colors.palette.indigo400, colors.primary, colors.palette.indigo700]}
                        locations={[0, 0.45, 1]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={themed($heroTopSection)}
                    >
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                            <Pressable disabled={!client?.profilePicture} onPress={() => setShowImagePreview(true)}>
                                <ProfileInitialLogo name={client?.name ?? ''} size={56} imageUrl={client?.profilePicture} sideMargin={false} />
                            </Pressable>
                            <View style={{ flex: 1, minWidth: 0 }}>
                                <Text weight="bold" size="md" numberOfLines={1} style={{ color: '#FFFFFF' }}>{client?.name}</Text>
                                <Text size="xs" style={{ color: 'rgba(255,255,255,0.85)', lineHeight: 18 }} numberOfLines={1}>{client?.phoneNumber ? formatPhone(client.phoneNumber) : 'No phone number'}</Text>
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: 6, flexWrap: 'wrap' }}>
                                    <View style={[themed($statusPill), { backgroundColor: statusPill.bg }]}>
                                        <View style={[themed($statusDot), { backgroundColor: statusPill.text }]} />
                                        <Text size="xxs" weight="semiBold" style={{ color: statusPill.text, lineHeight: 16 }}>{statusPill.label}</Text>
                                    </View>
                                    {client?.role === 'dependent' ? (
                                        <View style={[themed($statusPill), { backgroundColor: 'rgba(255,255,255,0.2)' }]}>
                                            <Text size="xxs" weight="medium" style={{ color: '#FFFFFF', lineHeight: 16 }}>Dependent</Text>
                                        </View>
                                    ) : null}
                                    {client?.createdAt ? (
                                        <Text size="xxs" style={{ color: 'rgba(255,255,255,0.85)', lineHeight: 16 }}>Member since {formatDate(client.createdAt, 'MMM yyyy')}</Text>
                                    ) : null}
                                </View>
                            </View>
                        </View>
                    </LinearGradient>

                    {client?.phoneNumber ? <View style={themed($contactRow)}>
                        <Pressable onPress={() => callNumber(client?.phoneNumber)} style={[themed($contactBtn), { backgroundColor: tonal.background }]} accessibilityRole="button" accessibilityLabel="Call client">
                            <Ionicons name="call-outline" size={16} color={tonal.text} />
                            <Text size="xs" weight="semiBold" style={{ color: tonal.text }}>Call</Text>
                        </Pressable>
                        <Pressable
                            onPress={() => inAppChat
                                ? navigate('WhatsApp Chat', { memberId: client?._id, name: client?.name, phone: client?.phoneNumber })
                                : openWhatsAppChat(client?.phoneNumber)}
                            style={[themed($contactBtn), { backgroundColor: colors.success + '1F' }]}
                            accessibilityRole="button"
                            accessibilityLabel="Message on WhatsApp"
                        >
                            <Ionicons name="logo-whatsapp" size={16} color={colors.success} />
                            <Text size="xs" weight="semiBold" style={{ color: colors.success }}>WhatsApp</Text>
                        </Pressable>
                    </View> : null}

                    <View style={themed($statsRow)}>
                        <View style={themed($statBox)}>
                            <Text size="xxs" style={{ color: colors.textDim }}>Total paid</Text>
                            <Text weight="bold" size="sm" style={{ marginTop: 2 }}>{rupees(totalPaid)}</Text>
                        </View>
                        <View style={themed($statDivider)} />
                        <Pressable style={themed($statBox)} onPress={canCollect ? () => setShowCollectModal(true) : undefined} disabled={!canCollect} accessibilityLabel="Balance due">
                            <Text size="xxs" style={{ color: colors.textDim }}>Due</Text>
                            <Text weight="bold" size="sm" style={{ marginTop: 2, color: (client?.balance ?? 0) > 0 ? colors.warning : colors.text }}>{rupees(client?.balance ?? 0)}</Text>
                        </Pressable>
                        <View style={themed($statDivider)} />
                        <View style={themed($statBox)}>
                            <Text size="xxs" style={{ color: colors.textDim }}>{ended ? 'Plan ended' : 'Plan ends'}</Text>
                            <Text weight="bold" size="sm" style={{ marginTop: 2 }}>{planEnd ? formatDate(planEnd, 'd MMM') : '—'}</Text>
                        </View>
                    </View>
                </View>

                {/* One main action, picked by what the client needs */}
                {canCollect || can('clients.renew') ? (
                    <View style={{ paddingHorizontal: spacing.md, flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md }}>
                        {canCollect ? (
                            <Pressable style={[themed($primaryBtn), { flex: 1 }]} onPress={() => setShowCollectModal(true)} accessibilityRole="button">
                                <Wallet size={18} color={colors.white} />
                                <Text weight="semiBold" numberOfLines={1} style={{ color: colors.white, flexShrink: 1 }}>Collect {rupees(client?.balance ?? 0)}</Text>
                            </Pressable>
                        ) : null}
                        {can('clients.renew') ? (
                            <Pressable
                                style={[themed(canCollect ? $tonalBtn : $primaryBtn), { flex: 1, backgroundColor: canCollect ? tonal.background : colors.primary }]}
                                onPress={renew}
                                accessibilityRole="button"
                            >
                                <RefreshCw size={18} color={canCollect ? tonal.text : colors.white} />
                                <Text weight="semiBold" numberOfLines={1} style={{ color: canCollect ? tonal.text : colors.white }}>Renew</Text>
                            </Pressable>
                        ) : null}
                    </View>
                ) : null}

                {client?.role === 'dependent' && client?.activeMembership?.primaryMemberId?.balance > 0 && (
                    <View style={[themed($infoBanner), { marginHorizontal: spacing.md, marginBottom: spacing.md }]}>
                        <Text size="xs" style={{ color: colors.textDim }}>
                            Paid by {client.activeMembership.primaryMemberId.name} — Balance {rupees(client.activeMembership.primaryMemberId.balance)}
                        </Text>
                    </View>
                )}

                <View style={{ paddingHorizontal: spacing.md }}>
                    {displayMembership ? (
                        <LinearGradient
                            colors={cardGradient}
                            locations={[0, 0.55, 1]}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 1 }}
                            style={themed($membershipCard)}
                        >
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                                <Text weight="bold" size="md" numberOfLines={1} style={{ flex: 1 }}>{displayMembership.planName}</Text>
                                {displayMembership.totalAmount != null ? <Text weight="bold" size="md">{rupees(displayMembership.totalAmount)}</Text> : null}
                            </View>
                            <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 2 }}>
                                <Text size="xxs" style={{ color: colors.textDim, flex: 1, lineHeight: 18 }}>
                                    {formatDate(displayMembership.startDate, 'd MMM yyyy')} – {formatDate(displayMembership.endDate, 'd MMM yyyy')}
                                </Text>
                                <Text size="xxs" weight="medium" style={{ color: statusTheme.pillText, lineHeight: 18 }}>{isPaused ? 'Paused' : membershipDays.leftLabel}</Text>
                            </View>
                            <View style={themed($progressTrack)}>
                                <View style={[themed($progressFill), { width: `${(membershipDays.progress || 0) * 100}%`, backgroundColor: barColor }]} />
                            </View>
                            {isPaused ? (
                                <Text size="xxs" style={{ color: colors.primary, marginTop: spacing.xs }}>Paused — the end date moves out when it resumes</Text>
                            ) : null}
                            {client?.activeMembership && client?.upcomingMembership ? (
                                <View style={themed($upNext)}>
                                    <Calendar size={14} color={colors.primary} />
                                    <Text size="xxs" style={{ color: colors.text, flex: 1, lineHeight: 18 }}>
                                        Up next: <Text size="xxs" weight="semiBold">{client.upcomingMembership.planName}</Text> · starts {formatDate(client.upcomingMembership.startDate, 'd MMM')}
                                    </Text>
                                </View>
                            ) : null}
                            {canEditPlan || planMenu.length ? (
                                <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: spacing.sm }}>
                                    {canEditPlan ? (
                                        <Pressable style={themed($smallBtn)} onPress={() => navigate('Edit Membership', { client, membership: displayMembership })} accessibilityRole="button">
                                            <Pencil size={14} color={colors.text} />
                                            <Text size="xs" weight="semiBold">Edit membership</Text>
                                        </Pressable>
                                    ) : null}
                                    {planMenu.length ? (
                                        <Pressable style={[themed($iconBtn), { marginLeft: 'auto' }]} onPress={() => openSheet('Membership', planMenu)} accessibilityRole="button" accessibilityLabel="More membership actions">
                                            <MoreHorizontal size={20} color={colors.text} />
                                        </Pressable>
                                    ) : null}
                                </View>
                            ) : null}
                        </LinearGradient>
                    ) : (
                        <NoDataFound title="No active membership" msg="This client has no active or upcoming plan" />
                    )}
                </View>

                {has('biometric') && client?._id ? (
                    <View style={{ paddingHorizontal: spacing.md, marginTop: spacing.md }}>
                        <FingerprintCard kind="member" id={client._id} canEdit={can('clients.edit')} refreshKey={client?.updatedAt} />
                    </View>
                ) : null}

                {has('biometric') && can('clients.view') && client?._id ? (
                    <View style={{ paddingHorizontal: spacing.md, marginTop: spacing.md }}>
                        <VisitCalendar id={client._id} />
                    </View>
                ) : null}

                {/* Tabs */}
                <View style={themed($tabBar)} accessibilityRole="tablist">
                    {([['Payments', sortedPayments.length], ['Activity', activity.length], ['History', pastMemberships.length]] as const).map(([tab, count]) => {
                        const on = activeTab === tab
                        return (
                            <Pressable key={tab} onPress={() => setActiveTab(tab)} style={[themed($tabBtn), on && { borderBottomColor: colors.primary }]} accessibilityRole="tab" accessibilityState={{ selected: on }}>
                                <Text weight="semiBold" size="xs" style={{ color: on ? colors.primary : colors.textDim }}>
                                    {tab} <Text size="xs" style={{ color: colors.textDim }}>{count}</Text>
                                </Text>
                            </Pressable>
                        )
                    })}
                </View>

                {/* Tab content */}
                <View style={{ paddingHorizontal: spacing.md }}>
                    {activeTab === 'Payments' && (
                        <>
                            {sortedPayments.length ? <View style={themed($listCard)}>{sortedPayments.map((payment: any, index: number) => {
                                const isPartial = payment?.remarks?.includes('Partial')
                                const method = payment?.splits?.length > 1 ? payment.splits.map((s: any) => s.method).join(' + ') : payment?.method
                                const receiptFailed = payment?.lastMessage?.status === 'failed'
                                return (
                                    <Pressable
                                        key={payment?._id ?? index}
                                        style={[themed($listRow), index > 0 && themed($listRowDivider)]}
                                        onPress={() => setViewingPaymentId(payment._id)}
                                        accessibilityRole="button"
                                        accessibilityHint="Open the invoice"
                                    >
                                        <View style={[themed($rowIcon), { backgroundColor: colors.primaryBackground }]}>
                                            <Receipt size={16} color={colors.primary} />
                                        </View>
                                        <View style={{ flex: 1, marginLeft: spacing.sm }}>
                                            <Text weight="medium" size="xs">{payment?.remarks ?? 'Membership'}</Text>
                                            <Text size="xxs" style={{ color: colors.textDim }}>
                                                {formatDate(payment?.date, 'dd MMM yyyy')} · {method}
                                                {isPartial ? ' · Partial' : ''}
                                            </Text>
                                            {receiptFailed ? (
                                                <Text size="xxs" weight="medium" style={{ color: colors.error, marginTop: 2 }} text="WhatsApp receipt failed" />
                                            ) : null}
                                        </View>
                                        <Text weight="semiBold">{rupees(payment?.amount)}</Text>
                                        <ChevronRight size={16} color={colors.textDim} style={{ marginLeft: 4 }} />
                                    </Pressable>
                                )
                            })}</View> : (
                                <NoDataFound title="No Payments" msg="No payments recorded yet" />
                            )}
                        </>
                    )}

                    {activeTab === 'Activity' && (
                        <>
                            {activityGroups.length > 1 ? (
                                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.xs, marginBottom: spacing.sm }}>
                                    {activityGroups.map((group) => {
                                        const selected = group === activityGroup
                                        return (
                                            <Pressable
                                                key={group}
                                                onPress={() => setActivityGroup(group)}
                                                style={[themed($filterChip), selected && { backgroundColor: colors.primary, borderColor: colors.primary }]}
                                                accessibilityRole="button"
                                                accessibilityState={{ selected }}
                                            >
                                                <Text size="xxs" weight="semiBold" style={{ color: selected ? colors.white : colors.text }} text={`${group} ${group === 'All' ? activity.length : activity.filter((a) => groupOf(a) === group).length}`} />
                                            </Pressable>
                                        )
                                    })}
                                </ScrollView>
                            ) : null}
                            {visibleActivity.length ? <View style={themed($listCard)}>{visibleActivity.map((item, i) => {
                                const isWhatsApp = item.activityType === 'WHATSAPP'
                                const waStatus = item.status as string | undefined
                                const waColors = waStatus === 'failed'
                                    ? { bg: colors.errorBackground, text: colors.error }
                                    : waStatus === 'delivered' || waStatus === 'read'
                                        ? { bg: colors.successBackground, text: colors.success }
                                        : { bg: colors.surface, text: colors.textDim }
                                return (
                                <View key={i} style={[themed($listRow), i > 0 && themed($listRowDivider)]}>
                                    <View style={[themed($rowIcon), { backgroundColor: colors.surface }]}>
                                        {isWhatsApp
                                            ? <Ionicons name="logo-whatsapp" size={16} color={colors.success} />
                                            : <Activity size={16} color={colors.textDim} />}
                                    </View>
                                    <View style={{ flex: 1, marginLeft: spacing.sm }}>
                                        <Text weight="medium" size="xs">{isWhatsApp ? whatsappActivityTitle(item) : item.title}</Text>
                                        {item.description && <Text size="xxs" style={{ color: colors.textDim }}>{item.description}</Text>}
                                        {isWhatsApp && waStatus === 'failed' && item.errorMessage ? (
                                            <Text size="xxs" style={{ color: colors.error, marginTop: 2 }}>{item.errorMessage}</Text>
                                        ) : null}
                                        <Text size="xxs" style={{ color: colors.textDim, marginTop: 2 }}>{formatDate(item.date, 'dd MMM yyyy · HH:mm')}</Text>
                                    </View>
                                    {isWhatsApp && waStatus ? (
                                        <View style={{ alignItems: 'flex-end', gap: 6 }}>
                                            <View style={{ backgroundColor: waColors.bg, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 }}>
                                                <Text size="xxs" weight="semiBold" style={{ color: waColors.text }}>{whatsappStatusLabel(waStatus)}</Text>
                                            </View>
                                            {item.canResend && canResendWhatsApp ? (
                                                <Pressable
                                                    onPress={() => resendMessage(item.logId)}
                                                    disabled={resendingId === item.logId}
                                                    style={[themed($resendChip), { backgroundColor: tonal.background }]}
                                                    accessibilityRole="button"
                                                    accessibilityLabel="Send this message again"
                                                    hitSlop={6}
                                                >
                                                    <RotateCw size={12} color={tonal.text} />
                                                    <Text size="xxs" weight="semiBold" style={{ color: tonal.text }} text={resendingId === item.logId ? 'Sending…' : 'Retry'} />
                                                </Pressable>
                                            ) : null}
                                        </View>
                                    ) : null}
                                </View>
                                )
                            })}</View> : (
                                <NoDataFound title="No Activity" msg="No activity recorded yet" />
                            )}
                        </>
                    )}

                    {activeTab === 'History' && (
                        <>
                            {pastMemberships.length ? <View style={themed($listCard)}>{pastMemberships.map((h: any, i: number) => (
                                <View key={i} style={[themed($listRow), i > 0 && themed($listRowDivider)]}>
                                    <View style={[themed($rowIcon), { backgroundColor: colors.surface }]}>
                                        <Calendar size={16} color={colors.textDim} />
                                    </View>
                                    <View style={{ flex: 1, marginLeft: spacing.sm }}>
                                        <Text weight="medium" size="xs">{h.planName}</Text>
                                        <Text size="xxs" style={{ color: colors.textDim }}>
                                            {formatDate(h.startDate, 'dd MMM yyyy')} – {formatDate(h.endDate, 'dd MMM yyyy')}
                                        </Text>
                                    </View>
                                    <View style={{ alignItems: 'flex-end' }}>
                                        <Text size="xxs" style={{ textTransform: 'capitalize', color: colors.textDim }}>{h.status}</Text>
                                        <Text weight="medium" size="sm">{rupees(h.totalAmount)}</Text>
                                    </View>
                                </View>
                            ))}</View> : (
                                <NoDataFound title="No History" msg="No past memberships found" />
                            )}
                        </>
                    )}
                </View>
            </ScrollView>

            <BottomSheetModal
                ref={sheetRef}
                enableDynamicSizing
                backdropComponent={renderBackdrop}
                backgroundComponent={renderBackground}
                backgroundStyle={{ backgroundColor: colors.surface }}
                handleIndicatorStyle={{ backgroundColor: colors.border }}
            >
                <BottomSheetView style={{ backgroundColor: colors.surface, paddingHorizontal: spacing.md, paddingBottom: bottom + spacing.md }}>
                    <Text weight="semiBold" size="md" style={{ marginBottom: spacing.xs }}>{sheet.title}</Text>
                    {sheet.items.map(({ key, label, Icon, danger, onPress }, index) => (
                        <Pressable
                            key={key}
                            onPress={() => { sheetRef.current?.dismiss(); onPress() }}
                            style={({ pressed }) => [themed($sheetRow), index > 0 && { borderTopWidth: 1, borderTopColor: colors.border }, pressed && { backgroundColor: colors.background }]}
                            accessibilityRole="button"
                        >
                            <Icon size={20} color={danger ? colors.error : colors.text} />
                            <Text weight="medium" style={{ color: danger ? colors.error : colors.text }}>{label}</Text>
                        </Pressable>
                    ))}
                </BottomSheetView>
            </BottomSheetModal>
        </Screen>
    )
}

export default ClientDetails

const $resendChip: ThemedStyle<ViewStyle> = () => ({
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
})

const $iconBtn: ThemedStyle<ViewStyle> = () => ({
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
})

const $heroCard: ThemedStyle<ViewStyle> = ({ colors }) => ({
    backgroundColor: colors.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
})

const $heroTopSection: ThemedStyle<ViewStyle> = ({ spacing }) => ({
    padding: spacing.md,
})

const $statusDot: ThemedStyle<ViewStyle> = () => ({
    width: 7,
    height: 7,
    borderRadius: 4,
    marginRight: 6,
})

const $statusPill: ThemedStyle<ViewStyle> = ({ spacing }) => ({
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.xs,
    paddingVertical: 2,
    borderRadius: 12,
})

const $contactRow: ThemedStyle<ViewStyle> = ({ spacing }) => ({
    flexDirection: 'row',
    gap: spacing.sm,
    padding: spacing.sm,
})

const $contactBtn: ThemedStyle<ViewStyle> = () => ({
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 40,
    borderRadius: 12,
})

const $statsRow: ThemedStyle<ViewStyle> = ({ colors, spacing }) => ({
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
})

const $statBox: ThemedStyle<ViewStyle> = () => ({
    flex: 1,
    alignItems: 'center',
})

const $statDivider: ThemedStyle<ViewStyle> = ({ colors }) => ({
    width: 1,
    height: 28,
    backgroundColor: colors.border,
})

const $primaryBtn: ThemedStyle<ViewStyle> = ({ colors }) => ({
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 48,
    borderRadius: 14,
    backgroundColor: colors.primary,
})

const $tonalBtn: ThemedStyle<ViewStyle> = () => ({
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 48,
    borderRadius: 14,
})

const $smallBtn: ThemedStyle<ViewStyle> = ({ colors, spacing }) => ({
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 36,
    paddingHorizontal: spacing.sm,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
})

const $infoBanner: ThemedStyle<ViewStyle> = ({ colors, spacing }) => ({
    backgroundColor: colors.primaryBackground,
    borderRadius: 12,
    padding: spacing.sm,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.primary + '30',
})

const $membershipCard: ThemedStyle<ViewStyle> = ({ colors, spacing }) => ({
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    overflow: 'hidden',
})

const $progressTrack: ThemedStyle<ViewStyle> = ({ colors, spacing }) => ({
    height: 6,
    backgroundColor: colors.border,
    borderRadius: 3,
    marginTop: spacing.xs,
    overflow: 'hidden',
})

const $progressFill: ThemedStyle<ViewStyle> = () => ({
    height: 6,
    borderRadius: 3,
})

const $upNext: ThemedStyle<ViewStyle> = ({ colors, spacing }) => ({
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: spacing.sm,
    padding: spacing.xs,
    borderRadius: 10,
    backgroundColor: colors.primaryBackground,
})

const $listCard: ThemedStyle<ViewStyle> = ({ colors }) => ({
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
})

const $listRow: ThemedStyle<ViewStyle> = ({ spacing }) => ({
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.sm,
})

const $listRowDivider: ThemedStyle<ViewStyle> = ({ colors }) => ({
    borderTopWidth: 1,
    borderTopColor: colors.border,
})

const $rowIcon: ThemedStyle<ViewStyle> = () => ({
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
})

const $tabBar: ThemedStyle<ViewStyle> = ({ colors, spacing }) => ({
    flexDirection: 'row',
    gap: spacing.lg,
    marginHorizontal: spacing.md,
    marginTop: spacing.lg,
    marginBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
})

const $tabBtn: ThemedStyle<ViewStyle> = () => ({
    paddingVertical: 10,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
    marginBottom: -1,
})

const $sheetRow: ThemedStyle<ViewStyle> = ({ spacing }) => ({
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.md,
})

const $filterChip: ThemedStyle<ViewStyle> = ({ colors }) => ({
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
})
