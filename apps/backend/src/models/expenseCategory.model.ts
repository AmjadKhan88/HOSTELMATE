import { Schema, model, type Types } from 'mongoose';

export interface IExpenseCategory {
  groupId: Types.ObjectId;
  name: string;
  slug: string;
  icon: string;
  color: string;
  isDefault: boolean;
  isActive: boolean;
  createdBy?: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const expenseCategorySchema = new Schema<IExpenseCategory>(
  {
    groupId: { type: Schema.Types.ObjectId, ref: 'Group', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 40 },
    slug: { type: String, required: true, trim: true, lowercase: true },
    icon: { type: String, default: 'shopping-bag', trim: true },
    color: { type: String, default: '#6C4EF6', trim: true },
    isDefault: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true },
);

expenseCategorySchema.index({ groupId: 1, slug: 1 }, { unique: true });
expenseCategorySchema.index({ groupId: 1, isActive: 1, name: 1 });

export const ExpenseCategory = model<IExpenseCategory>('ExpenseCategory', expenseCategorySchema);
