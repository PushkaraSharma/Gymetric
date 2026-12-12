import { FlatList, Pressable, View, ViewStyle, TextStyle, RefreshControl, TouchableOpacity } from 'react-native'
import React, { useCallback, useDeferredValue, useMemo, useRef, useState } from 'react'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Text } from '@/components/Text'
import { ThemedStyle } from '@/theme/types'
import { ArrowDownUp, Plus, SlidersHorizontal, Users } from 'lucide-react-native'
import { useAppTheme } from '@/theme/context'
import { useAppSelector } from '@/redux/Hooks'
import { selectAllClients } from '@/redux/state/GymStates'
import { api } from '@/services/Api'
import { navigate } from '@/navigators/navigationUtilities'
import { useFocusEffect, useNavigation } from '@react-navigation/native'
import { addDays } from 'date-fns'
import { Skeleton } from '@/components/Skeleton'
import { ClientSearchBar } from '@/components/clients/ClientSearchBar'
import { ClientFilterChips } from '@/components/clients/ClientFilterChips'
import { ClientListCard } from '@/components/clients/ClientListCard'
import { Button } from '@/components/Button'
import {
  STATUS_FILTER_IDS,
  StatusFilterId,
  SortKey,
  GenderFilter,
  computeFilterCounts,
  matchesStatusFilter,
  matchesGenderFilter,
  matchesPlanFilter,
  sortClients,
  attentionFor,
  Attention,
} from '@/utils/clientFilters'
import { usePermissions } from '@/utils/permissions'
import { MembersSortSheet, MembersSortSheetRef } from '@/components/clients/MembersSortSheet'
import { MembersFilterSheet, MembersFilterSheetRef } from '@/components/clients/MembersFilterSheet'

type Row =
  | { kind: 'header'; title: string; attention?: boolean }
  | { kind: 'client'; client: any; attention?: Attention }

