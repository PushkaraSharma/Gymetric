import React, { useCallback, useEffect, useRef, useState } from 'react'
import { FlatList, Pressable, View, ViewStyle, TextStyle } from 'react-native'
import { Check, ChevronDown } from 'lucide-react-native'
import { Screen } from '@/components/Screen'
import { Header } from '@/components/Header'
import { Text } from '@/components/Text'
import { AppSheet } from '@/components/common/AppSheet'
import { useAppTheme } from '@/theme/context'
import { goBack, navigate } from '@/navigators/navigationUtilities'
import { api } from '@/services/Api'
import { ClientSearchBar } from '@/components/clients/ClientSearchBar'
import { Skeleton } from '@/components/Skeleton'
import { spacing } from '@/theme/spacing'
import { ThemedStyle } from '@/theme/types'
import { formatDate } from 'date-fns'
import { Ionicons } from '@expo/vector-icons'
import { WHATSAPP_STATUS_CHIPS, WHATSAPP_TEMPLATE_CHIPS, whatsappStatusLabel, whatsappTemplateLabel } from '@/utils/whatsappLabels'

type Chip = { id: string; label: string }

export const WhatsAppMessages = () => {
  const { theme: { colors } } = useAppTheme()
  return (
    <Screen preset="fixed" contentContainerStyle={{ flex: 1 }} safeAreaEdges={['bottom']}>
      <Header title="WhatsApp Messages" showBack onBack={goBack} safeAreaTop backgroundColor={colors.background} />
      <MessageLog />
    </Screen>
  )
}

const FilterPill = ({
  title,
  value,
  options,
  onSelect,
}: {
  title: string
  value: string
  options: Chip[]
  onSelect: (id: string) => void
}) => {
  const { themed, theme: { colors, spacing } } = useAppTheme()
  const [open, setOpen] = useState(false)
  const selected = options.find((option) => option.id === value)

  return (
    <>
      <Pressable onPress={() => setOpen(true)} style={[themed($pill), { flex: 1 }]}>
        <Text size="xs" weight="semiBold" numberOfLines={1} style={{ color: colors.primary, flex: 1 }}>
          {selected?.label ?? title}
        </Text>
        <ChevronDown size={14} color={colors.primary} />
      </Pressable>
      <AppSheet visible={open} onClose={() => setOpen(false)}>
        <Text weight="bold" size="lg" style={{ marginBottom: spacing.xs }} text={title} />
        {options.map((option) => {
          const active = option.id === value
          return (
            <Pressable
              key={option.id}
              onPress={() => { onSelect(option.id); setOpen(false) }}
              style={themed($sheetRow)}
            >
              <Text weight={active ? 'semiBold' : 'normal'} style={{ flex: 1, color: active ? colors.primary : colors.text }} text={option.label} />
              {active ? <Check size={18} color={colors.primary} /> : null}
            </Pressable>
          )
        })}
      </AppSheet>
    </>
  )
}

