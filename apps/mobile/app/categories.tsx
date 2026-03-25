import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useMutation } from '@tanstack/react-query';
import type { ExpenseCategoryDTO } from '@hostelmate/shared';
import { AppText } from '@/components/ui/text';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Badge,
  Card,
  InfoBanner,
  Sheet,
  toast,
} from '@/components/ui/misc';
import {
  AppHeader,
  EmptyState,
  ErrorState,
  Screen,
  ScreenSkeleton,
  refreshControlProps,
} from '@/components/ui/layout';
import { categoryApi } from '@/api/finance';
import { getErrorMessage } from '@/lib/api';
import { categoryIconName } from '@/lib/categoryIcon';
import { invalidateGroupData } from '@/lib/query';
import { useCategories } from '@/hooks/queries';
import { useActiveGroup } from '@/hooks/useGroup';
import { palette } from '@/theme/palette';
import { cn } from '@/lib/utils';

const COLORS = [
  '#16B364',
  '#E5484D',
  '#F97316',
  '#D6A423',
  '#0EA5E9',
  '#8B5CF6',
  '#EC4899',
  '#64748B',
  '#12B981',
  '#F04438',
  '#6C4EF6',
  '#2F2360',
];

const ICONS: Array<{
  value: string;
  label: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
}> = [
  { value: 'leaf', label: 'Vegetables', icon: 'leaf-outline' },
  { value: 'restaurant', label: 'Food', icon: 'restaurant-outline' },
  { value: 'fast-food', label: 'Snacks', icon: 'fast-food-outline' },
  { value: 'basket', label: 'Groceries', icon: 'basket-outline' },
  { value: 'water', label: 'Water', icon: 'water-outline' },
  { value: 'flash', label: 'Electricity', icon: 'flash-outline' },
  { value: 'flame', label: 'Gas', icon: 'flame-outline' },
  { value: 'sparkles', label: 'Cleaning', icon: 'sparkles-outline' },
  { value: 'wifi', label: 'Internet', icon: 'wifi-outline' },
  { value: 'home', label: 'Household', icon: 'home-outline' },
  { value: 'medkit', label: 'Health', icon: 'medkit-outline' },
  { value: 'pricetag', label: 'Other', icon: 'pricetag-outline' },
];

