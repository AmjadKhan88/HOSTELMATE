import { Schema, model, type Types } from 'mongoose';
import type { PaymentMethod, PaymentRequestStatus } from '@hostelmate/shared';

export interface IPaymentRequest {
  groupId: Types.ObjectId;
  memberId: Types.ObjectId;
  periodId?: Types.ObjectId | null;
  periodTitle?: string | null;
  amountMinor: number;
  currency: string;
  paymentMethod: PaymentMethod;
  note?: string | null;
  proofUrl?: string | null;
  status: PaymentRequestStatus;
  reviewedBy?: Types.ObjectId | null;
  reviewedAt?: Date | null;
  rejectionReason?: string | null;
  contributionId?: Types.ObjectId | null;
  idempotencyKey?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const paymentRequestSchema = new Schema<IPaymentRequest>(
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
    note: { type: String, trim: true, maxlength: 300, default: null },
    proofUrl: { type: String, trim: true, default: null },
    status: {
      type: String,
      enum: ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'],
      default: 'PENDING',
    },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
    rejectionReason: { type: String, trim: true, maxlength: 300, default: null },
    contributionId: { type: Schema.Types.ObjectId, ref: 'Contribution', default: null },
    idempotencyKey: { type: String, default: null },
  },
  { timestamps: true },
);

paymentRequestSchema.index({ groupId: 1, status: 1, createdAt: -1 });
paymentRequestSchema.index({ groupId: 1, memberId: 1, createdAt: -1 });
paymentRequestSchema.index(
  { groupId: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } },
);

export const PaymentRequest = model<IPaymentRequest>('PaymentRequest', paymentRequestSchema);
