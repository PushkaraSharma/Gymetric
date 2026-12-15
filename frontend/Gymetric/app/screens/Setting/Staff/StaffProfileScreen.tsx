import { Linking, Pressable, ScrollView, View, ViewStyle } from 'react-native'
import React, { useCallback, useEffect, useState } from 'react'
import { useFocusEffect, useRoute } from '@react-navigation/native'
import DateTimePickerModal from 'react-native-modal-datetime-picker'
import { ChevronLeft, ChevronRight, Clock, Phone, Send, SquarePen } from 'lucide-react-native'
import Toast from 'react-native-toast-message'
import { Screen } from '@/components/Screen'
import { Text } from '@/components/Text'
import { Header } from '@/components/Header'
import { Button } from '@/components/Button'
import { Skeleton } from '@/components/Skeleton'
import { AppSheet } from '@/components/common/AppSheet'
import ProfileInitialLogo from '@/components/ProfileInitialLogo'
import { FingerprintCard } from '@/components/biometric/FingerprintCard'
import { useAppTheme } from '@/theme/context'
import { goBack, navigate } from '@/navigators/navigationUtilities'
import { api } from '@/services/Api'
import { ThemedStyle } from '@/theme/types'
import { useFeature, usePermission } from '@/utils/permissions'
import { formatPhone } from '@/utils/Helper'
import { UpsellCard } from '@/components/premium/UpsellCard'
import { atDayTime, formatShift, formatTimeOfDay, isoDay, isoMonth, WEEKDAYS_SHORT } from '@/utils/time'
import { shiftStatusLabel, StaffAttendanceStatus, StaffShiftCheckIn, StaffShiftStatus } from '@/utils/staffShift'
import { shareInvite } from './StaffFormScreen'

type Day = {
  date: string
  status: 'in' | 'out' | 'absent' | 'off' | 'pending'
  late: boolean
  punches: number
  firstIn: string | null
  attendanceStatus: StaffAttendanceStatus
  shifts: StaffShiftCheckIn[]
}
type Summary = { present: number; late: number; absent: number; off: number; partial: number; workedMinutes: number }

