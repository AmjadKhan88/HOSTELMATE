import { Schema, model, type Types } from 'mongoose';
import type { ExpenseStatus, PaymentMethod } from '@hostelmate/shared';

export interface IExpense {
  groupId: Types.ObjectId;
  amountMinor: number;
  currency: string;
  categoryId: Types.ObjectId;
  categoryName: string;
  categoryIcon?: string | null;
  categoryColor?: string | null;
  description: string;
  purchasedAt: Date;
  purchasedById: Types.ObjectId;
  recordedBy: Types.ObjectId;
  paymentMethod?: PaymentMethod | null;
  receiptUrl?: string | null;
  status: ExpenseStatus;
  transactionId?: Types.ObjectId | null;
  idempotencyKey?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const expenseSchema = new Schema<IExpense>(
  {
    groupId: { type: Schema.Types.ObjectId, ref: 'Group', required: true, index: true },
    amountMinor: { type: Number, required: true, min: 1 },
    currency: { type: String, required: true, default: 'PKR', uppercase: true },
    categoryId: { type: Schema.Types.ObjectId, ref: 'ExpenseCategory', required: true },
    categoryName: { type: String, required: true, trim: true },
    categoryIcon: { type: String, default: 'shopping-bag' },
    categoryColor: { type: String, default: '#6C4EF6' },
    description: { type: String, required: true, trim: true, maxlength: 300 },
    purchasedAt: { type: Date, required: true },
    purchasedById: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    recordedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    paymentMethod: {
      type: String,
      enum: ['CASH', 'BANK_TRANSFER', 'EASYPAISA', 'JAZZCASH', 'OTHER'],
      default: null,
    },
    receiptUrl: { type: String, trim: true, default: null },
    status: { type: String, enum: ['POSTED', 'REVERSED'], default: 'POSTED' },
    transactionId: { type: Schema.Types.ObjectId, ref: 'Transaction', default: null },
    idempotencyKey: { type: String, default: null },
  },
  { timestamps: true },
);

expenseSchema.index({ groupId: 1, purchasedAt: -1 });
expenseSchema.index({ groupId: 1, categoryId: 1, purchasedAt: -1 });
expenseSchema.index(
  { groupId: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } },
);

export const Expense = model<IExpense>('Expense', expenseSchema);
