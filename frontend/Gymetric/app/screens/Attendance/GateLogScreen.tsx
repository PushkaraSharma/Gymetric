import React, { useCallback, useMemo, useRef, useState } from 'react'
import { FlatList, View } from 'react-native'
import { Screen } from '@/components/Screen'
import { Header } from '@/components/Header'
import { Text } from '@/components/Text'
import { Skeleton } from '@/components/Skeleton'
import { GateEntryRow, type GateEntry } from '@/components/biometric/GateEntryRow'
import { PeriodPicker } from '@/components/dashboard/PeriodSheet'
import { useAppTheme } from '@/theme/context'
import { goBack, navigate } from '@/navigators/navigationUtilities'
import { api } from '@/services/Api'
import { ACTIVITY_PERIODS, PeriodId, periodBounds } from '@/utils/periodRange'

type Props = { route?: { params?: { period?: PeriodId } } }

const GateLogScreen = ({ route }: Props) => {
  const { theme: { colors, spacing } } = useAppTheme()
  const requestId = useRef(0)
  const [periodId, setPeriodId] = useState<PeriodId>(route?.params?.period ?? 'last_7_days')
  React.useEffect(() => {
    if (route?.params?.period) setPeriodId(route.params.period)
  }, [route?.params?.period])
  const [customFrom, setCustomFrom] = useState<Date>()
  const [customTo, setCustomTo] = useState<Date>()
  const [items, setItems] = useState<GateEntry[]>([])
  const [page, setPage] = useState(1)
  const [hasMore, setHasMore] = useState(false)
  const [initialLoading, setInitialLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const bounds = useMemo(() => periodBounds(periodId, customFrom, customTo), [periodId, customFrom, customTo])
  const showDate = bounds.from !== bounds.to

  const load = useCallback(async (nextPage = 1, replace = true) => {
    const reqId = ++requestId.current
    const res = await api.checkins({ from: bounds.from, to: bounds.to, page: nextPage, limit: 20 })
    if (reqId !== requestId.current) return
    if (res.kind === 'ok') {
      const data = res.data as { items?: GateEntry[]; hasMore?: boolean }
      setItems((prev) => (replace ? (data.items || []) : [...prev, ...(data.items || [])]))
      setHasMore(!!data.hasMore)
      setPage(nextPage)
    }
  }, [bounds.from, bounds.to])

  React.useEffect(() => {
    setInitialLoading(true)
    load(1, true).finally(() => setInitialLoading(false))
  }, [load])

  return (
    <Screen preset="fixed" contentContainerStyle={{ flex: 1 }} safeAreaEdges={['bottom']}>
      <Header title="Gate entries" showBack onBack={goBack} safeAreaTop backgroundColor={colors.background} />
      <View style={{ alignItems: 'flex-end', paddingHorizontal: spacing.md, paddingVertical: spacing.sm }}>
        <PeriodPicker
          options={ACTIVITY_PERIODS}
          selectedId={periodId}
          fromDate={bounds.fromDate}
          toDate={bounds.toDate}
          onSelect={setPeriodId}
          onCustomRange={(from, to) => { setCustomFrom(from); setCustomTo(to) }}
        />
      </View>
      {initialLoading ? (
        <View style={{ paddingHorizontal: spacing.md, marginTop: spacing.sm }}>
          {[1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} width="100%" height={64} borderRadius={16} style={{ marginBottom: 12 }} />
          ))}
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item._id}
          contentContainerStyle={{ paddingHorizontal: spacing.md, paddingBottom: 40, paddingTop: spacing.sm }}
          onEndReached={() => {
            if (hasMore && !loadingMore) {
              setLoadingMore(true)
              load(page + 1, false).finally(() => setLoadingMore(false))
            }
          }}
          onEndReachedThreshold={0.4}
          ListEmptyComponent={
            <View style={{ alignItems: 'center', marginTop: 48 }}>
              <Text weight="semiBold" text="No check-ins in this period" />
            </View>
          }
          renderItem={({ item, index }) => {
            const first = index === 0
            const last = index === items.length - 1
            return (
              <View style={{
                backgroundColor: colors.surface, borderColor: colors.border, borderLeftWidth: 1, borderRightWidth: 1, overflow: 'hidden',
                ...(first && { borderTopWidth: 1, borderTopLeftRadius: 16, borderTopRightRadius: 16 }),
                ...(last && { borderBottomWidth: 1, borderBottomLeftRadius: 16, borderBottomRightRadius: 16 }),
              }}>
                <GateEntryRow
                  entry={item}
                  onOpenClient={(id) => navigate('Client Profile', { data: { _id: id } })}
                  showDate={showDate}
                  grouped
                  showDivider={!first}
                />
              </View>
            )
          }}
        />
      )}
    </Screen>
  )
}

export default GateLogScreen
