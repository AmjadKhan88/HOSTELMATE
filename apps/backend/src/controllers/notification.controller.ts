import type { Request, Response } from 'express';
import {
  countUnreadNotifications,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../services/notification.service';
import { query } from '../middleware/validate';
import { sendData } from '../utils/api';
import { Errors } from '../utils/errors';

function userId(req: Request): string {
  const user = req.auth?.user;
  if (!user) throw Errors.unauthorized();
  return String(user._id);
}

export async function list(req: Request, res: Response): Promise<void> {
  const params = query<{ page?: number; limit?: number; unread?: boolean }>(req);
  const result = await listNotifications({
    userId: userId(req),
    page: params.page,
    limit: params.limit,
    unread: params.unread,
  });
  res.json({ data: result.items, meta: result.meta });
}

export async function unreadCount(req: Request, res: Response): Promise<void> {
  const count = await countUnreadNotifications(userId(req));
  sendData(res, { unread: count });
}

export async function markRead(req: Request, res: Response): Promise<void> {
  await markNotificationRead(userId(req), String(req.params.notificationId ?? ''));
  sendData(res, { success: true });
}

export async function markAllRead(req: Request, res: Response): Promise<void> {
  const updated = await markAllNotificationsRead(userId(req));
  sendData(res, { success: true, updated });
}
