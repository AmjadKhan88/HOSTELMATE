import type { Request } from 'express';
import { Types } from 'mongoose';
import { formatMoney } from '@hostelmate/shared';
import { connectDatabase, disconnectDatabase } from '../config/db';
import { logger } from '../config/logger';
import { User } from '../models/user.model';
import { Group } from '../models/group.model';
import { GroupMembership } from '../models/membership.model';
import { Wallet } from '../models/wallet.model';
import { Transaction } from '../models/transaction.model';
import { Contribution } from '../models/contribution.model';
import { ContributionPeriod } from '../models/contributionPeriod.model';
import { PaymentRequest } from '../models/paymentRequest.model';
import { Expense } from '../models/expense.model';
import { ExpenseCategory } from '../models/expenseCategory.model';
import { Invitation } from '../models/invitation.model';
import { AdminTransfer } from '../models/adminTransfer.model';
import { AuditLog } from '../models/auditLog.model';
import { Notification } from '../models/notification.model';
import { hashPassword } from '../services/auth.service';
import { createGroup } from '../services/group.service';
import { appointAdmin } from '../services/admin.service';
import { applyContributionInSession } from '../services/contribution.service';
import { recordExpense } from '../services/expense.service';
import { verifyWallet } from '../services/ledger.service';
import { withTransaction } from '../utils/transaction';
import { dayjs, TIMEZONE } from '../utils/dates';

const DEMO_GROUP_NAME = 'Sunrise Residency';
const DEMO_PASSWORD = 'Demo@1234';
const MONTHLY_MINOR = 500_000;

interface DemoMember {
  name: string;
  username: string;
  email: string;
  nickname?: string;
  role: 'OWNER' | 'ADMIN' | 'MEMBER';
}

const MEMBERS: DemoMember[] = [
  {
    name: 'Hamza Tariq',
    username: 'hamza',
    email: 'hamza@demo.hostelmate.app',
    role: 'OWNER',
  },
  {
    name: 'Bilal Ahmed',
    username: 'bilal',
    email: 'bilal@demo.hostelmate.app',
    nickname: 'Bilal',
    role: 'ADMIN',
  },
  {
    name: 'Usman Malik',
    username: 'usman',
    email: 'usman@demo.hostelmate.app',
    role: 'ADMIN',
  },
  {
    name: 'Zainab Ali',
    username: 'zainab',
    email: 'zainab@demo.hostelmate.app',
    role: 'MEMBER',
  },
  {
    name: 'Fatima Noor',
    username: 'fatima',
    email: 'fatima@demo.hostelmate.app',
    role: 'MEMBER',
  },
  {
    name: 'Ali Raza',
    username: 'ali',
    email: 'ali@demo.hostelmate.app',
    role: 'MEMBER',
  },
];

const fakeRequest = {
  ip: '127.0.0.1',
  get: () => 'seed-script',
  headers: {},
  header: () => undefined,
} as unknown as Request;

async function resetDemoGroup(group: Awaited<ReturnType<typeof Group.findOne>>): Promise<void> {
  if (!group) return;
  const groupId = group._id;
  logger.warn({ groupId: String(groupId) }, 'Resetting demo group data');
  await Promise.all([
    Transaction.deleteMany({ groupId }),
    Contribution.deleteMany({ groupId }),
    ContributionPeriod.deleteMany({ groupId }),
    PaymentRequest.deleteMany({ groupId }),
    Expense.deleteMany({ groupId }),
    ExpenseCategory.deleteMany({ groupId }),
    Invitation.deleteMany({ groupId }),
    AdminTransfer.deleteMany({ groupId }),
    AuditLog.deleteMany({ groupId }),
    Notification.deleteMany({ groupId }),
    Wallet.deleteMany({ groupId }),
    GroupMembership.deleteMany({ groupId }),
  ]);
  await Group.deleteOne({ _id: groupId });
}