export default function CategoriesScreen() {
  const { groupId, currency, can } = useActiveGroup();
  const categories = useCategories();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<ExpenseCategoryDTO | null>(null);
  const [name, setName] = useState('');
  const [color, setColor] = useState(COLORS[5]!);
  const [icon, setIcon] = useState('pricetag');
  const [isActive, setIsActive] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);

  const canManage = can('manageCategories');
  const items = categories.data ?? [];
  const activeItems = useMemo(() => items.filter((item) => item.isActive), [items]);
  const archivedItems = useMemo(() => items.filter((item) => !item.isActive), [items]);

  const mutation = useMutation({
    mutationFn: async () => {
      const trimmed = name.trim();
      if (trimmed.length < 2) throw new Error('Category name must be at least 2 characters.');
      if (editing) {
        return categoryApi.update(groupId, editing.id, {
          name: trimmed,
          color,
          icon,
          isActive,
        });
      }
      return categoryApi.create(groupId, { name: trimmed, color, icon });
    },
    onSuccess: async () => {
      setSheetOpen(false);
      setEditing(null);
      await invalidateGroupData(groupId);
      await categories.refetch();
      toast.success(editing ? 'Category updated.' : 'Category created.');
    },
    onError: (error) => setFormError(getErrorMessage(error)),
  });

  const openCreate = () => {
    setEditing(null);
    setName('');
    setColor(COLORS[5]!);
    setIcon('pricetag');
    setIsActive(true);
    setFormError(null);
    setSheetOpen(true);
  };

  const openEdit = (category: ExpenseCategoryDTO) => {
    if (!canManage) {
      toast.info('Only admins can edit expense categories.');
      return;
    }
    setEditing(category);
    setName(category.name);
    setColor(category.color || COLORS[5]!);
    setIcon(category.icon || 'pricetag');
    setIsActive(category.isActive);
    setFormError(null);
    setSheetOpen(true);
  };

  if (categories.isLoading) {
    return (
      <Screen edges={['top']} contentContainerClassName="px-5">
        <AppHeader title="Expense categories" subtitle="How spending is organised" />
        <ScreenSkeleton rows={6} />
      </Screen>
    );
  }

  if (categories.isError) {
    return (
      <Screen edges={['top']} contentContainerClassName="px-5">
        <AppHeader title="Expense categories" subtitle="How spending is organised" />
        <ErrorState
          title="Could not load categories"
          message={getErrorMessage(categories.error)}
          onRetry={() => void categories.refetch()}
        />
      </Screen>
    );
  }

  const renderCategory = (category: ExpenseCategoryDTO) => (
    <Pressable
      key={category.id}
      onPress={() => openEdit(category)}
      className={cn(
        'flex-row items-center gap-3 border-b border-line/60 px-4 py-3.5 active:opacity-60',
        !category.isActive && 'opacity-55',
      )}
    >
      <View
        className="h-10 w-10 items-center justify-center rounded-[13px]"
        style={{ backgroundColor: `${category.color || palette.primary}18` }}
      >
        <Ionicons
          name={categoryIconName(category.icon)}
          size={19}
          color={category.color || palette.primary}
        />
      </View>
      <View className="flex-1">
        <View className="flex-row flex-wrap items-center gap-1.5">
          <AppText variant="bodyStrong" className="text-[13px]">
            {category.name}
          </AppText>
          {category.isDefault ? <Badge label="Default" tone="neutral" /> : null}
          {!category.isActive ? <Badge label="Archived" tone="warning" /> : null}
        </View>
        <AppText variant="caption" tone="faint" className="mt-0.5 text-[10px]">
          {category.usageCount ?? 0} {(category.usageCount ?? 0) === 1 ? 'expense' : 'expenses'} recorded
        </AppText>
      </View>
      {canManage ? (
        <Ionicons name="create-outline" size={16} color={palette.inkFaint} />
      ) : null}
    </Pressable>
  );

  return (
    <Screen
      scroll
      edges={['top']}
      contentContainerClassName="px-5 pb-10"
      refreshControl={refreshControlProps(categories.isRefetching, () => void categories.refetch())}
    >
      <AppHeader
        title="Expense categories"
        subtitle={`Spending labels in ${currency}`}
        right={
          canManage ? (
            <Pressable
              onPress={openCreate}
              className="rounded-full bg-primary-pale px-3 py-2 active:opacity-60"
            >
              <AppText variant="captionStrong" tone="primary" className="text-[10px]">
                + New
              </AppText>
            </Pressable>
          ) : undefined
        }
      />

      <View className="mt-4 rounded-[24px] border border-line/70 bg-white p-4">
        <View className="flex-row items-center justify-between">
          <View>
            <AppText variant="caption" tone="faint" className="text-[10px] uppercase tracking-[0.7px]">
              Categories in this hostel
            </AppText>
            <View className="mt-1 flex-row items-baseline gap-2">
              <AppText variant="display" className="text-[32px]">
                {activeItems.length}
              </AppText>
              <AppText variant="caption" tone="muted">
                active
              </AppText>
            </View>
          </View>
          <View className="h-12 w-12 items-center justify-center rounded-[16px] bg-primary-pale">
            <Ionicons name="pricetags-outline" size={23} color={palette.primary} />
          </View>
        </View>
        <View className="mt-3 h-px bg-line/70" />
        <View className="mt-3 flex-row items-center justify-between">
          <AppText variant="caption" tone="muted">
            {archivedItems.length} archived · {items.filter((item) => item.isDefault).length} built-in
          </AppText>
          <Badge label="Shared by everyone" tone="primary" />
        </View>
      </View>

      {items.length === 0 ? (
        <EmptyState
          className="mt-10"
          icon="pricetags-outline"
          title="No categories yet"
          message="Add a category so expenses can be grouped and reported clearly."
          actionLabel={canManage ? 'Create category' : undefined}
          onAction={canManage ? openCreate : undefined}
        />
      ) : (
        <>
          <View className="mt-6">
            <View className="flex-row items-center justify-between">
              <AppText variant="heading">Active categories</AppText>
              <AppText variant="caption" tone="faint" className="text-[10px]">
                Tap to {canManage ? 'edit' : 'view'}
              </AppText>
            </View>
            <Card className="mt-2 overflow-hidden p-0">
              {activeItems.length === 0 ? (
                <View className="px-4 py-5">
                  <AppText variant="caption" tone="muted" className="text-center">
                    No active categories. Add one to start recording expenses.
                  </AppText>
                </View>
              ) : (
                activeItems.map(renderCategory)
              )}
            </Card>
          </View>

          {archivedItems.length > 0 ? (
            <View className="mt-6">
              <View className="flex-row items-center justify-between">
                <AppText variant="heading">Archived</AppText>
                <Badge label="Hidden from new expenses" tone="neutral" />
              </View>
              <Card className="mt-2 overflow-hidden p-0">
                {archivedItems.map(renderCategory)}
              </Card>
            </View>
          ) : null}
        </>
      )}

      <View className="mt-5">
        <InfoBanner
          tone="primary"
          icon="archive-outline"
          title="Categories are retained"
          message="Archiving hides a category from new expenses but keeps every past receipt correctly labelled. Categories are never silently deleted."
        />
      </View>

      <Sheet
        visible={sheetOpen}
        onClose={() => {
          if (!mutation.isPending) setSheetOpen(false);
        }}
        title={editing ? 'Edit category' : 'New category'}
        subtitle={editing ? 'Update how this spending is labelled' : 'Create a label for shared spending'}
        scroll
      >
        <View>
          {formError ? (
            <InfoBanner
              tone="danger"
              icon="alert-circle-outline"
              title="Could not save category"
              message={formError}
              className="mb-4"
            />
          ) : null}

          <View className="mb-4 flex-row items-center gap-3 rounded-[18px] bg-lilac px-4 py-3">
            <View
              className="h-12 w-12 items-center justify-center rounded-[15px] bg-white"
              style={{ backgroundColor: `${color}18` }}
            >
              <Ionicons name={categoryIconName(icon)} size={23} color={color} />
            </View>
            <View className="flex-1">
              <AppText variant="bodyStrong">{name.trim() || 'Category preview'}</AppText>
              <AppText variant="caption" tone="muted" className="mt-0.5 text-[10px]">
                This is how it will look in the expense form
              </AppText>
            </View>
          </View>

          <Input
            label="Category name"
            value={name}
            onChangeText={(value) => {
              setName(value);
              setFormError(null);
            }}
            placeholder="e.g. Household supplies"
            maxLength={60}
            leftIcon={<Ionicons name="pricetag-outline" size={17} color={palette.inkFaint} />}
          />

          <AppText variant="captionStrong" tone="muted" className="mb-2 mt-5">
            Colour
          </AppText>
          <View className="flex-row flex-wrap gap-2.5">
            {COLORS.map((swatch) => (
              <Pressable
                key={swatch}
                onPress={() => setColor(swatch)}
                className="items-center justify-center"
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 14,
                  backgroundColor: swatch,
                  borderWidth: color === swatch ? 3 : 0,
                  borderColor: '#FFFFFF',
                  shadowColor: swatch,
                  shadowOpacity: color === swatch ? 0.35 : 0,
                  shadowRadius: 8,
                  shadowOffset: { width: 0, height: 3 },
                }}
              >
                {color === swatch ? <Ionicons name="checkmark" size={18} color="#FFFFFF" /> : null}
              </Pressable>
            ))}
          </View>

          <AppText variant="captionStrong" tone="muted" className="mb-2 mt-5">
            Icon
          </AppText>
          <View className="flex-row flex-wrap gap-2">
            {ICONS.map((option) => {
              const selected = icon === option.value;
              return (
                <Pressable
                  key={option.value}
                  onPress={() => setIcon(option.value)}
                  className={cn(
                    'h-12 w-12 items-center justify-center rounded-[15px] border',
                    selected ? 'border-primary bg-primary-pale' : 'border-line bg-white',
                  )}
                >
                  <Ionicons
                    name={option.icon}
                    size={20}
                    color={selected ? palette.primary : palette.inkMuted}
                  />
                </Pressable>
              );
            })}
          </View>

          {editing ? (
            <View className="mt-5">
              <Pressable
                onPress={() => setIsActive((value) => !value)}
                className="flex-row items-center justify-between rounded-[18px] border border-line bg-white px-4 py-3.5 active:opacity-70"
              >
                <View className="flex-1 pr-3">
                  <AppText variant="bodyStrong" className="text-[13px]">
                    Available for new expenses
                  </AppText>
                  <AppText variant="caption" tone="muted" className="mt-0.5 text-[10px]">
                    Turn off to archive. Existing expenses keep their category.
                  </AppText>
                </View>
                <View
                  className={cn(
                    'h-6 w-10 rounded-full p-0.5',
                    isActive ? 'bg-success' : 'bg-line',
                  )}
                >
                  <View
                    className={cn(
                      'h-5 w-5 rounded-full bg-white',
                      isActive ? 'self-end' : 'self-start',
                    )}
                  />
                </View>
              </Pressable>
            </View>
          ) : null}

          <Button
            title={editing ? 'Save category' : 'Create category'}
            className="mt-5"
            loading={mutation.isPending}
            onPress={() => {
              setFormError(null);
              mutation.mutate();
            }}
          />
        </View>
      </Sheet>
    </Screen>
  );
}
