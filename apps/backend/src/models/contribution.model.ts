import { Schema, model, type Types } from 'mongoose';
import type { ContributionStatus, PaymentMethod } from '@hostelmate/shared';

export interface IContribution {
  groupId: Types.ObjectId;
  memberId: Types.ObjectId;
  periodId?: Types.ObjectId | null;
  periodTitle?: string | null;
  amountMinor: number;
  currency: string;
  paymentMethod: PaymentMethod;
  description?: string | null;
  occurredAt: Date;
  status: ContributionStatus;
  receiptUrl?: string | null;
  transactionId?: Types.ObjectId | null;
  recordedBy: Types.ObjectId;
  idempotencyKey?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const contributionSchema = new Schema<IContribution>(
  {
    groupId: { type: Schema.Types.ObjectId, ref: 'Group', required: true, index: true },
    memberId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    periodId: { type: Schema.Types.ObjectId, ref: 'ContributionPeriod', default: null },
    periodTitle: { type: String, default: null, trim: true },
    amountMinor: { type: Number, required: true, min: 1 },
    currency: { type: String, required: true, default: 'PKR', uppercase: true },
    paymentMethod: {
      type: String,
      enum: ['CASH', 'BANK_TRANSFER', 'EASYPAISA', 'JAZZCASH', 'OTHER'],
      required: true,
    },
    description: { type: String, trim: true, maxlength: 300, default: null },
    occurredAt: { type: Date, required: true, default: Date.now },
    status: { type: String, enum: ['POSTED', 'REVERSED'], default: 'POSTED' },
    receiptUrl: { type: String, trim: true, default: null },
    transactionId: { type: Schema.Types.ObjectId, ref: 'Transaction', default: null },
    recordedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    idempotencyKey: { type: String, default: null },
  },
  { timestamps: true },
);

contributionSchema.index({ groupId: 1, memberId: 1, occurredAt: -1 });
contributionSchema.index({ groupId: 1, periodId: 1, status: 1 });
contributionSchema.index(
  { groupId: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } },
);

export const Contribution = model<IContribution>('Contribution', contributionSchema);
