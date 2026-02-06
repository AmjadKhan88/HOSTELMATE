import { Types } from 'mongoose';
import type { NotificationType } from '@hostelmate/shared';
import { env } from '../config/env';
import { logger } from '../config/logger';
import { GroupMembership } from '../models/membership.model';
import { Notification } from '../models/notification.model';
import { User } from '../models/user.model';
import { buildMeta, chunk, getPaging } from '../utils/api';
import { Errors } from '../utils/errors';
import { serializeNotification } from './serializers';

export interface NotifyInput {
  userIds: Array<Types.ObjectId | string>;
  groupId?: Types.ObjectId | string | null;
  type: NotificationType;
  title: string;
  body: string;
  data?: Record<string, unknown> | null;
  excludeUserId?: Types.ObjectId | string | null;
}

export async function notifyUsers(input: NotifyInput): Promise<void> {
  const excluded = input.excludeUserId ? String(input.excludeUserId) : null;
  const ids = Array.from(new Set(input.userIds.map(String))).filter(
    (id) => id !== excluded && Types.ObjectId.isValid(id),
  );
  if (!ids.length) return;

  const docs = await Notification.insertMany(
    ids.map((userId) => ({
      userId: new Types.ObjectId(userId),
      groupId: input.groupId ?? null,
      type: input.type,
      title: input.title,
      body: input.body,
      data: input.data ?? null,
    })),
  );

  void sendPushForNotifications(docs.map((doc) => doc._id.toString())).catch((error) => {
    logger.warn({ err: error }, 'Failed to send push notifications');
  });
}

export async function notifyGroup(
  groupId: Types.ObjectId | string,
  input: Omit<NotifyInput, 'userIds' | 'groupId'>,
): Promise<void> {
  const memberships = await GroupMembership.find({
    groupId: new Types.ObjectId(groupId),
    status: 'ACTIVE',
  })
    .select('userId')
    .lean();
  await notifyUsers({
    ...input,
    groupId: String(groupId),
    userIds: memberships.map((membership) => membership.userId),
  });
}

export async function notifyAdmins(
  groupId: Types.ObjectId | string,
  input: Omit<NotifyInput, 'userIds' | 'groupId'>,
): Promise<void> {
  const now = new Date();
  const memberships = await GroupMembership.find({
    groupId: new Types.ObjectId(groupId),
    status: 'ACTIVE',
    $or: [
      { role: { $in: ['OWNER', 'ADMIN'] } },
      { role: 'ADMIN', tempAdminUntil: { $gt: now } },
    ],
  })
    .select('userId')
    .lean();
  await notifyUsers({
    ...input,
    groupId: String(groupId),
    userIds: memberships.map((membership) => membership.userId),
  });
}

interface ExpoPushMessage {
  to: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
  sound: 'default';
  channelId: string;
}

async function sendPushForNotifications(notificationIds: string[]): Promise<void> {
  if (!env.pushEnabled || env.isTest || !notificationIds.length) return;

  const notifications = await Notification.find({ _id: { $in: notificationIds } }).lean();
  const userIds = Array.from(new Set(notifications.map((n) => String(n.userId))));
  const users = await User.find({ _id: { $in: userIds }, isActive: true })
    .select('pushTokens')
    .lean();

  const tokens = Array.from(
    new Set(
      users.flatMap((user) =>
        (user.pushTokens ?? [])
          .filter((pushToken) => pushToken.token.startsWith('ExponentPushToken['))
          .map((pushToken) => pushToken.token),
      ),
    ),
  );
  if (!tokens.length) return;

  const byUser = new Map<string, string[]>();
  for (const user of users) {
    byUser.set(
      String(user._id),
      (user.pushTokens ?? [])
        .map((pushToken) => pushToken.token)
        .filter((token) => tokens.includes(token)),
    );
  }

  const messages: ExpoPushMessage[] = [];
  for (const notification of notifications) {
    const userTokens = byUser.get(String(notification.userId)) ?? [];
    for (const token of userTokens) {
      messages.push({
        to: token,
        title: notification.title,
        body: notification.body,
        data: {
          notificationId: String(notification._id),
          ...(notification.data ?? {}),
        },
        sound: 'default',
        channelId: 'default',
      });
    }
  }

  for (const batch of chunk(messages, 100)) {
    try {
      const response = await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Accept-Encoding': 'gzip, deflate',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(batch),
      });
      if (!response.ok) {
        logger.warn({ status: response.status }, 'Expo push service rejected a batch');
      }
    } catch (error) {
      logger.warn({ err: error }, 'Expo push request failed');
    }
  }
}

export async function registerPushToken(
  userId: string | Types.ObjectId,
  token: string,
  platform?: string,
  deviceId?: string,
): Promise<void> {
  await User.updateOne(
    { _id: userId },
    { $pull: { pushTokens: { token } } },
  );
  await User.updateOne(
    { _id: userId },
    {
      $push: {
        pushTokens: {
          $each: [{ token, platform: platform ?? null, deviceId: deviceId ?? null, updatedAt: new Date() }],
          $slice: -10,
        },
      },
    },
  );
}

export async function removePushToken(
  userId: string | Types.ObjectId,
  token: string,
): Promise<void> {
  await User.updateOne({ _id: userId }, { $pull: { pushTokens: { token } } });
}

export async function countUnreadNotifications(userId: string | Types.ObjectId): Promise<number> {
  return Notification.countDocuments({ userId, readAt: null });
}

export async function listNotifications(params: {
  userId: string | Types.ObjectId;
  page?: number;
  limit?: number;
  unread?: boolean;
}) {
  const { page, limit, skip } = getPaging(params);
  const filter: Record<string, unknown> = { userId: new Types.ObjectId(String(params.userId)) };
  if (params.unread) filter.readAt = null;

  const [total, unread, rows] = await Promise.all([
    Notification.countDocuments(filter),
    countUnreadNotifications(params.userId),
    Notification.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
  ]);

  return {
    items: rows.map(serializeNotification),
    meta: { ...buildMeta(page, limit, total), unread },
  };
}

export async function markNotificationRead(
  userId: string | Types.ObjectId,
  notificationId: string,
): Promise<void> {
  const result = await Notification.updateOne(
    { _id: notificationId, userId, readAt: null },
    { $set: { readAt: new Date() } },
  );
  if (!result.matchedCount) {
    const exists = await Notification.exists({ _id: notificationId, userId });
    if (!exists) throw Errors.notFound('Notification not found.');
  }
}

export async function markAllNotificationsRead(userId: string | Types.ObjectId): Promise<number> {
  const result = await Notification.updateMany(
    { userId, readAt: null },
    { $set: { readAt: new Date() } },
  );
  return result.modifiedCount;
}