export const MessageLog = () => {
  const { themed, theme: { colors } } = useAppTheme()
  const [summary, setSummary] = useState<any>(null)
  const [items, setItems] = useState<any[]>([])
  const [page, setPage] = useState(1)
  const [hasMore, setHasMore] = useState(false)
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [template, setTemplate] = useState('all')
  const [status, setStatus] = useState('all')
  const [initialLoading, setInitialLoading] = useState(true)
  const [filtering, setFiltering] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const isFirstLoad = useRef(true)
  const requestId = useRef(0)

  const week = summary?.last7Days
  // Same attempts the server's delivery rate counts: everything handed to WhatsApp, failed included, skipped not.
  const total = (week?.queued || 0) + (week?.sent || 0) + (week?.delivered || 0) + (week?.read || 0) + (week?.failed || 0)
  const delivered = (week?.delivered || 0) + (week?.read || 0)
  const hasFilters = template !== 'all' || status !== 'all' || !!debouncedSearch

  const loadSummary = useCallback(async () => {
    const res = await api.getWhatsappSummary()
    if (res.kind === 'ok') setSummary(res.data)
  }, [])

  const loadLogs = useCallback(async (nextPage = 1, replace = true) => {
    const reqId = ++requestId.current
    const res = await api.getWhatsappLogs({
      page: nextPage,
      limit: 30,
      search: debouncedSearch || undefined,
      template: template === 'all' ? undefined : template,
      status: status === 'all' ? undefined : status,
    })
    // A newer request started while this one was in flight, so drop the stale result
    if (reqId !== requestId.current) return
    if (res.kind === 'ok') {
      const data = res.data as any
      setItems((prev) => replace ? (data.items || []) : [...prev, ...(data.items || [])])
      setHasMore(!!data.hasMore)
      setPage(nextPage)
    }
  }, [debouncedSearch, template, status])

  const statusColor = (st: string) => {
    switch (st) {
      case 'delivered':
      case 'read': return colors.success
      case 'failed': return colors.error
      case 'skipped': return colors.textDim
      default: return colors.primary
    }
  }

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 300)
    return () => clearTimeout(t)
  }, [search])

  useEffect(() => {
    loadSummary()
  }, [loadSummary])

  useEffect(() => {
    const run = async () => {
      if (!isFirstLoad.current) setFiltering(true)
      await loadLogs(1, true)
      isFirstLoad.current = false
      setInitialLoading(false)
      setFiltering(false)
    }
    run()
  }, [loadLogs])

  const header = (
    <View>
      {summary ? (
        <View style={themed($statsCard)}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text size="xxs" weight="semiBold" style={{ color: colors.textDim, letterSpacing: 1 }}>LAST 7 DAYS</Text>
            <Text size="xxs" weight="semiBold" style={{ color: colors.textDim }}>{week?.deliveryRate ?? 0}% delivered</Text>
          </View>
          <View style={{ flexDirection: 'row', marginTop: 6 }}>
            {[
              { label: 'Total', value: total },
              { label: 'Delivered', value: delivered },
              { label: 'Failed', value: week?.failed || 0 },
              { label: 'Skipped', value: week?.skipped || 0 },
            ].map((stat) => (
              <View key={stat.label} style={{ flex: 1, flexDirection: 'row', alignItems: 'baseline', gap: 4 }}>
                <Text weight="bold" size="md">{stat.value}</Text>
                <Text size="xxs" style={{ color: colors.textDim }}>{stat.label}</Text>
              </View>
            ))}
          </View>
        </View>
      ) : (
        <Skeleton width="100%" height={64} borderRadius={14} style={{ marginTop: spacing.sm, marginBottom: spacing.sm }} />
      )}

      <ClientSearchBar value={search} onChangeText={setSearch} placeholder="Search client or phone" />
      <View style={{ flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.sm }}>
        <FilterPill title="Type" value={template} options={WHATSAPP_TEMPLATE_CHIPS} onSelect={setTemplate} />
        <FilterPill title="Status" value={status} options={WHATSAPP_STATUS_CHIPS} onSelect={setStatus} />
      </View>
    </View>
  )

  return (
    <View style={{ flex: 1 }}>
      <FlatList
        data={initialLoading ? [] : items}
        style={{ opacity: filtering ? 0.5 : 1 }}
        keyExtractor={(item) => item._id}
        contentContainerStyle={{ paddingHorizontal: spacing.md, paddingBottom: 40 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        ListHeaderComponent={header}
        onEndReached={() => {
          if (hasMore && !loadingMore && !filtering) {
            setLoadingMore(true)
            loadLogs(page + 1, false).finally(() => setLoadingMore(false))
          }
        }}
        onEndReachedThreshold={0.4}
        ListEmptyComponent={
          initialLoading ? (
            <View style={themed($listCard)}>
              {[1, 2, 3, 4].map((i) => (
                <Skeleton key={i} width="100%" height={56} borderRadius={0} style={{ marginBottom: 0 }} />
              ))}
            </View>
          ) : (
            <View style={{ alignItems: 'center', marginTop: 48 }}>
              <Ionicons name="logo-whatsapp" size={32} color={colors.textDim} />
              <Text weight="semiBold" style={{ marginTop: 12 }}>
                {hasFilters ? 'No matching messages' : 'No messages yet'}
              </Text>
              <Text size="sm" style={{ color: colors.textDim, marginTop: 4, textAlign: 'center' }}>
                {hasFilters
                  ? 'Try a different type, status, or search.'
                  : 'Automated WhatsApp sends will show up here.'}
              </Text>
            </View>
          )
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
              <Pressable
                style={[themed($row), !first && themed($rowDivider)]}
                onPress={() => item.client?._id && navigate('Client Profile', { data: { _id: item.client._id } })}
              >
                <View style={{ flex: 1 }}>
                  <Text style={themed($title)} numberOfLines={1} text={item.client?.name || 'Unknown client'} />
                  <Text style={themed($desc)} numberOfLines={1}>
                    {whatsappTemplateLabel(item.template)} · {item.sentAt ? formatDate(item.sentAt, 'dd MMM · hh:mm a') : ''}
                  </Text>
                  {item.status === 'failed' && item.errorMessage ? (
                    <Text size="xxs" style={{ color: colors.error, marginTop: 2 }} numberOfLines={2} text={item.errorMessage} />
                  ) : null}
                </View>
                <Text style={[themed($status), { color: statusColor(item.status) }]} text={whatsappStatusLabel(item.status)} />
              </Pressable>
            </View>
          )
        }}
      />
    </View>
  )
}