async function ensureUsers(): Promise<Map<string, any>> {
  const passwordHash = await hashPassword(DEMO_PASSWORD);
  const users = new Map<string, any>();

  for (const member of MEMBERS) {
    const user = await User.findOneAndUpdate(
      { email: member.email },
      {
        $set: {
          name: member.name,
          username: member.username,
          email: member.email,
          phone: null,
          passwordHash,
          passwordUpdatedAt: new Date(),
          isActive: true,
        },
      },
      { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true },
    );
    users.set(member.username, user);
  }
  return users;
}

async function addHistory(params: {
  group: any;
  ownerId: string;
  users: Map<string, any>;
}): Promise<void> {
  const { group, users, ownerId } = params;
  const owner = users.get('hamza');
  const bilal = users.get('bilal');
  const usman = users.get('usman');
  const zainab = users.get('zainab');
  const fatima = users.get('fatima');
  const ali = users.get('ali');

  const activePeriod = await ContributionPeriod.findOne({
    groupId: group._id,
    status: 'OPEN',
  }).sort({ startsAt: -1 });

  const now = dayjs().tz(TIMEZONE);
  const months = [2, 1].map((offset) => {
    const base = now.subtract(offset, 'month');
    return {
      title: `${base.format('MMMM YYYY')} Contribution`,
      startsAt: base.startOf('month').toDate(),
      deadline: base.date(10).endOf('day').toDate(),
    };
  });

  const previousPeriods = await ContributionPeriod.insertMany(
    months.map((month) => ({
      groupId: group._id,
      title: month.title,
      periodType: 'MONTHLY',
      defaultAmountMinor: MONTHLY_MINOR,
      currency: group.currency,
      startsAt: month.startsAt,
      deadline: month.deadline,
      status: 'CLOSED',
      overrides: [],
      createdBy: new Types.ObjectId(ownerId),
      closedAt: month.deadline,
    })),
  );

  const periods = [...previousPeriods, activePeriod].filter(Boolean);
  const paidAmounts: Record<string, number[]> = {
    [String(previousPeriods[0]?._id)]: [
      MONTHLY_MINOR,
      MONTHLY_MINOR,
      MONTHLY_MINOR,
      MONTHLY_MINOR,
      250_000,
      0,
    ],
    [String(previousPeriods[1]?._id)]: [
      MONTHLY_MINOR,
      MONTHLY_MINOR,
      MONTHLY_MINOR,
      375_000,
      MONTHLY_MINOR,
      250_000,
    ],
    ...(activePeriod
      ? {
          [String(activePeriod._id)]: [
            MONTHLY_MINOR,
            MONTHLY_MINOR,
            250_000,
            MONTHLY_MINOR,
            250_000,
            0,
          ],
        }
      : {}),
  };

  const members = [owner, bilal, usman, zainab, fatima, ali];
  const methods = ['EASYPAISA', 'BANK_TRANSFER', 'CASH', 'JAZZCASH', 'EASYPAISA', 'CASH'] as const;

  await withTransaction(async (session) => {
    for (const [periodIndex, period] of periods.entries()) {
      if (!period) continue;
      const amounts = paidAmounts[String(period._id)] ?? [];
      for (const [memberIndex, member] of members.entries()) {
        const amount = amounts[memberIndex] ?? 0;
        if (!member || amount <= 0) continue;
        const day = 3 + memberIndex + periodIndex;
        const occurredAt = dayjs(period.startsAt)
          .tz(TIMEZONE)
          .date(Math.min(day, 27))
          .hour(18)
          .minute(30)
          .toDate();
        if (occurredAt.getTime() > Date.now()) continue;

        await applyContributionInSession({
          session,
          group,
          memberUser: member,
          period,
          amountMinor: amount,
          paymentMethod: methods[memberIndex] ?? 'CASH',
          description: `${period.title}${amount < MONTHLY_MINOR ? ' (part payment)' : ''}`,
          occurredAt,
          actorId: ownerId,
          idempotencyKey: `seed-contribution-${period._id}-${member._id}`,
        });
      }
    }
  });

  const categories = await ExpenseCategory.find({ groupId: group._id }).lean();
  const categoryBySlug = new Map(categories.map((category) => [category.slug, category]));
  const expensePlan = [
    { monthsAgo: 2, day: 5, slug: 'vegetables', amount: 410_000, description: 'Weekly vegetables and fruit', buyer: bilal },
    { monthsAgo: 2, day: 12, slug: 'chicken', amount: 360_000, description: 'Chicken and mutton for the week', buyer: usman },
    { monthsAgo: 2, day: 20, slug: 'gas', amount: 220_000, description: 'LPG cylinder refill', buyer: zainab },
    { monthsAgo: 1, day: 4, slug: 'flour', amount: 185_000, description: 'Flour, rice and cooking oil', buyer: fatima },
    { monthsAgo: 1, day: 11, slug: 'vegetables', amount: 455_000, description: 'Monthly grocery run', buyer: bilal },
    { monthsAgo: 1, day: 18, slug: 'cleaning-products', amount: 145_000, description: 'Cleaning supplies and detergent', buyer: ali },
    { monthsAgo: 1, day: 24, slug: 'water', amount: 160_000, description: 'Water delivery for two weeks', buyer: usman },
    { monthsAgo: 0, day: 3, slug: 'rice', amount: 280_000, description: 'Rice, lentils and spices', buyer: zainab },
    { monthsAgo: 0, day: 6, slug: 'milk', amount: 120_000, description: 'Milk and breakfast items', buyer: fatima },
  ] as const;

  for (const [index, plan] of expensePlan.entries()) {
    const category = categoryBySlug.get(plan.slug);
    const buyer = plan.buyer;
    if (!category || !buyer) continue;
    const purchasedAt = now
      .subtract(plan.monthsAgo, 'month')
      .date(plan.day)
      .hour(17)
      .minute(0)
      .toDate();
    if (purchasedAt.getTime() > Date.now()) continue;
    await recordExpense({
      group,
      actorId: String(bilal?._id ?? ownerId),
      input: {
        amountMinor: plan.amount,
        categoryId: String(category._id),
        description: plan.description,
        purchasedAt: purchasedAt.toISOString(),
        purchasedById: String(buyer._id),
        paymentMethod: index % 2 === 0 ? 'CASH' : 'EASYPAISA',
      },
      idempotencyKey: `seed-expense-${index}-${category.slug}`,
      req: fakeRequest,
    });
  }

  await PaymentRequest.create({
    groupId: group._id,
    memberId: fatima?._id,
    periodId: activePeriod?._id ?? null,
    periodTitle: activePeriod?.title ?? null,
    amountMinor: 250_000,
    currency: group.currency,
    paymentMethod: 'EASYPAISA',
    note: 'Sent the remaining amount after Friday prayer. Screenshot attached in person.',
    status: 'PENDING',
    idempotencyKey: `seed-payment-request-${group._id}`,
  });

  await PaymentRequest.create({
    groupId: group._id,
    memberId: ali?._id,
    periodId: previousPeriods[0]?._id ?? null,
    periodTitle: previousPeriods[0]?.title ?? null,
    amountMinor: 250_000,
    currency: group.currency,
    paymentMethod: 'JAZZCASH',
    note: 'Claim for the remaining half of the contribution.',
    status: 'REJECTED',
    reviewedBy: bilal?._id,
    reviewedAt: dayjs().subtract(25, 'day').toDate(),
    rejectionReason: 'Transfer was not received in the hostel account. Please share the transaction ID.',
  });
}

