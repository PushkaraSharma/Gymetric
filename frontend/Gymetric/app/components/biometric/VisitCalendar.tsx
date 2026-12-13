import React, { useCallback, useEffect, useState } from 'react'
import { Pressable, View, ViewStyle } from 'react-native'
import { ChevronLeft, ChevronRight } from 'lucide-react-native'
import { Text } from '@/components/Text'
import { Skeleton } from '@/components/Skeleton'
import { useAppTheme } from '@/theme/context'
import { api } from '@/services/Api'
import { ThemedStyle } from '@/theme/types'
import { formatTimeOfDay, isoDay, isoMonth, WEEKDAYS_SHORT } from '@/utils/time'

type Visits = {
  month: string
  visits: number
  lastVisitAt: string | null
  days: { date: string; firstIn: string; punches: number; punchTimes?: string[] }[]
  refused: { punchedAt: string; reason: string | null }[]
}

const monthLabel = (month: string) =>
  new Date(`${month}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })

const shiftMonth = (month: string, by: number) => {
  const d = new Date(`${month}-01T00:00:00`)
  d.setMonth(d.getMonth() + by)
  return isoMonth(d)
}

// Month calendar of a client's door entries, drawn like the staff attendance calendar.
export function VisitCalendar({ id, refreshKey }: { id: string; refreshKey?: unknown }) {
  const { themed, theme: { colors, spacing } } = useAppTheme()
  const [month, setMonth] = useState(isoMonth())
  const [data, setData] = useState<Visits | null>(null)
  const [failed, setFailed] = useState(false)
  const [selected, setSelected] = useState<string | null>(null)
  // Clients who have never been to the door (or a reader that's off) get no empty calendar.
  const [used, setUsed] = useState<boolean | null>(null)

  const load = useCallback(async () => {
    setData(null)
    setFailed(false)
    setSelected(null)
    const response = await api.memberVisits(id, month)
    if (response.kind === 'ok') {
      setData(response.data)
      if (response.data?.lastVisitAt || response.data?.refused?.length) setUsed(true)
      else setUsed((was) => was ?? false)
    } else setFailed(true)
  }, [id, month])

  useEffect(() => { load() }, [load, refreshKey])

  const isCurrentMonth = month === isoMonth()
  const monthStart = new Date(`${month}-01T00:00:00`)
  const firstDay = monthStart.getDay()
  const daysInMonth = new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 0).getDate()
  const visitByDate = new Map((data?.days ?? []).map((d) => [d.date, d]))
  const refusedByDate = new Map<string, Visits['refused']>()
  for (const r of data?.refused ?? []) {
    const date = isoDay(new Date(r.punchedAt))
    refusedByDate.set(date, [...(refusedByDate.get(date) ?? []), r])
  }
  const pickedVisit = selected ? visitByDate.get(selected) : undefined
  const pickedRefused = selected ? refusedByDate.get(selected) ?? [] : []
  const times = pickedVisit ? (pickedVisit.punchTimes?.length ? pickedVisit.punchTimes : [pickedVisit.firstIn]) : []

  if (!used && !failed) return null

  return (
    <View style={themed($card)}>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm }}>
        <Pressable hitSlop={10} onPress={() => setMonth((m) => shiftMonth(m, -1))} accessibilityLabel="Previous month">
          <ChevronLeft size={20} color={colors.text} />
        </Pressable>
        <Text weight="semiBold" style={{ flex: 1, textAlign: 'center' }} text={monthLabel(month)} />
        <Pressable hitSlop={10} disabled={isCurrentMonth} onPress={() => setMonth((m) => shiftMonth(m, 1))} accessibilityLabel="Next month">
          <ChevronRight size={20} color={isCurrentMonth ? colors.border : colors.text} />
        </Pressable>
      </View>
      <View style={{ flexDirection: 'row', marginBottom: spacing.sm }}>
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text weight="bold" style={{ color: colors.success }} text={data ? String(data.visits) : '-'} />
          <Text size="xxs" style={{ color: colors.textDim }} text="Visits this month" />
        </View>
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text weight="bold" text={data?.lastVisitAt ? new Date(data.lastVisitAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '-'} />
          <Text size="xxs" style={{ color: colors.textDim }} text="Last visit" />
        </View>
      </View>
      <View style={$week}>
        {WEEKDAYS_SHORT.map((d) => (
          <Text key={d} size="xxs" style={{ width: `${100 / 7}%`, textAlign: 'center', color: colors.textDim }} text={d[0]} />
        ))}
      </View>
      {failed ? (
        <Pressable onPress={load} style={{ paddingVertical: spacing.md, alignItems: 'center' }}>
          <Text size="xs" style={{ color: colors.textDim }} text="Could not load visits. Tap to retry." />
        </Pressable>
      ) : data === null ? (
        <Skeleton width="100%" height={180} borderRadius={12} />
      ) : (
        <View style={$week}>
          {Array.from({ length: firstDay }).map((_, i) => <View key={`pad${i}`} style={$cell} />)}
          {Array.from({ length: daysInMonth }).map((_, i) => {
            const date = `${month}-${String(i + 1).padStart(2, '0')}`
            const visited = visitByDate.has(date)
            const refused = refusedByDate.has(date)
            // Green for a visit, a red ring for a day with only refused attempts.
            const fill = visited ? colors.success : 'transparent'
            return (
              <Pressable key={date} style={$cell} disabled={!visited && !refused} onPress={() => setSelected((s) => (s === date ? null : date))}>
                <View style={[themed($dot), { backgroundColor: fill }, !visited && refused && { borderWidth: 1.5, borderColor: colors.error }, selected === date && { borderWidth: 2, borderColor: colors.text }]}>
                  <Text size="xxs" weight="semiBold" style={{ color: visited ? colors.white : colors.textDim }} text={String(i + 1)} />
                </View>
              </Pressable>
            )
          })}
        </View>
      )}
      {selected ? (
        <View style={{ marginTop: spacing.sm }}>
          <Text size="xs" weight="semiBold" text={new Date(`${selected}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })} />
          {times.map((t) => (
            <View key={t} style={themed($row)}>
              <Text size="xs" text="Entry" />
              <Text size="xs" weight="semiBold" style={{ color: colors.success }} text={formatTimeOfDay(t)} />
            </View>
          ))}
          {pickedRefused.map((r) => (
            <View key={r.punchedAt} style={themed($row)}>
              <Text size="xs" style={{ flex: 1 }} text={`Refused: ${r.reason ?? 'Not allowed'}`} />
              <Text size="xs" weight="semiBold" style={{ color: colors.error }} text={formatTimeOfDay(r.punchedAt)} />
            </View>
          ))}
        </View>
      ) : null}
    </View>
  )
}

const $card: ThemedStyle<ViewStyle> = ({ colors, spacing }) => ({
  backgroundColor: colors.surface,
  borderRadius: 16,
  borderWidth: 1,
  borderColor: colors.border,
  padding: spacing.md,
})
const $row: ThemedStyle<ViewStyle> = ({ colors, spacing }) => ({
  flexDirection: 'row',
  justifyContent: 'space-between',
  alignItems: 'center',
  gap: spacing.sm,
  paddingVertical: spacing.xs,
  borderBottomWidth: 1,
  borderBottomColor: colors.border,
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
