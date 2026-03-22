import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { formatMoney } from '@hostelmate/shared';
import { AppText } from '@/components/ui/text';
import { Badge, Card } from '@/components/ui/misc';
import { EmptyState, ErrorState, refreshControlProps, Screen, ScreenSkeleton } from '@/components/ui/layout';
import { useReport } from '@/hooks/queries';
import { useActiveGroup } from '@/hooks/useGroup';
import { downloadReport, getErrorMessage } from '@/lib/files';
import { palette } from '@/theme/palette';

type Period = 'week' | 'month' | 'last_month';
const periods: Array<{ label: string; value: Period }> = [
  { label: 'This week', value: 'week' },
  { label: 'This month', value: 'month' },
  { label: 'Last month', value: 'last_month' },
];

export default function ReportsScreen() {
  const { groupId, currency, can } = useActiveGroup();
  const [period, setPeriod] = useState<Period>('month');
  const [exporting, setExporting] = useState<string | null>(null);
  const [exportError, setExportError] = useState('');
  const query = useReport({ period });
  const report = query.data;

  const exportFile = async (format: 'csv' | 'xlsx' | 'pdf') => {
    setExporting(format);
    setExportError('');
    try {
      await downloadReport(groupId, format, { period });
    } catch (error) {
      setExportError(getErrorMessage(error));
    } finally {
      setExporting(null);
    }
  };

  return (
    <Screen scroll edges={['top']} contentContainerClassName="px-5 pb-10" refreshControl={refreshControlProps(query.isRefetching, () => void query.refetch())}>
      <View className="mb-5">
        <AppText variant="caption" tone="primary" className="font-sans-bold uppercase tracking-[0.8px] text-[10px]">Money overview</AppText>
        <AppText variant="display" className="mt-1">Reports</AppText>
        <AppText variant="caption" tone="muted" className="mt-1">A clear view of hostel income and spending.</AppText>
      </View>
      <View className="mb-4 flex-row gap-2">
        {periods.map((item) => <Pressable key={item.value} onPress={() => setPeriod(item.value)} className={`flex-1 items-center rounded-full border py-2.5 ${period === item.value ? 'border-primary bg-primary-pale' : 'border-line bg-white'}`}><AppText variant="captionStrong" tone={period === item.value ? 'primary' : 'muted'} className="text-[11px]">{item.label}</AppText></Pressable>)}
      </View>
      {query.isLoading ? <ScreenSkeleton /> : query.isError ? <ErrorState message={getErrorMessage(query.error)} onRetry={() => void query.refetch()} /> : !report ? <EmptyState title="No report data" message="Try refreshing this report." /> : <>
        <Card className="bg-ink">
          <AppText variant="caption" tone="white" className="text-white/60">{report.range.label} · closing balance</AppText>
          <AppText variant="display" tone="white" className="mt-2">{formatMoney(report.closingBalanceMinor, currency)}</AppText>
          <View className="mt-4 flex-row gap-2"><Badge label={`${report.transactionCount} transactions`} tone="neutral" /><Badge label={report.currency} tone="neutral" /></View>
        </Card>
        <View className="mt-3 flex-row gap-3">
          <Card className="flex-1"><AppText variant="caption" tone="muted">Contributions</AppText><AppText variant="heading" tone="success" className="mt-2">{formatMoney(report.totalContributionsMinor, currency)}</AppText></Card>
          <Card className="flex-1"><AppText variant="caption" tone="muted">Expenses</AppText><AppText variant="heading" tone="danger" className="mt-2">{formatMoney(report.totalExpensesMinor, currency)}</AppText></Card>
        </View>
        <Card className="mt-3">
          <AppText variant="heading">Period movement</AppText>
          <Metric label="Opening balance" value={formatMoney(report.openingBalanceMinor, currency)} />
          <Metric label="Adjustments" value={formatMoney(report.netAdjustmentsMinor, currency)} />
          <Metric label="Closing balance" value={formatMoney(report.closingBalanceMinor, currency)} strong />
        </Card>
        {report.expensesByCategory.length > 0 ? <Card className="mt-3"><AppText variant="heading">Spending by category</AppText><View className="mt-3 gap-4">{report.expensesByCategory.map((item) => <View key={item.categoryId}><View className="mb-1.5 flex-row justify-between"><AppText variant="captionStrong">{item.name}</AppText><AppText variant="captionStrong">{formatMoney(item.amountMinor, currency)}</AppText></View><View className="h-2 overflow-hidden rounded-full bg-lilac"><View className="h-full rounded-full" style={{ width: `${Math.max(item.percent, item.amountMinor ? 2 : 0)}%`, backgroundColor: item.color || palette.primary }} /></View></View>)}</View></Card> : <Card className="mt-3"><AppText variant="heading">Spending by category</AppText><AppText variant="caption" tone="muted" className="mt-2">No expenses in this period.</AppText></Card>}
        {report.contributionsByMember.length > 0 ? <Card className="mt-3"><AppText variant="heading">Contributions by member</AppText><View className="mt-2">{report.contributionsByMember.slice(0, 8).map((item, index) => <View key={item.memberId} className={`flex-row items-center justify-between py-3 ${index ? 'border-t border-line/70' : ''}`}><View><AppText variant="captionStrong">{item.name}</AppText><AppText variant="caption" tone="faint" className="mt-0.5">{item.count} payment{item.count === 1 ? '' : 's'}</AppText></View><AppText variant="captionStrong">{formatMoney(item.amountMinor, currency)}</AppText></View>)}</View></Card> : null}
        {can('exportReports') && report.canExport ? <Card className="mt-3"><View className="flex-row items-center gap-2"><Ionicons name="download-outline" size={18} color={palette.primary} /><AppText variant="heading">Export report</AppText></View><View className="mt-3 flex-row gap-2">{(['csv', 'xlsx', 'pdf'] as const).map((format) => <Pressable key={format} disabled={Boolean(exporting)} onPress={() => void exportFile(format)} className="flex-1 items-center rounded-2xl bg-primary-pale py-3 disabled:opacity-50"><AppText variant="captionStrong" tone="primary">{exporting === format ? 'Preparing…' : format.toUpperCase()}</AppText></Pressable>)}</View>{exportError ? <AppText variant="caption" tone="danger" className="mt-2">{exportError}</AppText> : null}</Card> : null}
      </>}
    </Screen>
  );
}

function Metric({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return <View className="mt-3 flex-row justify-between border-t border-line/70 pt-3"><AppText variant={strong ? 'captionStrong' : 'caption'} tone={strong ? 'default' : 'muted'}>{label}</AppText><AppText variant={strong ? 'captionStrong' : 'caption'}>{value}</AppText></View>;
}
