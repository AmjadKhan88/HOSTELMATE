import { Schema, model, type Types } from 'mongoose';
import type { ContributionPeriodStatus, ContributionPeriodType } from '@hostelmate/shared';

export interface IContributionOverride {
  memberId: Types.ObjectId;
  amountMinor: number;
}

export interface IContributionPeriod {
  groupId: Types.ObjectId;
  title: string;
  periodType: ContributionPeriodType;
  defaultAmountMinor: number;
  currency: string;
  startsAt: Date;
  deadline: Date;
  status: ContributionPeriodStatus;
  overrides: IContributionOverride[];
  createdBy: Types.ObjectId;
  closedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const overrideSchema = new Schema<IContributionOverride>(
  {
    memberId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    amountMinor: { type: Number, required: true, min: 0 },
  },
  { _id: false },
);

const contributionPeriodSchema = new Schema<IContributionPeriod>(
  {
    groupId: { type: Schema.Types.ObjectId, ref: 'Group', required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 80 },
    periodType: {
      type: String,
      enum: ['MONTHLY', 'WEEKLY', 'CUSTOM', 'ONE_TIME'],
      default: 'MONTHLY',
    },
    defaultAmountMinor: { type: Number, required: true, min: 0 },
    currency: { type: String, required: true, default: 'PKR', uppercase: true },
    startsAt: { type: Date, required: true },
    deadline: { type: Date, required: true },
    status: { type: String, enum: ['OPEN', 'CLOSED'], default: 'OPEN' },
    overrides: { type: [overrideSchema], default: [] },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    closedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

contributionPeriodSchema.index({ groupId: 1, startsAt: -1 });
contributionPeriodSchema.index({ groupId: 1, status: 1, deadline: 1 });

export const ContributionPeriod = model<IContributionPeriod>(
  'ContributionPeriod',
  contributionPeriodSchema,
);
