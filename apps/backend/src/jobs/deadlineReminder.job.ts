import { Types } from 'mongoose';
import { formatDate, formatMoney } from '@hostelmate/shared';
import { logger } from '../config/logger';
import { ContributionPeriod } from '../models/contributionPeriod.model';
import { Group } from '../models/group.model';
import { GroupMembership } from '../models/membership.model';
import { Notification } from '../models/notification.model';
import { User } from '../models/user.model';
import { addDays, dateKey } from '../utils/dates';
import { buildPeriodMemberStatuses } from '../services/memberStats.service';
import { notifyUsers } from '../services/notification.service';

const DUE_SOON_DAYS = 3;
const OVERDUE_LOOKBACK_DAYS = 7;
let running = false;

function notificationCopy(params: {
  overdue: boolean;
  groupName: string;
  periodTitle: string;
  remainingMinor: number;
  currency: string;
  deadline: Date;
}): { type: 'CONTRIBUTION_DUE_SOON' | 'CONTRIBUTION_OVERDUE'; title: string; body: string } {
  const amount = formatMoney(params.remainingMinor, params.currency);
  if (params.overdue) {
    return {
      type: 'CONTRIBUTION_OVERDUE',
      title: 'Contribution overdue',
      body: `${amount} is still due for ${params.periodTitle} in ${params.groupName}. The deadline was ${formatDate(params.deadline)}.`,
    };
  }
  return {
    type: 'CONTRIBUTION_DUE_SOON',
    title: 'Contribution due soon',
    body: `${amount} is due for ${params.periodTitle} in ${params.groupName} by ${formatDate(params.deadline)}.`,
  };
}

export async function runDeadlineReminders(now = new Date()): Promise<{ reminded: number; periods: number }> {
  if (running) return { reminded: 0, periods: 0 };
  running = true;
  let reminded = 0;
  let periodCount = 0;

  try {
    const periods = await ContributionPeriod.find({
      status: 'OPEN',
      deadline: {
        $gte: addDays(now, -OVERDUE_LOOKBACK_DAYS),
        $lte: addDays(now, DUE_SOON_DAYS),
      },
    }).lean();

    for (const period of periods) {
      const group = await Group.findById(period.groupId).lean();
      if (!group || group.status !== 'ACTIVE') continue;
      if (group.settings?.notifications?.deadlineReminders === false) continue;

      const memberships = await GroupMembership.find({
        groupId: group._id,
        status: 'ACTIVE',
      }).lean();
      const users = await User.find({
        _id: { $in: memberships.map((membership) => membership.userId) },
      })
        .select('name avatarUrl')
        .lean();

      const statuses = await buildPeriodMemberStatuses({ period, memberships, users });
      const overdue = new Date(period.deadline).getTime() < now.getTime();
      const kind = overdue ? 'overdue' : 'due-soon';
      const key = `${String(period._id)}:${kind}:${dateKey(now)}`;
      periodCount += 1;

      for (const status of statuses) {
        if (status.remainingMinor <= 0) continue;
        const userId = new Types.ObjectId(status.userId);
        const alreadySent = await Notification.exists({
          userId,
          groupId: group._id,
          'data.reminderKey': key,
        });
        if (alreadySent) continue;

        const copy = notificationCopy({
          overdue,
          groupName: group.name,
          periodTitle: period.title,
          remainingMinor: status.remainingMinor,
          currency: group.currency,
          deadline: period.deadline,
        });

        await notifyUsers({
          userIds: [userId],
          groupId: group._id,
          type: copy.type,
          title: copy.title,
          body: copy.body,
          data: {
            reminderKey: key,
            periodId: String(period._id),
            groupId: String(group._id),
          },
        });
        reminded += 1;
      }
    }

    if (periodCount) {
      logger.info({ reminded, periods: periodCount }, 'Deadline reminders processed');
    }
    return { reminded, periods: periodCount };
  } catch (error) {
    logger.error({ err: error }, 'Deadline reminder job failed');
    throw error;
  } finally {
    running = false;
  }
}

let timer: NodeJS.Timeout | null = null;
let initialTimer: NodeJS.Timeout | null = null;

export function startDeadlineJob(): void {
  if (timer) return;
  const SIX_HOURS = 6 * 60 * 60 * 1000;
  initialTimer = setTimeout(() => {
    initialTimer = null;
    void runDeadlineReminders();
  }, 30_000);
  initialTimer.unref();
  timer = setInterval(() => {
    void runDeadlineReminders();
  }, SIX_HOURS);
  timer.unref();
  logger.info('Deadline reminder job started');
}

export function stopDeadlineJob(): void {
  if (initialTimer) {
    clearTimeout(initialTimer);
    initialTimer = null;
  }
  if (!timer) return;
  clearInterval(timer);
  timer = null;
  logger.info('Deadline reminder job stopped');
}
