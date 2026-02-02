import type { Request, Response } from 'express';
import {
  createCategory,
  listCategories,
  updateCategory,
} from '../services/category.service';
import { getAuthedContext } from '../middleware/group';
import { body } from '../middleware/validate';
import { sendData } from '../utils/api';

export async function list(req: Request, res: Response): Promise<void> {
  const ctx = getAuthedContext(req);
  sendData(res, await listCategories(ctx.group._id));
}

export async function create(req: Request, res: Response): Promise<void> {
  const ctx = getAuthedContext(req);
  const input = body<{ name: string; icon?: string; color?: string }>(req);
  const category = await createCategory({
    groupId: ctx.group._id,
    actorId: ctx.user._id,
    role: ctx.role,
    input,
    req,
  });
  sendData(res, category, 201);
}

export async function update(req: Request, res: Response): Promise<void> {
  const ctx = getAuthedContext(req);
  const input = body<{ name?: string; icon?: string; color?: string; isActive?: boolean }>(req);
  const category = await updateCategory({
    groupId: ctx.group._id,
    actorId: ctx.user._id,
    categoryId: String(req.params.categoryId ?? ''),
    input,
    req,
  });
  sendData(res, category);
}
