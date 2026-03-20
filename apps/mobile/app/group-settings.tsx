import { useEffect, useState } from 'react';
import { Switch, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { formatMoney, fromMinor, parseMoneyToMinor } from '@hostelmate/shared';
import { AppText } from '@/components/ui/text';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { AppHeader, ErrorState, Screen, ScreenSkeleton } from '@/components/ui/layout';
import { useGroupDetail } from '@/hooks/queries';
import { useActiveGroup } from '@/hooks/useGroup';
import { groupApi } from '@/api/groups';
import { getErrorMessage } from '@/lib/files';
import { queryKeys } from '@/lib/query';
import { toast } from '@/components/ui/misc';

export default function GroupSettingsScreen() {
  const { groupId, can } = useActiveGroup();
  const queryClient = useQueryClient();
  const query = useGroupDetail();
  const editable = can('manageGroupSettings');
  const group = query.data?.group;
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [monthly, setMonthly] = useState('');
  const [weekly, setWeekly] = useState('');
  const [deadlineDay, setDeadlineDay] = useState('');
  const [receiptThreshold, setReceiptThreshold] = useState('');
  const [memberExport, setMemberExport] = useState(false);
  const [adminExport, setAdminExport] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!group) return;
    setName(group.name);
    setDescription(group.description ?? '');
    setMonthly(String(fromMinor(group.settings.monthlyContributionMinor, group.currency)));
    setWeekly(String(fromMinor(group.settings.weeklyContributionMinor, group.currency)));
    setDeadlineDay(String(group.settings.contributionDeadlineDay));
    setReceiptThreshold(String(fromMinor(group.settings.receiptRequiredAboveMinor, group.currency)));
    setMemberExport(group.settings.memberReportExport);
    setAdminExport(group.settings.adminReportExport);
  }, [group]);

  const save = async () => {
    const day = Number(deadlineDay);
    const monthlyMinor = parseMoneyToMinor(monthly, group?.currency, { allowZero: true });
    const weeklyMinor = parseMoneyToMinor(weekly, group?.currency, { allowZero: true });
    const thresholdMinor = parseMoneyToMinor(receiptThreshold, group?.currency, { allowZero: true });
    if (!name.trim() || !Number.isInteger(day) || day < 1 || day > 28 || monthlyMinor === null || weeklyMinor === null || thresholdMinor === null) {
      toast.error('Check the hostel name, amounts and deadline day (1–28).');
      return;
    }
    setSaving(true);
    try {
      await groupApi.update(groupId, {
        name: name.trim(), description,
        settings: { ...group!.settings, monthlyContributionMinor: monthlyMinor, weeklyContributionMinor: weeklyMinor, contributionDeadlineDay: day, receiptRequiredAboveMinor: thresholdMinor, memberReportExport: memberExport, adminReportExport: adminExport },
      });
      await Promise.all([queryClient.invalidateQueries({ queryKey: [...queryKeys.group(groupId), 'detail'] }), queryClient.invalidateQueries({ queryKey: queryKeys.dashboard(groupId) })]);
      toast.success('Hostel settings saved.');
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  if (query.isLoading) return <Screen><AppHeader title="Hostel settings" /><ScreenSkeleton /></Screen>;
  if (query.isError || !group) return <Screen><AppHeader title="Hostel settings" /><ErrorState message={query.error ? getErrorMessage(query.error) : 'Could not load this hostel.'} onRetry={() => void query.refetch()} /></Screen>;

  return <Screen scroll edges={['top']} contentContainerClassName="px-5 pb-10">
    <AppHeader title="Hostel settings" subtitle={editable ? 'Update how your group works' : 'Current hostel configuration'} />
    <AppText variant="captionStrong" tone="faint" className="mb-3 mt-3 uppercase tracking-[0.7px]">Hostel details</AppText>
    <View className="gap-3"><Input label="Hostel name" value={name} onChangeText={setName} editable={editable} maxLength={60} /><Input label="Description" value={description} onChangeText={setDescription} editable={editable} multiline maxLength={240} /><View className="rounded-2xl border border-line bg-white px-4 py-3"><AppText variant="caption" tone="muted">Currency</AppText><AppText variant="captionStrong" className="mt-1">{group.currency} · set when the hostel is created</AppText></View></View>
    <AppText variant="captionStrong" tone="faint" className="mb-3 mt-6 uppercase tracking-[0.7px]">Contribution defaults</AppText>
    <View className="gap-3"><Input label={`Monthly contribution (${group.currency})`} value={monthly} onChangeText={setMonthly} editable={editable} keyboardType="decimal-pad" /><Input label={`Weekly contribution (${group.currency})`} value={weekly} onChangeText={setWeekly} editable={editable} keyboardType="decimal-pad" /><Input label="Monthly deadline day (1–28)" value={deadlineDay} onChangeText={(value) => setDeadlineDay(value.replace(/\D/g, '').slice(0, 2))} editable={editable} keyboardType="number-pad" /><Input label={`Require receipt above (${group.currency})`} value={receiptThreshold} onChangeText={setReceiptThreshold} editable={editable} keyboardType="decimal-pad" /></View>
    <AppText variant="captionStrong" tone="faint" className="mb-3 mt-6 uppercase tracking-[0.7px]">Report access</AppText>
    <View className="overflow-hidden rounded-[22px] border border-line bg-white px-4"> <SettingToggle title="Member report exports" subtitle="Let members download financial reports" value={memberExport} disabled={!editable} onChange={setMemberExport} /><View className="h-px bg-line/70" /><SettingToggle title="Admin report exports" subtitle="Let hostel admins export reports" value={adminExport} disabled={!editable} onChange={setAdminExport} /></View>
    {editable ? <Button title="Save changes" loading={saving} onPress={() => void save()} className="mt-6" /> : <AppText variant="caption" tone="muted" className="mt-5 text-center">You need a hostel admin role to edit these settings.</AppText>}
    <AppText variant="caption" tone="faint" className="mt-4 text-center">Current defaults: {formatMoney(group.settings.monthlyContributionMinor, group.currency)} monthly · {formatMoney(group.settings.weeklyContributionMinor, group.currency)} weekly</AppText>
  </Screen>;
}

function SettingToggle({ title, subtitle, value, disabled, onChange }: { title: string; subtitle: string; value: boolean; disabled: boolean; onChange: (value: boolean) => void }) {
  return <View className="flex-row items-center gap-3 py-3"><View className="flex-1"><AppText variant="captionStrong">{title}</AppText><AppText variant="caption" tone="muted" className="mt-0.5">{subtitle}</AppText></View><Switch value={value} disabled={disabled} onValueChange={onChange} /></View>;
}
