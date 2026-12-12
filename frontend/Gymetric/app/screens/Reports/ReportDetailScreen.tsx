import React, { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, View, ViewStyle, TextStyle } from 'react-native'
import DateTimePickerModal from 'react-native-modal-datetime-picker'
import Toast from 'react-native-toast-message'
import { BottomSheetModal, BottomSheetView } from '@gorhom/bottom-sheet'
import { BlurBackdrop } from '@/components/common/BlurBackdrop'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { CalendarRange, EllipsisVertical, FileSpreadsheet, FileText } from 'lucide-react-native'
import { Screen } from '@/components/Screen'
import { Header } from '@/components/Header'
import { Text } from '@/components/Text'
import { Button } from '@/components/Button'
import { useAppTheme } from '@/theme/context'
import { ThemedStyle } from '@/theme/types'
import { goBack } from '@/navigators/navigationUtilities'
import { api } from '@/services/Api'
import { useAppSelector } from '@/redux/Hooks'
import { selectGymInfo } from '@/redux/state/GymStates'
import { isoDay } from '@/utils/time'
import { Report, formatCell, shareReportCsv, shareReportPdf } from '@/utils/reportExport'
import { useFeature } from '@/utils/permissions'
import { showPremium } from '@/utils/premium'
import { PlanChip } from '@/components/premium/PlanChip'
import { REPORT_KINDS, ReportKind } from './reportKinds'

const label = (date: Date) => date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
const thisMonth = () => {
  const now = new Date()
  return { from: new Date(now.getFullYear(), now.getMonth(), 1), to: new Date(now.getFullYear(), now.getMonth(), now.getDate()) }
}
const MAX_ROWS = 300