const ClientsList = ({ route }: any) => {
  const { themed, theme: { colors, spacing } } = useAppTheme()
  const navigation = useNavigation<any>()
  const clients = useAppSelector(selectAllClients)
  const sortSheetRef = useRef<MembersSortSheetRef>(null)
  const filterSheetRef = useRef<MembersFilterSheetRef>(null)
  const can = usePermissions()

  const [searchText, setSearchText] = useState('')
  // The box updates on every keystroke; filtering hundreds of clients waits until typing pauses.
  const search = useDeferredValue(searchText.trim().toLowerCase())
  const selectedFilter = (route?.params?.filter ?? 'All Clients') as StatusFilterId
  const [sortKey, setSortKey] = useState<SortKey>('name_asc')
  const [selectedPlans, setSelectedPlans] = useState<string[]>([])
  const [genderFilter, setGenderFilter] = useState<GenderFilter>('All')
  const [isLoading, setIsLoading] = useState(!clients?.length)
  const [refreshing, setRefreshing] = useState(false)

  const handleSelectFilter = useCallback((id: string) => {
    navigation.setParams({ filter: id })
  }, [navigation])

  const getClients = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true)
    else if (!clients?.length) setIsLoading(true)

    try {
      await api.allClients()
    } finally {
      setRefreshing(false)
      setIsLoading(false)
    }
  }, [clients?.length])

  React.useEffect(() => {
    if (clients?.length) setIsLoading(false)
  }, [clients?.length])

  useFocusEffect(useCallback(() => {
    getClients(false)
  }, [getClients]))

  const filterCounts = useMemo(() => {
    if (!clients?.length) return {}
    return computeFilterCounts(clients)
  }, [clients])

  const filters = useMemo(() =>
    STATUS_FILTER_IDS.map(id => ({ id, label: id, count: filterCounts[id] })),
    [filterCounts]
  )

  const planOptions = useMemo(() => {
    if (!clients?.length) return []
    const names = new Set<string>()
    clients.forEach((c: any) => {
      const plan = c.activeMembership?.planName
      if (plan) names.add(plan)
    })
    return [...names].sort((a, b) => a.localeCompare(b))
  }, [clients])

  const activeFilterCount =
    (genderFilter !== 'All' ? 1 : 0) + (selectedPlans.length > 0 ? 1 : 0)

  const filteredClients = useMemo(() => {
    if (!clients?.length) return []
    const now = new Date()
    const sevenDaysFromNow = addDays(now, 7)
    let list = search
      ? clients.filter((c: any) => c.name?.toLowerCase().includes(search) || c.phoneNumber?.includes(search))
      : clients

    list = list.filter(
      (c: any) =>
        matchesStatusFilter(c, selectedFilter, now, sevenDaysFromNow) &&
        matchesGenderFilter(c, genderFilter) &&
        matchesPlanFilter(c, selectedPlans),
    )

    return sortClients(list, sortKey)
  }, [clients, selectedFilter, search, sortKey, genderFilter, selectedPlans])

  // On the plain "All Clients" view, clients who need the owner today come first.
  const rows = useMemo<Row[]>(() => {
    const all: Row[] = filteredClients.map((client: any) => ({ kind: 'client', client }))
    if (selectedFilter !== 'All Clients' || search) return all
    const now = new Date()
    const urgent: (Row & { kind: 'client' })[] = []
    const rest: Row[] = []
    filteredClients.forEach((client: any) => {
      const attention = attentionFor(client, now)
      if (attention) urgent.push({ kind: 'client', client, attention })
      else rest.push({ kind: 'client', client })
    })
    if (!urgent.length) return all
    urgent.sort((a, b) => a.attention!.rank - b.attention!.rank)
    return [
      { kind: 'header', title: `Needs attention · ${urgent.length}`, attention: true },
      ...urgent,
      ...(rest.length ? [{ kind: 'header', title: `Everyone else · ${rest.length}` } as Row, ...rest] : []),
    ]
  }, [filteredClients, selectedFilter, search])

  const openClient = useCallback((client: any) => navigate('Client Profile', { data: client }), [])
  const runAction = useCallback((client: any, kind: string) => {
    if (kind === 'renew') navigate('Renew Membership', { client })
    // Collect opens on the client's profile, so the owner sees the dues and payments behind it.
    else navigate('Client Profile', { data: client, openCollect: true })
  }, [])

  const renderRow = useCallback(({ item: row, index }: { item: Row; index: number }) => {
    const actionFor = (client: any, attention?: Attention) => {
      if (attention?.action === 'renew' && can('clients.renew')) return { label: 'Renew', kind: 'renew' }
      if (attention?.action === 'collect' && can('clients.collect') && client.role !== 'dependent') return { label: 'Collect', kind: 'collect' }
      return undefined
    }
    return row.kind === 'header' ? (
    <Text size="xs" weight="semiBold" style={[themed($sectionLabel), { color: row.attention ? colors.warning : colors.textDim }]}>
      {row.title}
    </Text>
  ) : (
    <ClientListCard
      client={row.client}
      first={index === 0 || rows[index - 1].kind === 'header'}
      last={index === rows.length - 1 || rows[index + 1].kind === 'header'}
      onPress={openClient}
      note={row.attention ? { text: row.attention.text, tone: row.attention.tone } : undefined}
      action={actionFor(row.client, row.attention)}
      onAction={runAction}
    />
  )
  }, [rows, themed, colors, openClient, runAction, can])

  const listHeader = useMemo(() => (
    <View style={themed($stickyHeader)}>
      <ClientSearchBar value={searchText} onChangeText={setSearchText} />
      <ClientFilterChips filters={filters} selected={selectedFilter} onSelect={handleSelectFilter} />
    </View>
  ), [themed, searchText, filters, selectedFilter, handleSelectFilter])

  const applyFilters = (plans: string[], gender: GenderFilter) => {
    setSelectedPlans(plans)
    setGenderFilter(gender)
  }

  return (
    <SafeAreaView style={themed($container)} edges={['top']}>
      <View style={themed($header)}>
        <View style={$headerRow}>
          <Text style={themed($pageTitle)}>Clients</Text>
          <View style={$headerActions}>
            <TouchableOpacity
              onPress={() => sortSheetRef.current?.present()}
              style={themed($iconBtn)}
              hitSlop={8}
              accessibilityLabel="Sort members"
            >
              <ArrowDownUp size={22} color={colors.text} />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => filterSheetRef.current?.present()}
              style={themed($iconBtn)}
              hitSlop={8}
              accessibilityLabel="Filter members"
            >
              <SlidersHorizontal size={22} color={colors.text} />
              {activeFilterCount > 0 && (
                <View style={[$filterBadge, { backgroundColor: colors.primary }]}>
                  <Text size="xxs" weight="bold" style={{ color: colors.white, fontSize: 10 }}>
                    {activeFilterCount}
                  </Text>
                </View>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>

      <View style={{ paddingHorizontal: spacing.md, flex: 1 }}>
        {isLoading && !clients?.length ? (
          <View style={{ flex: 1, marginTop: spacing.md }}>
            <View style={themed($stickyHeader)}>
              <ClientSearchBar value={searchText} onChangeText={setSearchText} />
              <ClientFilterChips filters={filters} selected={selectedFilter} onSelect={handleSelectFilter} />
            </View>
            {[1, 2, 3, 4, 5].map(i => (
              <Skeleton key={i} width="100%" height={80} borderRadius={20} style={{ marginBottom: spacing.sm }} />
            ))}
          </View>
        ) : (
          <FlatList
            style={{ flex: 1 }}
            data={rows}
            keyExtractor={(row) => row.kind === 'header' ? `header:${row.attention ? 'attention' : 'rest'}` : row.client._id}
            renderItem={renderRow}
            initialNumToRender={12}
            windowSize={7}
            contentContainerStyle={{ paddingBottom: 120 }}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            nestedScrollEnabled
            stickyHeaderIndices={[0]}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={() => getClients(true)} tintColor={colors.primary} colors={[colors.primary]} />
            }
            ListHeaderComponent={listHeader}
            ListHeaderComponentStyle={{ backgroundColor: colors.background }}
            ListEmptyComponent={
              <View style={themed($empty)}>
                <View style={[themed($emptyIcon), { backgroundColor: colors.primaryBackground }]}>
                  <Users size={32} color={colors.primary} />
                </View>
                <Text weight="semiBold" size="md">No clients found</Text>
                <Text size="sm" style={{ color: colors.textDim, textAlign: 'center', marginTop: 4 }}>
                  {searchText ? 'Try a different search term' : selectedFilter !== 'All Clients' || activeFilterCount > 0 ? 'No clients match this filter' : 'Add your first client to get started'}
                </Text>
                {!searchText && selectedFilter === 'All Clients' && activeFilterCount === 0 && can('clients.create') && (
                  <Button title="Add Client" onPress={() => navigate('Add Client')} style={{ marginTop: spacing.lg, minWidth: 160 }} />
                )}
              </View>
            }
          />
        )}
      </View>

      {can('clients.create') ? (
        <Pressable style={themed($fab)} onPress={() => navigate('Add Client')} accessibilityLabel="Add client">
          <Plus size={26} color={colors.background} />
        </Pressable>
      ) : null}

      <MembersSortSheet ref={sortSheetRef} sortKey={sortKey} onSelect={setSortKey} />
      <MembersFilterSheet
        ref={filterSheetRef}
        planOptions={planOptions}
        selectedPlans={selectedPlans}
        gender={genderFilter}
        onApply={applyFilters}
      />
    </SafeAreaView>
  )
}