export default WhatsAppMessages

const $statsCard: ThemedStyle<ViewStyle> = ({ colors, spacing }) => ({
  backgroundColor: colors.surface,
  borderRadius: 16,
  paddingHorizontal: spacing.md,
  paddingVertical: spacing.sm,
  borderWidth: 1,
  borderColor: colors.border,
  marginBottom: spacing.sm,
  marginTop: spacing.sm,
})

const $listCard: ThemedStyle<ViewStyle> = ({ colors }) => ({
  backgroundColor: colors.surface,
  borderRadius: 16,
  borderWidth: 1,
  borderColor: colors.border,
  overflow: 'hidden',
})

const $pill: ThemedStyle<ViewStyle> = ({ colors, spacing }) => ({
  flexDirection: 'row',
  alignItems: 'center',
  gap: 4,
  paddingVertical: 8,
  paddingHorizontal: spacing.sm,
  borderRadius: 14,
  backgroundColor: colors.surface,
  borderWidth: 1,
  borderColor: colors.border,
})

const $sheetRow: ThemedStyle<ViewStyle> = ({ colors }) => ({
  flexDirection: 'row',
  alignItems: 'center',
  paddingVertical: 12,
  borderBottomWidth: 1,
  borderBottomColor: colors.border,
})

const $row: ThemedStyle<ViewStyle> = ({ colors, spacing }) => ({
  flexDirection: 'row',
  alignItems: 'center',
  backgroundColor: 'transparent',
  paddingHorizontal: spacing.md,
  paddingVertical: spacing.sm,
  gap: 10,
})

const $rowDivider: ThemedStyle<ViewStyle> = ({ colors }) => ({
  borderTopWidth: 1,
  borderTopColor: colors.border,
})

const $title: ThemedStyle<TextStyle> = ({ colors, typography }) => ({
  fontWeight: typography.semiBold,
  fontSize: 14,
  lineHeight: 19,
  color: colors.text,
})

const $desc: ThemedStyle<TextStyle> = ({ colors }) => ({
  fontSize: 12,
  lineHeight: 16,
  color: colors.textDim,
  marginTop: 2,
})

const $status: ThemedStyle<TextStyle> = ({ typography }) => ({
  fontSize: 11,
  lineHeight: 16,
  fontWeight: typography.semiBold,
})
