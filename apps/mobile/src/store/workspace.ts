import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import type { GroupDTO, GroupSummaryDTO, MembershipDTO } from '@hostelmate/shared';
import { groupApi } from '@/api/groups';

const CURRENT_GROUP_KEY = 'hostelmate.currentGroupId';

interface WorkspaceState {
  groups: GroupSummaryDTO[];
  currentGroupId: string | null;
  currentGroup: GroupDTO | null;
  membership: MembershipDTO | null;
  loaded: boolean;
  loading: boolean;
  error: string | null;
  load: (options?: { silent?: boolean }) => Promise<void>;
  selectGroup: (groupId: string) => Promise<void>;
  selectFromNewGroup: (groupId: string) => Promise<void>;
  clear: () => void;
}

function applySelection(
  groups: GroupSummaryDTO[],
  groupId: string | null,
): Pick<WorkspaceState, 'currentGroupId' | 'currentGroup' | 'membership'> {
  const selected =
    groups.find((entry) => entry.group.id === groupId) ?? groups[0] ?? null;
  return {
    currentGroupId: selected?.group.id ?? null,
    currentGroup: selected?.group ?? null,
    membership: selected?.membership ?? null,
  };
}

export const useWorkspaceStore = create<WorkspaceState>((set, get) => ({
  groups: [],
  currentGroupId: null,
  currentGroup: null,
  membership: null,
  loaded: false,
  loading: false,
  error: null,

  async load(options) {
    if (get().loading) return;
    if (!options?.silent) set({ loading: true, error: null });
    try {
      const [groups, storedId] = await Promise.all([
        groupApi.list(),
        AsyncStorage.getItem(CURRENT_GROUP_KEY).catch(() => null),
      ]);
      const selection = applySelection(groups, storedId);
      set({
        groups,
        ...selection,
        loaded: true,
        loading: false,
        error: null,
      });
      if (selection.currentGroupId && selection.currentGroupId !== storedId) {
        await AsyncStorage.setItem(CURRENT_GROUP_KEY, selection.currentGroupId).catch(
          () => undefined,
        );
      }
    } catch (error) {
      set({
        loading: false,
        loaded: false,
        error: error instanceof Error ? error.message : 'Could not load your hostels.',
      });
    }
  },

  async selectGroup(groupId) {
    const selection = applySelection(get().groups, groupId);
    set(selection);
    if (selection.currentGroupId) {
      await AsyncStorage.setItem(CURRENT_GROUP_KEY, selection.currentGroupId).catch(
        () => undefined,
      );
    }
  },

  async selectFromNewGroup(groupId) {
    const groups = await groupApi.list();
    const selection = applySelection(groups, groupId);
    set({
      groups,
      ...selection,
      loaded: true,
      loading: false,
      error: null,
    });
    if (selection.currentGroupId) {
      await AsyncStorage.setItem(CURRENT_GROUP_KEY, selection.currentGroupId).catch(
        () => undefined,
      );
    }
  },

  clear() {
    set({
      groups: [],
      currentGroupId: null,
      currentGroup: null,
      membership: null,
      loaded: false,
      loading: false,
      error: null,
    });
  },
}));