async function seed(): Promise<void> {
  const reset = process.argv.includes('--reset');
  await connectDatabase();

  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to seed a production database.');
  }

  const existing = await Group.findOne({ name: DEMO_GROUP_NAME });
  if (existing && !reset) {
    logger.info(
      { groupId: String(existing._id) },
      'Demo data already exists. Re-run with --reset to rebuild it.',
    );
    printCredentials(existing);
    await disconnectDatabase();
    return;
  }
  if (existing) await resetDemoGroup(existing);

  const users = await ensureUsers();
  const owner = users.get('hamza');
  if (!owner) throw new Error('Could not create the demo owner.');

  const created = await createGroup({
    userId: String(owner._id),
    input: {
      name: DEMO_GROUP_NAME,
      description: 'A friendly co-living hostel for students and young professionals.',
      currency: 'PKR',
      monthlyContributionMinor: MONTHLY_MINOR,
      contributionDeadlineDay: 10,
    },
    req: fakeRequest,
  });
  const group = await Group.findById(created.group.id);
  if (!group) throw new Error('Could not create the demo group.');

  const memberUsers = MEMBERS.filter((member) => member.role !== 'OWNER')
    .map((member) => users.get(member.username))
    .filter(Boolean);

  await GroupMembership.insertMany(
    memberUsers.map((user) => ({
      groupId: group._id,
      userId: user._id,
      role: 'MEMBER',
      isOriginalOwner: false,
      status: 'ACTIVE',
      joinedAt: dayjs().subtract(3, 'month').toDate(),
      invitedBy: owner._id,
    })),
  );

  const bilal = users.get('bilal');
  const usman = users.get('usman');
  if (bilal) {
    await appointAdmin({
      group,
      actorId: String(owner._id),
      actorRole: 'OWNER',
      input: {
        memberId: String(bilal._id),
        appointmentType: 'PERMANENT',
        reason: 'Taking care of the hostel wallet day to day.',
      },
      req: fakeRequest,
    });
  }
  if (usman) {
    await appointAdmin({
      group,
      actorId: String(owner._id),
      actorRole: 'OWNER',
      input: {
        memberId: String(usman._id),
        appointmentType: 'TEMPORARY',
        expiresAt: dayjs().add(5, 'day').toDate().toISOString(),
        reason: 'Covering while the owner is travelling.',
      },
      req: fakeRequest,
    });
  }

  await addHistory({ group, ownerId: String(owner._id), users });

  await Invitation.create({
    groupId: group._id,
    code: 'SUNRISE8',
    role: 'MEMBER',
    createdBy: owner._id,
    expiresAt: dayjs().add(14, 'day').toDate(),
    maxUses: 10,
    uses: 0,
    status: 'ACTIVE',
  });

  const verified = await verifyWallet(String(group._id));
  const wallet = await Wallet.findOne({ groupId: group._id }).lean();

  logger.info(
    {
      wallet: wallet?.balanceMinor ?? 0,
      ledgerValid: verified.valid,
      transactions: verified.transactionCount,
    },
    'Demo data created',
  );
  printCredentials(group);
  await disconnectDatabase();
}

function printCredentials(group: any): void {
  const line = '─'.repeat(64);
  // eslint-disable-next-line no-console
  console.log(`
${line}
  HostelMate demo is ready
${line}
  Group        ${group?.name ?? DEMO_GROUP_NAME}
  Invite code  SUNRISE8

  Owner        hamza@demo.hostelmate.app   / ${DEMO_PASSWORD}
  Admin        bilal@demo.hostelmate.app   / ${DEMO_PASSWORD}
  Temp admin   usman@demo.hostelmate.app   / ${DEMO_PASSWORD}
  Member       zainab@demo.hostelmate.app  / ${DEMO_PASSWORD}
  Member       fatima@demo.hostelmate.app  / ${DEMO_PASSWORD}
  Member       ali@demo.hostelmate.app     / ${DEMO_PASSWORD}
${line}
  Monthly contribution: ${formatMoney(MONTHLY_MINOR, 'PKR')} · Deadline day: 10
${line}
`);
}

void seed()
  .then(() => process.exit(0))
  .catch(async (error) => {
    logger.fatal({ err: error }, 'Seed failed');
    await disconnectDatabase().catch(() => undefined);
    process.exit(1);
  });
