import React, { useCallback, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, FlatList, Pressable, RefreshControl, View, ViewStyle } from 'react-native'
import { useFocusEffect, useRoute } from '@react-navigation/native'
import Toast from 'react-native-toast-message'
import { Bell, ChevronLeft, ChevronRight } from 'lucide-react-native'
import { Screen } from '@/components/Screen'
import { Header } from '@/components/Header'
import { Text } from '@/components/Text'
import { Button } from '@/components/Button'
import { Segmented } from '@/components/common/Segmented'
import { AppSheet } from '@/components/common/AppSheet'
import { AttendanceInsights, AttendanceInsightsData, AwayClient } from '@/components/biometric/AttendanceInsights'
import { GateEntryRow, type GateEntry } from '@/components/biometric/GateEntryRow'
import ProfileInitialLogo from '@/components/ProfileInitialLogo'
import { useAppTheme } from '@/theme/context'
import { ThemedStyle } from '@/theme/types'
import { goBack, navigate } from '@/navigators/navigationUtilities'
import { api } from '@/services/Api'
import { useAppSelector } from '@/redux/Hooks'
import { selectAllClients } from '@/redux/state/GymStates'
import { loadString, saveString } from '@/utils/LocalStorage'
import { usePermissions } from '@/utils/permissions'
import { formatTimeOfDay, isoDay } from '@/utils/time'
import { shiftStatusLabel, StaffShiftCheckIn } from '@/utils/staffShift'

type Tab = 'clients' | 'staff'

type Checkin = GateEntry
type StaffDay = {
  staff: { _id: string; name: string; roleName?: string; photo?: string | null }
  status: 'in' | 'out' | 'absent' | 'off' | 'pending'
  late: boolean
  firstIn: string | null
  lastPunch: string | null
  shifts: StaffShiftCheckIn[]
}
type Insights = AttendanceInsightsData & { punches: { id: string; memberName: string | null; status: string; denyReason: string | null; punchedAt: string }[] }
type DoorAlert = { punchedAt: string }
const DOOR_SEEN_KEY = 'door-alert-seen'
const DAY_MS = 86_400_000
type Board = { counts: { in: number; out: number; absent: number; off: number; late: number }; staff: StaffDay[] }

const dayLabel = (date: Date) => {
  const today = new Date()
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1)
  if (date.toDateString() === today.toDateString()) return 'Today'
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday'
  return date.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })
}