export default ClientsList

const $container: ThemedStyle<ViewStyle> = ({ colors }) => ({
  flex: 1,
  backgroundColor: colors.background,
})

const $header: ThemedStyle<ViewStyle> = ({ spacing }) => ({
  paddingHorizontal: spacing.md,
  paddingTop: spacing.sm,
  paddingBottom: spacing.xs,
})

const $headerRow: ViewStyle = {
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'space-between',
}

const $headerActions: ViewStyle = {
  flexDirection: 'row',
  alignItems: 'center',
  gap: 4,
}

const $iconBtn: ThemedStyle<ViewStyle> = () => ({
  width: 40,
  height: 40,
  borderRadius: 20,
  alignItems: 'center',
  justifyContent: 'center',
})

const $filterBadge: ViewStyle = {
  position: 'absolute',
  top: 4,
  right: 4,
  width: 16,
  height: 16,
  borderRadius: 8,
  alignItems: 'center',
  justifyContent: 'center',
  paddingHorizontal: 4,
}

const $stickyHeader: ThemedStyle<ViewStyle> = ({ colors, spacing }) => ({
  backgroundColor: colors.background,
  paddingTop: spacing.sm,
  paddingBottom: spacing.sm,
  zIndex: 2,
})

const $sectionLabel: ThemedStyle<TextStyle> = ({ spacing }) => ({
  textTransform: 'uppercase',
  letterSpacing: 0.6,
  marginTop: spacing.xs,
  marginBottom: spacing.xs,
  marginLeft: 4,
})

const $pageTitle: ThemedStyle<TextStyle> = ({ typography, colors }) => ({
  fontWeight: typography.bold,
  fontSize: 32,
  color: colors.text,
  lineHeight: 40,
})

const $fab: ThemedStyle<ViewStyle> = ({ colors }) => ({
  position: 'absolute',
  bottom: 24,
  right: 24,
  width: 60,
  height: 60,
  borderRadius: 30,
  backgroundColor: colors.primary,
  alignItems: 'center',
  justifyContent: 'center',
  shadowColor: colors.primary,
  shadowOffset: { width: 0, height: 8 },
  shadowOpacity: 0.35,
  shadowRadius: 12,
  elevation: 8,
})

const $empty: ThemedStyle<ViewStyle> = ({ spacing }) => ({
  alignItems: 'center',
  marginTop: 60,
  paddingHorizontal: spacing.xl,
})

const $emptyIcon: ThemedStyle<ViewStyle> = () => ({
  width: 72,
  height: 72,
  borderRadius: 36,
  alignItems: 'center',
  justifyContent: 'center',
  marginBottom: 16,
})