const monthLabel = (month: string) =>
  new Date(`${month}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })

const shiftMonth = (month: string, by: number) => {
  const d = new Date(`${month}-01T00:00:00`)
  d.setMonth(d.getMonth() + by)
  return isoMonth(d)
}

const StaffProfileScreen = () => {
  const { theme: { colors, spacing }, themed } = useAppTheme()
  const { staffId, enrollFingerprint } = useRoute<any>().params ?? {}
  const canManage = usePermission('staff.manage')
  // Punches and the attendance calendar come with the reader (Max); Pro has staff logins only.
  const tracksAttendance = useFeature('biometric')
  const canPunch = usePermission('attendance.manage')
  const [person, setPerson] = useState<any | null>(null)
  const [month, setMonth] = useState(isoMonth())
  const [days, setDays] = useState<Day[] | null>(null)
  const [summary, setSummary] = useState<Summary | null>(null)
  const [selected, setSelected] = useState(isoDay())
  const [dayShifts, setDayShifts] = useState<StaffShiftCheckIn[]>([])
  const [punches, setPunches] = useState<any[]>([])
  const [punchSheet, setPunchSheet] = useState<{ punch?: any } | null>(null)
  const [punchTime, setPunchTime] = useState(new Date())
  const [pickingTime, setPickingTime] = useState(false)
  const [savingPunch, setSavingPunch] = useState(false)

  const loadPerson = useCallback(async () => {
    const info = await api.getStaff(staffId)
    if (info.kind === 'ok') setPerson(info.data)
  }, [staffId])

  const loadMonth = useCallback(async () => {
    if (!tracksAttendance) return
    setDays(null)
    const response = await api.staffMonth(staffId, month)
    if (response.kind === 'ok') {
      setDays(response.data?.days ?? [])
      setSummary(response.data?.summary ?? null)
    } else setDays([])
  }, [staffId, month, tracksAttendance])

  const loadDay = useCallback(async (date: string) => {
    if (!tracksAttendance) return
    const response = await api.staffAttendance(staffId, date)
    if (response.kind === 'ok') {
      setPunches((response.data?.punches ?? []).filter((row: any) => !row.voidedAt))
      setDayShifts(response.data?.shifts ?? [])
    }
  }, [staffId, tracksAttendance])

  useEffect(() => {
    if (!selected.startsWith(month)) setSelected(month === isoMonth() ? isoDay() : `${month}-01`)
  }, [month, selected])

  useFocusEffect(useCallback(() => { loadPerson() }, [loadPerson]))
  useFocusEffect(useCallback(() => { loadMonth() }, [loadMonth]))
  useFocusEffect(useCallback(() => { loadDay(selected) }, [loadDay, selected]))

  const refreshAttendance = () => { loadDay(selected); loadMonth() }

  const openRecord = () => {
    setPunchTime(selected === isoDay() ? new Date() : atDayTime(selected, new Date()))
    setPunchSheet({})
  }

  const openEdit = (punch: any) => {
    setPunchTime(new Date(punch.punchedAt))
    setPunchSheet({ punch })
  }

  const closePunchSheet = () => { if (!savingPunch) setPunchSheet(null) }

  const savePunch = async () => {
    const stamped = atDayTime(selected, punchTime)
    if (stamped.getTime() > Date.now() + 60_000) {
      Toast.show({ type: 'error', text1: "Can't record a future time" })
      return
    }
    setSavingPunch(true)
    const response = punchSheet?.punch
      ? await api.updateStaffPunch(punchSheet.punch._id, { punchedAt: stamped.toISOString() })
      : await api.addStaffPunch(staffId, { punchedAt: stamped.toISOString() })
    setSavingPunch(false)
    if (response.kind !== 'ok') return
    setPunchSheet(null)
    refreshAttendance()
  }

  const deletePunch = async (id: string) => {
    const response = await api.voidStaffPunch(id)
    if (response.kind === 'ok') refreshAttendance()
  }

  const invite = async () => {
    const response = await api.staffInvite(staffId)
    if (response.kind === 'ok') shareInvite(response.data)
  }

  if (!person) {
    return (
      <Screen preset="fixed" safeAreaEdges={['bottom']}>
        <Header title="Staff" leftIcon="caretLeft" onLeftPress={goBack} backgroundColor={colors.surface} safeAreaTop />
        <View style={{ padding: spacing.md, gap: spacing.md }}>
          <Skeleton width="100%" height={120} borderRadius={16} />
          <Skeleton width="100%" height={260} borderRadius={16} />
        </View>
      </Screen>
    )
  }

  const firstDay = new Date(`${month}-01T00:00:00`).getDay()
  const monthStart = new Date(`${month}-01T00:00:00`)
  const daysInMonth = new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 0).getDate()
  const byDate = new Map((days ?? []).map((d) => [d.date, d]))
  const isCurrentMonth = month === isoMonth()
  // The day dot follows CoreWave's day status; a partly worked day (some shifts missed) reads as late/amber.
  const dayColor = (day: Day) =>
    day.attendanceStatus === 'week_off' ? colors.palette.slate300
      : day.attendanceStatus === 'absent' ? colors.error
        : day.attendanceStatus === 'none' ? 'transparent'
          : day.attendanceStatus === 'late' || day.attendanceStatus === 'partial' ? colors.warning
            : colors.success
  const shiftColor = (status: StaffShiftStatus) =>
    status === 'present' ? colors.success : status === 'late' ? colors.warning : status === 'absent' ? colors.error : colors.border
  const dayTitle = selected === isoDay()
    ? 'Today'
    : new Date(`${selected}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })

  return (
    <Screen preset="fixed" contentContainerStyle={{ flex: 1 }} safeAreaEdges={['bottom']}>
      <Header
        title="Staff"
        leftIcon="caretLeft"
        onLeftPress={goBack}
        RightActionComponent={canManage ? (
          <Pressable style={{ paddingHorizontal: spacing.md }} onPress={() => navigate('Staff Member', { staff: person })}>
            <SquarePen size={20} color={colors.text} />
          </Pressable>
        ) : undefined}
        backgroundColor={colors.surface}
        safeAreaTop
      />
      <ScrollView contentContainerStyle={{ padding: spacing.md, paddingBottom: spacing.xxl, gap: spacing.md }}>
        <View style={themed($card)}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <ProfileInitialLogo name={person.name} size={56} sideMargin={false} />
            <View style={{ flex: 1 }}>
              <Text weight="bold" size="md" text={person.name} />
              <Text size="xs" style={{ color: colors.primary }} text={person.roleName} />
              <Text size="xxs" style={{ color: colors.textDim }} text={person.active ? formatPhone(person.phone) : `${formatPhone(person.phone)} · Login off`} />
            </View>
          </View>
          <View style={themed($metaRow)}>
            <Text size="xxs" style={{ color: colors.textDim }} text="SHIFTS" />
            <Text size="xs" text={(person.shifts ?? []).map(formatShift).join(', ') || 'No shift'} />
          </View>
          <View style={themed($metaRow)}>
            <Text size="xxs" style={{ color: colors.textDim }} text="WEEK OFF" />
            <Text size="xs" text={(person.weekOffs ?? []).map((d: number) => WEEKDAYS_SHORT[d]).join(', ') || 'None'} />
          </View>
          <View style={{ flexDirection: 'row', gap: spacing.xs, marginTop: spacing.sm }}>
            <Pressable style={themed($action)} onPress={() => Linking.openURL(`tel:${person.phone}`)}>
              <Phone size={15} color={colors.primary} />
              <Text size="xs" weight="semiBold" style={{ color: colors.primary }} text="Call" />
            </Pressable>
            {canManage && (
              <Pressable style={themed($action)} onPress={invite}>
                <Send size={15} color={colors.primary} />
                <Text size="xs" weight="semiBold" style={{ color: colors.primary }} text="Send app link" />
              </Pressable>
            )}
          </View>
        </View>

        <FingerprintCard kind="staff" id={staffId} canEdit={canManage} autoStart={!!enrollFingerprint} />

        {tracksAttendance ? (
          <>
            <View style={themed($card)}>
              <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm }}>
                <Pressable hitSlop={10} onPress={() => setMonth((m) => shiftMonth(m, -1))}>
                  <ChevronLeft size={20} color={colors.text} />
                </Pressable>
                <Text weight="semiBold" style={{ flex: 1, textAlign: 'center' }} text={monthLabel(month)} />
                <Pressable hitSlop={10} disabled={isCurrentMonth} onPress={() => setMonth((m) => shiftMonth(m, 1))}>
                  <ChevronRight size={20} color={isCurrentMonth ? colors.border : colors.text} />
                </Pressable>
              </View>
              {summary && (
                <View style={{ flexDirection: 'row', marginBottom: spacing.sm }}>
                  {[
                    { label: 'Present', value: summary.present, color: colors.success },
                    { label: 'Late', value: summary.late, color: colors.warning },
                    { label: 'Absent', value: summary.absent, color: colors.error },
                    { label: 'Partial', value: summary.partial, color: colors.warning },
                    { label: 'Off', value: summary.off, color: colors.textDim },
                    { label: 'Hours', value: String(Math.round((summary.workedMinutes / 60) * 10) / 10), color: colors.text },
                  ].map((item) => (
                    <View key={item.label} style={{ flex: 1, alignItems: 'center' }}>
                      <Text weight="bold" style={{ color: item.color }} text={String(item.value)} />
                      <Text size="xxs" style={{ color: colors.textDim }} text={item.label} />
                    </View>
                  ))}
                </View>
              )}
              <View style={$week}>
                {WEEKDAYS_SHORT.map((d) => (
                  <Text key={d} size="xxs" style={{ width: `${100 / 7}%`, textAlign: 'center', color: colors.textDim }} text={d[0]} />
                ))}
              </View>
              {days === null ? (
                <Skeleton width="100%" height={180} borderRadius={12} />
              ) : (
                <View style={$week}>
                  {Array.from({ length: firstDay }).map((_, i) => <View key={`pad${i}`} style={$cell} />)}
                  {Array.from({ length: daysInMonth }).map((_, i) => {
                    const date = `${month}-${String(i + 1).padStart(2, '0')}`
                    const day = byDate.get(date)
                    const fill = day ? dayColor(day) : 'transparent'
                    return (
                      <Pressable key={date} style={$cell} disabled={!day} onPress={() => setSelected(date)}>
                        <View style={[
                          themed($dot),
                          { backgroundColor: fill },
                          selected === date && { borderWidth: 2, borderColor: colors.primary },
                        ]}>
                          <Text size="xxs" weight="semiBold" style={{ color: fill === 'transparent' ? (selected === date ? colors.primary : colors.textDim) : colors.white }} text={String(i + 1)} />
                        </View>
                        {/* One small dot per shift, so a two-shift day shows both. */}
                        <View style={{ flexDirection: 'row', gap: 2, height: 5, marginTop: 2 }}>
                          {(day?.shifts ?? []).map((shift) => (
                            <View key={shift.start} style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: shiftColor(shift.status) }} />
                          ))}
                        </View>
                      </Pressable>
                    )
                  })}
                </View>
              )}
              <View style={{ marginTop: spacing.md }}>
                <Text weight="semiBold" text={dayTitle} />
                {dayShifts.length === 0 && punches.length === 0 ? (
                  <Text size="xs" style={{ color: colors.textDim, marginTop: 4 }} text="No punches this day." />
                ) : null}
                {dayShifts.map((shift) => (
                  <View key={`${shift.start}-${shift.end}`} style={themed($punch)}>
                    <Text size="xs" text={formatShift(shift)} />
                    <Text size="xs" weight="semiBold" style={{ color: shiftColor(shift.status) }} text={shiftStatusLabel(shift)} />
                  </View>
                ))}
                {punches.map((item) => (
                  <View key={item._id} style={themed($punch)}>
                    <Pressable style={{ flex: 1 }} onPress={canPunch ? () => openEdit(item) : undefined}>
                      <Text size="xs" text={formatTimeOfDay(item.punchedAt)} />
                      <Text size="xxs" style={{ color: colors.textDim }} text={item.source === 'device' ? 'Reader' : 'Manual'} />
                    </Pressable>
                    {canPunch ? (
                      <Pressable hitSlop={8} onPress={() => deletePunch(item._id)}>
                        <Text size="xs" style={{ color: colors.error }} text="Delete" />
                      </Pressable>
                    ) : null}
                  </View>
                ))}
                {canPunch ? <Button title="Record punch" variant="outline" onPress={openRecord} style={{ marginTop: spacing.sm }} /> : null}
              </View>
            </View>
          </>
        ) : (
          <UpsellCard
            place="staff_attendance"
            feature="biometric"
            title="Track staff attendance"
            body="With Max, staff punch in at the fingerprint reader and you see who came late or didn't come in."
          />
        )}
      </ScrollView>

      <AppSheet visible={!!punchSheet} onClose={closePunchSheet} dismissible={!savingPunch && !pickingTime}>
        <Text weight="semiBold" size="lg" text={punchSheet?.punch ? 'Edit punch' : 'Record punch'} />
        <Text size="xs" style={{ color: colors.textDim, marginTop: 4, marginBottom: spacing.md }} text={dayTitle} />
        <Pressable style={themed($timeRow)} onPress={() => setPickingTime(true)}>
          <Clock size={16} color={colors.textDim} />
          <Text weight="semiBold" text={formatTimeOfDay(punchTime)} />
        </Pressable>
        <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md }}>
          <Button title="Cancel" variant="tonal" style={{ flex: 1 }} onPress={closePunchSheet} disabled={savingPunch} />
          <Button title="Save" style={{ flex: 1 }} onPress={savePunch} loading={savingPunch} />
        </View>
      </AppSheet>
      <DateTimePickerModal
        isVisible={pickingTime}
        mode="time"
        is24Hour={false}
        locale="en_US"
        date={punchTime}
        maximumDate={selected === isoDay() ? new Date() : undefined}
        onConfirm={(date) => { setPunchTime(date); setPickingTime(false) }}
        onCancel={() => setPickingTime(false)}
      />
    </Screen>
  )
}

