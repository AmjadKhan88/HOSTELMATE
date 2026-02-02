import { Types, type ClientSession } from 'mongoose';
import type { Request } from 'express';
import { DEFAULT_EXPENSE_CATEGORIES, slugify, type EffectiveRole } from '@hostelmate/shared';
import { ExpenseCategory } from '../models/expenseCategory.model';
import { Expense } from '../models/expense.model';
import { Errors } from '../utils/errors';
import { recordAudit } from './audit.service';
import { serializeCategory } from './serializers';

type AnyDoc = Record<string, any>;

export async function seedDefaultCategories(
  groupId: Types.ObjectId | string,
  createdBy: Types.ObjectId | string,
  session?: ClientSession | null,
): Promise<void> {
  const docs = DEFAULT_EXPENSE_CATEGORIES.map((category) => ({
    groupId: new Types.ObjectId(String(groupId)),
    name: category.name,
    slug: category.slug,
    icon: category.icon,
    color: category.color,
    isDefault: true,
    isActive: true,
    createdBy: new Types.ObjectId(String(createdBy)),
  }));
  await ExpenseCategory.insertMany(docs, session ? { session } : {});
}

export async function listCategories(groupId: string | Types.ObjectId) {
  const groupObjectId = new Types.ObjectId(String(groupId));
  const [categories, usage] = await Promise.all([
    ExpenseCategory.find({ groupId: groupObjectId }).sort({ isDefault: -1, name: 1 }).lean(),
    Expense.aggregate([
      { $match: { groupId: groupObjectId, status: 'POSTED' } },
      { $group: { _id: '$categoryId', count: { $sum: 1 } } },
    ]),
  ]);
  const usageMap = new Map(usage.map((row) => [String(row._id), row.count as number]));
  return categories.map((category) =>
    serializeCategory(category, usageMap.get(String(category._id)) ?? 0),
  );
}

export async function createCategory(params: {
  groupId: Types.ObjectId | string;
  actorId: Types.ObjectId | string;
  role: EffectiveRole;
  input: { name: string; icon?: string; color?: string };
  req?: Request;
}) {
  const slug = slugify(params.input.name);
  if (!slug) throw Errors.validation('Enter a valid category name.');
  const existing = await ExpenseCategory.findOne({
    groupId: new Types.ObjectId(String(params.groupId)),
    slug,
  });
  if (existing) {
    if (!existing.isActive) {
      existing.isActive = true;
      existing.name = params.input.name;
      if (params.input.icon) existing.icon = params.input.icon;
      if (params.input.color) existing.color = params.input.color;
      await existing.save();
      return serializeCategory(existing);
    }
    throw Errors.conflict('This category already exists.');
  }

  const category = await ExpenseCategory.create({
    groupId: new Types.ObjectId(String(params.groupId)),
    name: params.input.name,
    slug,
    icon: params.input.icon ?? 'shopping-bag',
    color: params.input.color ?? '#6C4EF6',
    isDefault: false,
    isActive: true,
    createdBy: new Types.ObjectId(String(params.actorId)),
  });

  await recordAudit({
    groupId: params.groupId,
    actorId: params.actorId,
    action: 'CATEGORY_CREATED',
    entityType: 'ExpenseCategory',
    entityId: String(category._id),
    metadata: { name: category.name },
    req: params.req,
  });

  return serializeCategory(category);
}

export async function updateCategory(params: {
  groupId: Types.ObjectId | string;
  actorId: Types.ObjectId | string;
  categoryId: string;
  input: { name?: string; icon?: string; color?: string; isActive?: boolean };
  req?: Request;
}) {
  const category = await ExpenseCategory.findOne({
    _id: params.categoryId,
    groupId: new Types.ObjectId(String(params.groupId)),
  });
  if (!category) throw Errors.notFound('Expense category not found');

  const before = { name: category.name, icon: category.icon, color: category.color, isActive: category.isActive };

  if (params.input.name && params.input.name !== category.name) {
    const slug = slugify(params.input.name);
    if (!slug) throw Errors.validation('Enter a valid category name.');
    const duplicate = await ExpenseCategory.findOne({
      groupId: new Types.ObjectId(String(params.groupId)),
      slug,
      _id: { $ne: category._id },
    });
    if (duplicate) throw Errors.conflict('Another category with this name already exists.');
    category.name = params.input.name;
    category.slug = slug;
  }
  if (params.input.icon !== undefined) category.icon = params.input.icon;
  if (params.input.color !== undefined) category.color = params.input.color;
  if (params.input.isActive !== undefined) {
    if (!params.input.isActive) {
      const activeCount = await ExpenseCategory.countDocuments({
        groupId: new Types.ObjectId(String(params.groupId)),
        isActive: true,
      });
      if (activeCount <= 1) throw Errors.conflict('Keep at least one active expense category.');
    }
    category.isActive = params.input.isActive;
  }

  await category.save();
  await recordAudit({
    groupId: params.groupId,
    actorId: params.actorId,
    action: 'CATEGORY_UPDATED',
    entityType: 'ExpenseCategory',
    entityId: String(category._id),
    metadata: { before, after: { name: category.name, icon: category.icon, color: category.color, isActive: category.isActive } },
    req: params.req,
  });
  return serializeCategory(category);
}