const AttendanceScreen = () => {
  const { theme: { colors, spacing }, themed } = useAppTheme()
  const route = useRoute<{ key: string; name: string; params?: { focus?: 'checkedIn' } }>()
  const listRef = useRef<FlatList<Checkin>>(null)
  const checkedInY = useRef(0)
  const pendingFocus = useRef(route.params?.focus === 'checkedIn')
  const can = usePermissions()
  const canClients = can('clients.view')
  const canStaff = can('staff.view') || can('attendance.manage')
  const canPunch = can('attendance.manage')
  const [tab, setTab] = useState<Tab>(canClients ? 'clients' : 'staff')
  const [date, setDate] = useState(() => new Date())
  const [checkins, setCheckins] = useState<Checkin[] | null>(null)
  const [board, setBoard] = useState<Board | null>(null)
  const [insights, setInsights] = useState<Insights | null>(null)
  const [door, setDoor] = useState<DoorAlert | null>(null)
  const [seenAt, setSeenAt] = useState(() => loadString(DOOR_SEEN_KEY))
  const [alertOpen, setAlertOpen] = useState(false)
  const allClients = useAppSelector(selectAllClients)
  const [refreshing, setRefreshing] = useState(false)
  const [punching, setPunching] = useState<string | null>(null)
  const isToday = date.toDateString() === new Date().toDateString()

  const load = useCallback(async () => {
    const day = isoDay(date)
    if (tab === 'clients') {
      const response = await api.checkins({ from: day, to: day, page: 1, limit: 100 })
      setCheckins(response.kind === 'ok' ? (response.data as { items?: Checkin[] })?.items ?? [] : [])
      // Insights are for today only; a failed call just hides the header.
      const [today, alert] = await Promise.all([api.attendanceDay(), api.doorAlert(), api.allClients()])
      setInsights(today.kind === 'ok' ? today.data : null)
      setDoor(alert.kind === 'ok' ? alert.data : null)
    } else {
      const response = await api.staffBoard(day)
      if (response.kind === 'ok') setBoard(response.data)
    }
  }, [tab, date])

  useFocusEffect(useCallback(() => { load() }, [load]))

  const shiftDay = (by: number) => {
    const next = new Date(date.getFullYear(), date.getMonth(), date.getDate() + by)
    if (next > new Date()) return
    setCheckins(null)
    setBoard(null)
    setDate(next)
  }

  const refresh = async () => {
    setRefreshing(true)
    await load()
    setRefreshing(false)
  }

  const punch = async (row: StaffDay) => {
    setPunching(row.staff._id)
    const response = await api.addStaffPunch(row.staff._id)
    setPunching(null)
    if (response.kind === 'ok') {
      Toast.show({ type: 'success', text1: `${row.staff.name} punched ${row.status === 'in' ? 'out' : 'in'}` })
      load()
    }
  }

  const uniqueToday = useMemo(() => {
    const first = new Map<string, Checkin>()
    for (const row of checkins ?? []) {
      if (row.status !== 'granted' || !row.memberId) continue
      const existing = first.get(row.memberId)
      if (!existing || new Date(row.punchedAt) < new Date(existing.punchedAt)) first.set(row.memberId, row)
    }
    return [...first.values()].sort((a, b) => new Date(a.punchedAt).getTime() - new Date(b.punchedAt).getTime())
  }, [checkins])

  // Today's unique list already is the day's punches when nobody came twice or was refused.
  const punchLog = useMemo(() => {
    const rows = checkins ?? []
    if (!isToday) return rows
    if (rows.length === uniqueToday.length && rows.every((row) => row.status === 'granted')) return []
    return rows
  }, [checkins, isToday, uniqueToday])

  useFocusEffect(useCallback(() => {
    if (route.params?.focus === 'checkedIn') pendingFocus.current = true
  }, [route.params?.focus]))

  const clientSummary = useMemo(() => {
    const list = checkins ?? []
    const granted = list.filter((c) => c.status === 'granted')
    return {
      visitors: new Set(granted.map((c) => c.memberId ?? c._id)).size,
      refused: list.filter((c) => c.status !== 'granted').length,
    }
  }, [checkins])

  // Away 10+ days, as CoreWave counts it: a plan active today that began 10+ days ago, no entry in the last 10 days.
  const away = useMemo<AwayClient[]>(() => {
    const today = new Date()
    const from = isoDay(new Date(today.getTime() - 10 * DAY_MS))
    const windowStart = isoDay(new Date(today.getTime() - 9 * DAY_MS))
    return (allClients ?? [])
      .filter((c) => {
        const plan = c.activeMembership
        return plan?.status === 'active' && isoDay(new Date(plan.startDate)) <= from && isoDay(new Date(plan.endDate)) >= isoDay(today)
          && (!c.lastCheckinAt || isoDay(new Date(c.lastCheckinAt)) < windowStart)
      })
      .map((c) => ({ _id: c._id, name: c.name, days: c.lastCheckinAt ? Math.round((today.getTime() - new Date(c.lastCheckinAt).getTime()) / DAY_MS) : null }))
      .sort((a, b) => (b.days ?? Infinity) - (a.days ?? Infinity))
  }, [allClients])

  const refused = (insights?.punches ?? []).filter((p) => p.status === 'denied')
  const unseenAlert = Boolean(door && door.punchedAt !== seenAt)
  const openAlert = () => {
    if (door) {
      saveString(DOOR_SEEN_KEY, door.punchedAt)
      setSeenAt(door.punchedAt)
    }
    setAlertOpen(true)
  }

  const statusStyle = (row: StaffDay) => {
    if (row.status === 'in') return { label: row.late ? 'In · late' : 'In', fg: row.late ? colors.warning : colors.success, bg: row.late ? colors.warningBackground : colors.successBackground }
    if (row.status === 'out') return { label: 'Left', fg: colors.textDim, bg: colors.border }
    if (row.status === 'off') return { label: 'Week off', fg: colors.textDim, bg: colors.border }
    if (row.status === 'pending') return { label: 'Not in yet', fg: colors.textDim, bg: colors.border }
    return { label: 'Absent', fg: colors.error, bg: colors.errorBackground }
  }

  const summary = tab === 'clients'
    ? [
        { label: 'Came in', value: clientSummary.visitors, color: colors.success },
        { label: 'Refused', value: clientSummary.refused, color: colors.error },
      ]
    : board
      ? [
          { label: 'In now', value: board.counts.in, color: colors.success },
          { label: 'Late', value: board.counts.late, color: colors.warning },
          { label: 'Absent', value: board.counts.absent, color: colors.error },
          { label: 'Left', value: board.counts.out, color: colors.textDim },
        ]
      : []

  const loading = tab === 'clients' ? checkins === null : board === null

  return (
    <Screen preset="fixed" safeAreaEdges={['bottom']} contentContainerStyle={{ flex: 1 }}>
      <Header title="Attendance" leftIcon="caretLeft" onLeftPress={goBack} backgroundColor={colors.surface} safeAreaTop
        rightAction={tab === 'clients' && insights ? (
          <Pressable onPress={openAlert} hitSlop={12}>
            <Bell size={22} color={colors.text} />
            {unseenAlert ? <View style={{ position: 'absolute', top: -2, right: -2, width: 9, height: 9, borderRadius: 5, backgroundColor: colors.error }} /> : null}
          </Pressable>
        ) : undefined}
      />
      <View style={{ paddingHorizontal: spacing.md, paddingTop: spacing.md, gap: spacing.sm }}>
        {canClients && canStaff ? (
          <Segmented<Tab>
            options={[{ value: 'clients', label: 'Clients' }, { value: 'staff', label: 'Staff' }]}
            value={tab}
            onChange={setTab}
          />
        ) : null}
        <View style={$dateRow}>
          <Pressable onPress={() => shiftDay(-1)} hitSlop={12} style={themed($dateArrow)}>
            <ChevronLeft size={20} color={colors.text} />
          </Pressable>
          <Text weight="semiBold" text={dayLabel(date)} />
          <Pressable onPress={() => shiftDay(1)} hitSlop={12} style={[themed($dateArrow), { opacity: isToday ? 0.3 : 1 }]} disabled={isToday}>
            <ChevronRight size={20} color={colors.text} />
          </Pressable>
        </View>
        {/* Today's insights carry the same numbers, so the plain summary is only for other days. */}
        {!loading && !(tab === 'clients' && isToday && insights) ? (
          <View style={themed($summary)}>
            {summary.map((item) => (
              <View key={item.label} style={{ flex: 1, alignItems: 'center' }}>
                <Text weight="bold" size="lg" style={{ color: item.color }} text={String(item.value)} />
                <Text size="xxs" style={{ color: colors.textDim }} text={item.label} />
              </View>
            ))}
          </View>
        ) : null}
      </View>

      {loading ? (
        <ActivityIndicator style={{ marginTop: spacing.xl }} color={colors.primary} />
      ) : tab === 'clients' ? (
        <FlatList
          ref={listRef}
          data={punchLog}
          keyExtractor={(item) => item._id}
          contentContainerStyle={{ padding: spacing.md, paddingBottom: spacing.xxl }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
          ListHeaderComponent={(
            <View>
              {isToday && insights ? (
                <AttendanceInsights data={insights} away={away} onOpenClient={(id) => navigate('Client Profile', { data: { _id: id } })} />
              ) : null}
              {isToday ? (
                <View
                  onLayout={(e) => {
                    checkedInY.current = e.nativeEvent.layout.y
                    if (!pendingFocus.current) return
                    pendingFocus.current = false
                    listRef.current?.scrollToOffset({ offset: Math.max(0, e.nativeEvent.layout.y - 8), animated: true })
                  }}
                  style={[themed($listCard), { marginTop: insights ? spacing.sm : 0, marginBottom: spacing.sm }]}
                >
                  <Text
                    weight="semiBold"
                    size="xs"
                    style={{ paddingHorizontal: spacing.md, paddingTop: spacing.sm, paddingBottom: spacing.xs }}
                    text={`Checked in today (${uniqueToday.length})`}
                  />
                  {uniqueToday.length === 0 ? (
                    <Text size="xs" style={{ color: colors.textDim, paddingHorizontal: spacing.md, paddingBottom: spacing.sm }} text="No one has checked in yet." />
                  ) : uniqueToday.map((entry, index) => (
                    <GateEntryRow
                      key={entry.memberId ?? entry._id}
                      entry={entry}
                      onOpenClient={(id) => navigate('Client Profile', { data: { _id: id } })}
                      grouped
                      showDivider={index > 0}
                    />
                  ))}
                </View>
              ) : null}
              {isToday && punchLog.length > 0 ? (
                <Text weight="semiBold" size="xs" style={{ marginBottom: spacing.xs }} text="All entries" />
              ) : null}
            </View>
          )}
          ListEmptyComponent={!isToday ? <Text size="xs" style={{ color: colors.textDim, textAlign: 'center', marginTop: spacing.lg }} text="No check-ins on this day." /> : null}
          renderItem={({ item, index }) => {
            const first = index === 0
            const last = index === punchLog.length - 1
            return (
              <View style={{
                backgroundColor: colors.surface, borderColor: colors.border, borderLeftWidth: 1, borderRightWidth: 1, overflow: 'hidden',
                ...(first && { borderTopWidth: 1, borderTopLeftRadius: 16, borderTopRightRadius: 16 }),
                ...(last && { borderBottomWidth: 1, borderBottomLeftRadius: 16, borderBottomRightRadius: 16 }),
              }}>
                <GateEntryRow
                  entry={item}
                  onOpenClient={(id) => navigate('Client Profile', { data: { _id: id } })}
                  grouped
                  showDivider={!first}
                />
              </View>
            )
          }}
        />
      ) : (
        <FlatList
          data={board?.staff ?? []}
          keyExtractor={(item) => item.staff._id}
          contentContainerStyle={{ padding: spacing.md, paddingBottom: spacing.xxl }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
          ListEmptyComponent={<Text size="xs" style={{ color: colors.textDim, textAlign: 'center', marginTop: spacing.lg }} text="No active staff." />}
          renderItem={({ item }) => {
            const pill = statusStyle(item)
            return (
              <Pressable style={themed($row)} onPress={() => navigate('Staff Profile', { staffId: item.staff._id })}>
                <ProfileInitialLogo name={item.staff.name} imageUrl={item.staff.photo ?? undefined} size={40} sideMargin={false} />
                <View style={{ flex: 1 }}>
                  <Text weight="semiBold" numberOfLines={1} text={item.staff.name} />
                  {item.shifts.length > 0 ? (
                    <Text
                      size="xxs"
                      style={{ color: colors.textDim }}
                      numberOfLines={2}
                      text={item.shifts.map((shift) => shiftStatusLabel(shift)).join(' · ')}
                    />
                  ) : (
                  <Text
                    size="xxs"
                    style={{ color: colors.textDim }}
                    text={item.firstIn ? `In ${formatTimeOfDay(item.firstIn)}${item.status === 'out' && item.lastPunch ? ` · out ${formatTimeOfDay(item.lastPunch)}` : ''}` : item.staff.roleName ?? ''}
                  />
                  )}
                </View>
                {canPunch && isToday && item.status !== 'off' ? (
                  <Button
                    title={item.status === 'in' ? 'Punch out' : 'Punch in'}
                    variant="outline"
                    loading={punching === item.staff._id}
                    onPress={() => punch(item)}
                    style={themed($punchButton)}
                    textStyle={{ fontSize: 13 }}
                  />
                ) : (
                  <View style={[themed($pill), { backgroundColor: pill.bg }]}>
                    <Text size="xxs" weight="semiBold" style={{ color: pill.fg }} text={pill.label} />
                  </View>
                )}
              </Pressable>
            )
          }}
        />
      )}
      <AppSheet visible={alertOpen} onClose={() => setAlertOpen(false)} scrollable>
        <Text weight="bold" size="md" text="Refused at the door today" />
        {refused.length === 0 ? (
          <Text size="xs" style={{ color: colors.textDim, marginTop: spacing.sm }} text="No refused entries today." />
        ) : refused.map((row) => (
          <View key={row.id} style={themed($row)}>
            <View style={{ flex: 1 }}>
              <Text weight="semiBold" numberOfLines={1} text={row.memberName || 'Unknown finger'} />
              <Text size="xxs" style={{ color: colors.error }} text={row.denyReason || 'Refused'} />
            </View>
            <Text size="xs" style={{ color: colors.textDim }} text={formatTimeOfDay(row.punchedAt)} />
          </View>
        ))}
      </AppSheet>
    </Screen>
  )
}

export default AttendanceScreen

const $dateRow: ViewStyle = { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }

const $dateArrow: ThemedStyle<ViewStyle> = ({ colors }) => ({
  width: 36,
  height: 36,
  borderRadius: 18,
  alignItems: 'center',
  justifyContent: 'center',
  backgroundColor: colors.surface,
  borderWidth: 1,
  borderColor: colors.border,
})

const $summary: ThemedStyle<ViewStyle> = ({ colors, spacing }) => ({
  flexDirection: 'row',
  paddingVertical: spacing.sm,
  borderRadius: 16,
  backgroundColor: colors.surface,
  borderWidth: 1,
  borderColor: colors.border,
})

const $listCard: ThemedStyle<ViewStyle> = ({ colors }) => ({
  backgroundColor: colors.surface,
  borderRadius: 16,
  borderWidth: 1,
  borderColor: colors.border,
  overflow: 'hidden',
})

const $row: ThemedStyle<ViewStyle> = ({ colors, spacing }) => ({
  flexDirection: 'row',
  alignItems: 'center',
  gap: spacing.sm,
  paddingVertical: spacing.sm,
  borderBottomWidth: 1,
  borderBottomColor: colors.border,
})

const $pill: ThemedStyle<ViewStyle> = () => ({ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 })

const $punchButton: ThemedStyle<ViewStyle> = () => ({ minHeight: 36, paddingVertical: 6, paddingHorizontal: 12 })