export default StaffProfileScreen

const $card: ThemedStyle<ViewStyle> = ({ colors, spacing }) => ({
  backgroundColor: colors.surface,
  borderRadius: 16,
  borderWidth: 1,
  borderColor: colors.border,
  padding: spacing.md,
})

const $metaRow: ThemedStyle<ViewStyle> = ({ spacing }) => ({ marginTop: spacing.sm, gap: 2 })

const $action: ThemedStyle<ViewStyle> = ({ colors, spacing }) => ({
  flexDirection: 'row',
  alignItems: 'center',
  gap: 6,
  paddingVertical: 8,
  paddingHorizontal: spacing.sm,
  borderRadius: 999,
  backgroundColor: colors.primaryBackground,
})

const $punch: ThemedStyle<ViewStyle> = ({ colors, spacing }) => ({
  flexDirection: 'row',
  justifyContent: 'space-between',
  alignItems: 'center',
  paddingVertical: spacing.xs,
  borderBottomWidth: 1,
  borderBottomColor: colors.border,
})

const $timeRow: ThemedStyle<ViewStyle> = ({ colors, spacing }) => ({
  flexDirection: 'row',
  alignItems: 'center',
  gap: spacing.sm,
  paddingVertical: spacing.sm,
  paddingHorizontal: spacing.md,
  borderRadius: 12,
  borderWidth: 1,
  borderColor: colors.border,
  backgroundColor: colors.background,
})

const $week: ViewStyle = { flexDirection: 'row', flexWrap: 'wrap' }
const $cell: ViewStyle = { width: `${100 / 7}%`, alignItems: 'center', paddingVertical: 4 }
const $dot: ThemedStyle<ViewStyle> = () => ({
  width: 30,
  height: 30,
  borderRadius: 15,
  alignItems: 'center',
  justifyContent: 'center',
})
