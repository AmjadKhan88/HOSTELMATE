import { Schema, model, type Types } from 'mongoose';
import type {
  PaymentMethod,
  ReversalAdjusts,
  TransactionDirection,
  TransactionStatus,
  TransactionType,
} from '@hostelmate/shared';

export interface ITransaction {
  groupId: Types.ObjectId;
  reference: string;
  sequence: number;
  type: TransactionType;
  direction: TransactionDirection;
  amountMinor: number;
  currency: string;
  balanceAfterMinor: number;
  status: TransactionStatus;
  description: string;
  occurredAt: Date;
  recordedById: Types.ObjectId;
  memberId?: Types.ObjectId | null;
  categoryId?: Types.ObjectId | null;
  categoryName?: string | null;
  categoryIcon?: string | null;
  categoryColor?: string | null;
  receiptUrl?: string | null;
  paymentMethod?: PaymentMethod | null;
  contributionId?: Types.ObjectId | null;
  expenseId?: Types.ObjectId | null;
  periodId?: Types.ObjectId | null;
  adjustmentReason?: string | null;
  reversalOf?: Types.ObjectId | null;
  relatedTransactionId?: Types.ObjectId | null;
  adjusts?: ReversalAdjusts | null;
  reversalReason?: string | null;
  idempotencyKey?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const transactionSchema = new Schema<ITransaction>(
  {
    groupId: { type: Schema.Types.ObjectId, ref: 'Group', required: true, index: true },
    reference: { type: String, required: true, trim: true },
    sequence: { type: Number, required: true, min: 1 },
    type: {
      type: String,
      enum: ['CONTRIBUTION', 'EXPENSE', 'ADJUSTMENT', 'REVERSAL'],
      required: true,
    },
    direction: { type: String, enum: ['IN', 'OUT'], required: true },
    amountMinor: { type: Number, required: true, min: 1 },
    currency: { type: String, required: true, default: 'PKR', uppercase: true },
    balanceAfterMinor: { type: Number, required: true },
    status: { type: String, enum: ['POSTED', 'REVERSED'], default: 'POSTED' },
    description: { type: String, required: true, trim: true, maxlength: 400 },
    occurredAt: { type: Date, required: true, index: true },
    recordedById: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    memberId: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    categoryId: { type: Schema.Types.ObjectId, ref: 'ExpenseCategory', default: null },
    categoryName: { type: String, default: null, trim: true },
    categoryIcon: { type: String, default: null },
    categoryColor: { type: String, default: null },
    receiptUrl: { type: String, trim: true, default: null },
    paymentMethod: {
      type: String,
      enum: ['CASH', 'BANK_TRANSFER', 'EASYPAISA', 'JAZZCASH', 'OTHER'],
      default: null,
    },
    contributionId: { type: Schema.Types.ObjectId, ref: 'Contribution', default: null },
    expenseId: { type: Schema.Types.ObjectId, ref: 'Expense', default: null },
    periodId: { type: Schema.Types.ObjectId, ref: 'ContributionPeriod', default: null },
    adjustmentReason: { type: String, default: null, trim: true, maxlength: 500 },
    reversalOf: { type: Schema.Types.ObjectId, ref: 'Transaction', default: null },
    relatedTransactionId: { type: Schema.Types.ObjectId, ref: 'Transaction', default: null },
    adjusts: { type: String, enum: ['CONTRIBUTION', 'EXPENSE', 'ADJUSTMENT'], default: null },
    reversalReason: { type: String, default: null, trim: true, maxlength: 500 },
    idempotencyKey: { type: String, default: null },
  },
  { timestamps: true },
);

transactionSchema.index({ groupId: 1, reference: 1 }, { unique: true });
transactionSchema.index({ groupId: 1, sequence: 1 }, { unique: true });
transactionSchema.index({ groupId: 1, occurredAt: -1, sequence: -1 });
transactionSchema.index({ groupId: 1, type: 1, occurredAt: -1 });
transactionSchema.index({ groupId: 1, categoryId: 1, occurredAt: -1 });
transactionSchema.index(
  { groupId: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } },
);

export const Transaction = model<ITransaction>('Transaction', transactionSchema);
