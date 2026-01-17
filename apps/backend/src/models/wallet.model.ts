import { Schema, model, type Types } from 'mongoose';

export interface IWallet {
  groupId: Types.ObjectId;
  currency: string;
  openingBalanceMinor: number;
  contributionsMinor: number;
  expensesMinor: number;
  adjustmentsMinor: number;
  balanceMinor: number;
  transactionCount: number;
  lastSequence: number;
  createdAt: Date;
  updatedAt: Date;
}

const walletSchema = new Schema<IWallet>(
  {
    groupId: { type: Schema.Types.ObjectId, ref: 'Group', required: true, unique: true },
    currency: { type: String, required: true, default: 'PKR', uppercase: true },
    openingBalanceMinor: { type: Number, required: true, default: 0 },
    contributionsMinor: { type: Number, required: true, default: 0 },
    expensesMinor: { type: Number, required: true, default: 0 },
    adjustmentsMinor: { type: Number, required: true, default: 0 },
    balanceMinor: { type: Number, required: true, default: 0 },
    transactionCount: { type: Number, required: true, default: 0 },
    lastSequence: { type: Number, required: true, default: 0 },
  },
  { timestamps: true },
);

walletSchema.pre('validate', async function ensureInvariant() {
  const computed =
    this.openingBalanceMinor +
    this.contributionsMinor -
    this.expensesMinor +
    this.adjustmentsMinor;
  if (computed !== this.balanceMinor) {
    this.balanceMinor = computed;
  }
});

export const Wallet = model<IWallet>('Wallet', walletSchema);