// One report for a date range (this month to start). Downloads sit behind the ⋮ menu; they are part of the paid plans.
const ReportDetailScreen = ({ route }: any) => {
  const kind: ReportKind = route.params.kind
  const title = REPORT_KINDS.find((k) => k.key === kind)?.label ?? 'Report'
  const { theme: { colors, spacing }, themed } = useAppTheme()
  const { bottom } = useSafeAreaInsets()
  const gym = useAppSelector(selectGymInfo)
  const hasReports = useFeature('reports')
  const sheetRef = useRef<BottomSheetModal>(null)
  const [range, setRange] = useState(thisMonth)
  const [picking, setPicking] = useState<'from' | 'to' | null>(null)
  const [report, setReport] = useState<Report | null>(null)
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)
  const [exporting, setExporting] = useState(false)
  const latest = useRef(0)

  const load = useCallback(async () => {
    // Only the newest request may fill the screen, so a slow earlier one can't overwrite it.
    const id = ++latest.current
    setLoading(true)
    setFailed(false)
    const response = await api.report(kind, isoDay(range.from), isoDay(range.to))
    if (id !== latest.current) return
    setLoading(false)
    if (response.kind === 'ok') setReport(response.data)
    else { setReport(null); setFailed(true) }
  }, [kind, range])

  useEffect(() => { load() }, [load])

  const pickDate = (date: Date) => {
    const day = new Date(date.getFullYear(), date.getMonth(), date.getDate())
    setRange((current) => picking === 'from'
      ? { from: day, to: current.to < day ? day : current.to }
      : { from: current.from > day ? day : current.from, to: day })
    setPicking(null)
  }

  const download = async (format: 'csv' | 'pdf') => {
    sheetRef.current?.dismiss()
    if (!hasReports) return showPremium('reports', `reports_export_${format}`)
    if (!report || report.rows.length === 0) {
      Toast.show({ type: 'info', text1: 'Nothing to download for these dates' })
      return
    }
    setExporting(true)
    try {
      if (format === 'csv') await shareReportCsv(report)
      else await shareReportPdf(report, gym?.name ?? 'GymKarta')
    } catch {
      Toast.show({ type: 'error', text1: "Couldn't download the report" })
    }
    setExporting(false)
  }

  const renderBackdrop = useCallback(
    (props: any) => <BlurBackdrop {...props} />,
    [],
  )

  const menuButton = (
    <Pressable onPress={() => sheetRef.current?.present()} hitSlop={12} style={{ paddingHorizontal: spacing.md }} accessibilityLabel="Download options" disabled={exporting}>
      {exporting ? <ActivityIndicator color={colors.primary} /> : <EllipsisVertical size={22} color={colors.text} />}
    </Pressable>
  )

  const options = [
    { format: 'pdf' as const, title: 'Download PDF', hint: 'For printing or sharing', Icon: FileText },
    { format: 'csv' as const, title: 'Download CSV / Excel', hint: 'Open in Excel or Google Sheets', Icon: FileSpreadsheet },
  ]

  return (
    <Screen preset="fixed" safeAreaEdges={['bottom']} contentContainerStyle={{ flex: 1 }}>
      <Header title={title} leftIcon="caretLeft" onLeftPress={goBack} backgroundColor={colors.surface} safeAreaTop RightActionComponent={menuButton} />
      <ScrollView contentContainerStyle={{ padding: spacing.md, paddingBottom: spacing.xxl }}>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          {(['from', 'to'] as const).map((end) => (
            <Pressable key={end} style={themed($dateField)} onPress={() => setPicking(end)} accessibilityRole="button">
              <CalendarRange size={16} color={colors.textDim} />
              <View>
                <Text size="xxs" style={{ color: colors.textDim }} text={end === 'from' ? 'From' : 'To'} />
                <Text size="sm" weight="semiBold" text={label(range[end])} />
              </View>
            </Pressable>
          ))}
        </View>

        <View style={{ marginTop: spacing.md }}>
          {loading && !report ? (
            <ActivityIndicator style={{ marginTop: spacing.xl }} color={colors.primary} />
          ) : failed ? (
            <View style={{ alignItems: 'center', marginTop: spacing.xl, gap: spacing.sm }}>
              <Text size="sm" style={{ color: colors.textDim, textAlign: 'center' }} text="Couldn't load this report. Check your internet and try again." />
              <Button title="Try again" variant="outline" onPress={load} />
            </View>
          ) : !report ? null : report.rows.length === 0 ? (
            <Text size="sm" style={{ color: colors.textDim, textAlign: 'center', marginTop: spacing.xl }} text="Nothing recorded for these dates." />
          ) : (
            <>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ opacity: loading ? 0.5 : 1 }}>
                <View style={themed($table)}>
                  <View style={themed($headRow)}>
                    {report.columns.map((column) => (
                      <Text key={column.key} size="xxs" weight="semiBold" style={[$cell(column.type), { color: colors.white }]} text={column.label.toUpperCase()} />
                    ))}
                  </View>
                  {report.rows.slice(0, MAX_ROWS).map((row, index) => (
                    <View key={index} style={[$bodyRow, index > 0 && { borderTopWidth: 1, borderTopColor: colors.border }]}>
                      {report.columns.map((column) => (
                        <Text key={column.key} size="xxs" numberOfLines={2} style={$cell(column.type)} text={formatCell(column, row[column.key])} />
                      ))}
                    </View>
                  ))}
                </View>
              </ScrollView>
              {report.rows.length > MAX_ROWS ? (
                <Text size="xxs" style={{ color: colors.textDim, marginTop: spacing.sm }} text={`Showing ${MAX_ROWS} of ${report.rows.length} rows. Download to see all.`} />
              ) : null}
            </>
          )}
        </View>
      </ScrollView>

      <DateTimePickerModal
        isVisible={picking !== null}
        mode="date"
        date={picking === 'to' ? range.to : range.from}
        maximumDate={new Date()}
        onConfirm={pickDate}
        onCancel={() => setPicking(null)}
      />

      <BottomSheetModal
        ref={sheetRef}
        enableDynamicSizing
        backdropComponent={renderBackdrop}
        backgroundStyle={{ backgroundColor: colors.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28 }}
        handleIndicatorStyle={{ backgroundColor: colors.border }}
      >
        <BottomSheetView style={{ paddingHorizontal: spacing.md, paddingBottom: bottom + spacing.md }}>
          <Text weight="semiBold" size="lg" text={title} />
          <Text size="xs" style={{ color: colors.textDim, marginBottom: spacing.sm }} text={`${label(range.from)} – ${label(range.to)}`} />
          {options.map(({ format, title: optionTitle, hint, Icon }, index) => (
            <Pressable
              key={format}
              onPress={() => download(format)}
              style={({ pressed }) => [themed($option), index > 0 && { borderTopWidth: 1, borderTopColor: colors.border }, pressed && { backgroundColor: colors.background }]}
              accessibilityRole="button"
            >
              <Icon size={22} color={colors.primary} />
              <View style={{ flex: 1 }}>
                <Text weight="semiBold" text={optionTitle} />
                <Text size="xxs" style={{ color: colors.textDim }} text={hint} />
              </View>
              {hasReports ? null : <PlanChip feature="reports" />}
            </Pressable>
          ))}
        </BottomSheetView>
      </BottomSheetModal>
    </Screen>
  )
}

export default ReportDetailScreen

const $cell = (type?: string): TextStyle => ({
  width: type === 'datetime' ? 130 : type === 'money' || type === 'number' ? 80 : 120,
  paddingHorizontal: 6,
  textAlign: type === 'money' || type === 'number' ? 'right' : 'left',
})

const $dateField: ThemedStyle<ViewStyle> = ({ colors, spacing }) => ({
  flex: 1,
  flexDirection: 'row',
  alignItems: 'center',
  gap: spacing.xs,
  padding: spacing.sm,
  borderRadius: 12,
  borderWidth: 1,
  borderColor: colors.border,
  backgroundColor: colors.surface,
})

const $table: ThemedStyle<ViewStyle> = ({ colors }) => ({
  borderRadius: 14,
  borderWidth: 1,
  borderColor: colors.border,
  backgroundColor: colors.surface,
  overflow: 'hidden',
})

const $headRow: ThemedStyle<ViewStyle> = ({ colors }) => ({
  flexDirection: 'row',
  paddingVertical: 8,
  backgroundColor: colors.primary,
})

const $bodyRow: ViewStyle = { flexDirection: 'row', paddingVertical: 8 }

const $option: ThemedStyle<ViewStyle> = ({ spacing }) => ({
  flexDirection: 'row',
  alignItems: 'center',
  gap: spacing.sm,
  paddingVertical: spacing.md,
})
