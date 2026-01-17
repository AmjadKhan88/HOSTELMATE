import { Schema, model, type Types } from 'mongoose';
import type { GroupStatus } from '@hostelmate/shared';
import { GROUP_SETTINGS_DEFAULTS } from '@hostelmate/shared';

export interface IGroupNotificationSettings {
  onExpense: boolean;
  onContribution: boolean;
  deadlineReminders: boolean;
  onAdminChange: boolean;
  onMemberJoin: boolean;
}

export interface IGroupSettings {
  monthlyContributionMinor: number;
  weeklyContributionMinor: number;
  contributionDeadlineDay: number;
  weekStartsOn: 'monday' | 'sunday';
  memberReportExport: boolean;
  adminReportExport: boolean;
  receiptRequiredAboveMinor: number;
  notifications: IGroupNotificationSettings;
}

export interface IGroup {
  name: string;
  description?: string | null;
  avatarUrl?: string | null;
  currency: string;
  currencyMinorUnit: number;
  ownerId: Types.ObjectId;
  originalOwnerId: Types.ObjectId;
  status: GroupStatus;
  settings: IGroupSettings;
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const notificationSettingsSchema = new Schema<IGroupNotificationSettings>(
  {
    onExpense: { type: Boolean, default: GROUP_SETTINGS_DEFAULTS.notifications.onExpense },
    onContribution: {
      type: Boolean,
      default: GROUP_SETTINGS_DEFAULTS.notifications.onContribution,
    },
    deadlineReminders: {
      type: Boolean,
      default: GROUP_SETTINGS_DEFAULTS.notifications.deadlineReminders,
    },
    onAdminChange: { type: Boolean, default: GROUP_SETTINGS_DEFAULTS.notifications.onAdminChange },
    onMemberJoin: { type: Boolean, default: GROUP_SETTINGS_DEFAULTS.notifications.onMemberJoin },
  },
  { _id: false },
);

const groupSettingsSchema = new Schema<IGroupSettings>(
  {
    monthlyContributionMinor: {
      type: Number,
      default: GROUP_SETTINGS_DEFAULTS.monthlyContributionMinor,
      min: 0,
    },
    weeklyContributionMinor: {
      type: Number,
      default: GROUP_SETTINGS_DEFAULTS.weeklyContributionMinor,
      min: 0,
    },
    contributionDeadlineDay: {
      type: Number,
      default: GROUP_SETTINGS_DEFAULTS.contributionDeadlineDay,
      min: 1,
      max: 28,
    },
    weekStartsOn: { type: String, enum: ['monday', 'sunday'], default: 'monday' },
    memberReportExport: { type: Boolean, default: GROUP_SETTINGS_DEFAULTS.memberReportExport },
    adminReportExport: { type: Boolean, default: GROUP_SETTINGS_DEFAULTS.adminReportExport },
    receiptRequiredAboveMinor: {
      type: Number,
      default: GROUP_SETTINGS_DEFAULTS.receiptRequiredAboveMinor,
      min: 0,
    },
    notifications: { type: notificationSettingsSchema, default: () => ({}) },
  },
  { _id: false },
);

const groupSchema = new Schema<IGroup>(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    description: { type: String, trim: true, maxlength: 240, default: null },
    avatarUrl: { type: String, trim: true, default: null },
    currency: { type: String, required: true, default: 'PKR', uppercase: true },
    currencyMinorUnit: { type: Number, default: 2 },
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    originalOwnerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    status: { type: String, enum: ['ACTIVE', 'ARCHIVED'], default: 'ACTIVE', index: true },
    settings: { type: groupSettingsSchema, default: () => ({}) },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true },
);

groupSchema.index({ ownerId: 1, status: 1 });
groupSchema.index({ name: 'text', description: 'text' });

export const Group = model<IGroup>('Group', groupSchema);
