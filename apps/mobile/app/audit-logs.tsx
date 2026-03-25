import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { formatDateShort, humanizeEnum } from '@hostelmate/shared';
import { AppText } from '@/components/ui/text';
import { Avatar, Badge, Card } from '@/components/ui/misc';
import { AppHeader, EmptyState, ErrorState, refreshControlProps, Screen, ScreenSkeleton } from '@/components/ui/layout';
import { useAuditLogs } from '@/hooks/queries';
import { getErrorMessage } from '@/lib/files';
import { palette } from '@/theme/palette';

export default function AuditLogsScreen() {
  const [page, setPage] = useState(1);
  const query = useAuditLogs(page);
  const result = query.data;
  return <Screen scroll edges={['top']} contentContainerClassName="px-5 pb-10" refreshControl={refreshControlProps(query.isRefetching, () => void query.refetch())}>
    <AppHeader title="Audit history" subtitle="Sensitive actions recorded for this hostel" />
    {query.isLoading ? <ScreenSkeleton /> : query.isError ? <ErrorState message={getErrorMessage(query.error)} onRetry={() => void query.refetch()} /> : !result?.items.length ? <EmptyState title="No activity yet" message="Important hostel actions will appear here." /> : <>
      <View className="mb-3 flex-row items-center justify-between"><AppText variant="caption" tone="muted">{result.meta.total} recorded actions</AppText><Badge label={`Page ${page} of ${Math.max(1, result.meta.pages)}`} /></View>
      <View className="gap-3">{result.items.map((item) => <Card key={item.id} className="p-4"><View className="flex-row items-start gap-3"><Avatar name={item.actor?.name ?? 'System'} size={40} /><View className="flex-1"><View className="flex-row items-start justify-between gap-2"><AppText variant="captionStrong" className="flex-1">{humanizeEnum(item.action)}</AppText><AppText variant="caption" tone="faint">{formatDateShort(item.createdAt)}</AppText></View><AppText variant="caption" tone="muted" className="mt-1">{item.actor?.name ?? 'System'}{item.entityType ? ` · ${humanizeEnum(item.entityType)}` : ''}</AppText>{item.reason ? <AppText variant="caption" className="mt-2">{item.reason}</AppText> : null}{item.metadata && Object.keys(item.metadata).length ? <View className="mt-2 flex-row items-center gap-1"><Ionicons name="information-circle-outline" size={14} color={palette.inkFaint} /><AppText variant="caption" tone="faint" numberOfLines={2}>{Object.entries(item.metadata).map(([key, value]) => `${humanizeEnum(key)}: ${String(value)}`).join(' · ')}</AppText></View> : null}</View></View></Card>)}</View>
      <View className="mt-4 flex-row gap-3"><Pressable disabled={page <= 1} onPress={() => setPage((value) => Math.max(1, value - 1))} className="flex-1 items-center rounded-2xl border border-line bg-white py-3 disabled:opacity-40"><AppText variant="captionStrong">Previous</AppText></Pressable><Pressable disabled={page >= result.meta.pages} onPress={() => setPage((value) => Math.min(result.meta.pages, value + 1))} className="flex-1 items-center rounded-2xl border border-line bg-white py-3 disabled:opacity-40"><AppText variant="captionStrong">Next</AppText></Pressable></View>
    </>}
  </Screen>;
}
