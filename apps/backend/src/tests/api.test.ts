import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

let replSet: MongoMemoryReplSet;
let app: Express;
let mongoose: typeof import('mongoose');
let models: typeof import('../models');
let runDeadlineReminders: typeof import('../jobs/deadlineReminder.job')['runDeadlineReminders'];

const PASSWORD = 'Secret123';

interface Account {
  user: { id: string; name: string; email: string; username: string };
  accessToken: string;
  refreshToken: string;
}

interface Ctx {
  owner: Account;
  member: Account;
  outsider: Account;
  groupId: string;
  periodId: string;
  memberUserId: string;
  ownerMemberId: string;
  categoryId: string;
}

const ctx = {} as Ctx;

function auth(req: any, token: string) {
  return req.set('Authorization', `Bearer ${token}`);
}

function idem(req: any, key: string) {
  return req.set('Idempotency-Key', key);
}

async function register(name: string, username: string): Promise<Account> {
  const response = await request(app)
    .post('/api/auth/register')
    .send({
      name,
      username,
      email: `${username}@test.hostelmate.app`,
      password: PASSWORD,
    })
    .expect(201);
  return response.body.data as Account;
}

async function createGroup(
  token: string,
  name: string,
  monthlyContributionMinor = 100_000,
): Promise<{ groupId: string; periodId: string }> {
  const created = await auth(request(app).post('/api/groups'), token)
    .send({
      name,
      description: 'Test hostel',
      currency: 'PKR',
      monthlyContributionMinor,
      contributionDeadlineDay: 10,
    })
    .expect(201);
  const groupId = created.body.data.group.id as string;
  const dashboard = await auth(request(app).get(`/api/groups/${groupId}/dashboard`), token).expect(200);
  return { groupId, periodId: dashboard.body.data.activePeriod.id as string };
}

async function getMember(token: string, groupId: string, userId: string) {
  const response = await auth(
    request(app).get(`/api/groups/${groupId}/members/${userId}`),
    token,
  ).expect(200);
  return response.body.data;
}

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  process.env.JWT_ACCESS_SECRET = 'test-access-secret-that-is-long-enough-for-validation';
  process.env.RATE_LIMIT_DISABLED = 'true';
  process.env.ENABLE_DEADLINE_JOB = 'false';
  process.env.PUSH_ENABLED = 'false';
  process.env.APP_TIMEZONE = 'Asia/Karachi';

  replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: 'wiredTiger' },
    binary: {
      systemBinary: 'C:\\Program Files\\MongoDB\\Server\\8.2\\bin\\mongod.exe',
    },
  });
  const uri = replSet.getUri();
  process.env.MONGODB_URI = uri;

  mongoose = (await import('mongoose')).default;
  const db = await import('../config/db');
  await db.connectDatabase(uri);
  const { createApp } = await import('../app');
  app = createApp();
  models = await import('../models');
  ({ runDeadlineReminders } = await import('../jobs/deadlineReminder.job'));

  await Promise.all(
    Object.values(models)
      .filter((value: any) => value && typeof value.init === 'function' && value.modelName)
      .map((model: any) => model.init()),
  );
}, 180_000);

afterAll(async () => {
  const db = await import('../config/db');
  await db.disconnectDatabase();
  await replSet.stop();
});

describe('HostelMate backend', () => {
  it('exposes a healthy API and validates input', async () => {
    const health = await request(app).get('/api/health').expect(200);
    expect(health.body.data.status).toBe('ok');
    expect(health.body.data.db).toBe('connected');

    const invalid = await request(app)
      .post('/api/auth/register')
      .send({ name: 'A', username: 'x', email: 'not-an-email', password: 'short' });
    expect(invalid.status, JSON.stringify(invalid.body)).toBe(422);
    expect(invalid.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('registers, refreshes with rotation and detects token reuse', async () => {
    ctx.owner = await register('Owner One', 'owner1');
    ctx.member = await register('Member One', 'member1');
    ctx.outsider = await register('Outsider One', 'outsider1');

    expect(ctx.owner.user.email).toBe('owner1@test.hostelmate.app');
    expect(ctx.owner.accessToken.split('.')).toHaveLength(3);

    const me = await auth(request(app).get('/api/users/me'), ctx.owner.accessToken).expect(200);
    expect(me.body.data.username).toBe('owner1');

    const refreshTokenId = ctx.owner.refreshToken.split('.')[0];
    await request(app)
      .post('/api/auth/refresh')
      .send({ refreshToken: `${refreshTokenId}.not-the-secret` })
      .expect(401);

    const firstRefresh = await request(app)
      .post('/api/auth/refresh')
      .send({ refreshToken: ctx.owner.refreshToken })
      .expect(200);
    const rotated = firstRefresh.body.data as Account;
    expect(rotated.refreshToken).not.toBe(ctx.owner.refreshToken);

    await request(app)
      .post('/api/auth/refresh')
      .send({ refreshToken: ctx.owner.refreshToken })
      .expect(401);

    await request(app)
      .post('/api/auth/refresh')
      .send({ refreshToken: rotated.refreshToken })
      .expect(401);

    const sessions = await auth(
      request(app).get('/api/auth/sessions'),
      ctx.owner.accessToken,
    ).expect(200);
    expect(Array.isArray(sessions.body.data)).toBe(true);
  });

  it('creates a hostel with wallet, categories and an opening period', async () => {
    const created = await createGroup(ctx.owner.accessToken, 'Sunrise Test Hostel');
    ctx.groupId = created.groupId;
    ctx.periodId = created.periodId;

    const dashboard = await auth(
      request(app).get(`/api/groups/${ctx.groupId}/dashboard`),
      ctx.owner.accessToken,
    ).expect(200);
    expect(dashboard.body.data.wallet.balanceMinor).toBe(0);
    expect(dashboard.body.data.memberCount).toBe(1);
    expect(dashboard.body.data.activePeriod.id).toBe(ctx.periodId);
    ctx.ownerMemberId = dashboard.body.data.membership.id;

    const categories = await auth(
      request(app).get(`/api/groups/${ctx.groupId}/categories`),
      ctx.owner.accessToken,
    ).expect(200);
    expect(categories.body.data.length).toBeGreaterThanOrEqual(14);
    ctx.categoryId = categories.body.data.find((category: any) => category.slug === 'vegetables').id;

    const list = await auth(request(app).get('/api/groups'), ctx.owner.accessToken).expect(200);
    expect(list.body.data).toHaveLength(1);
    expect(list.body.data[0].group.name).toBe('Sunrise Test Hostel');
  });

  it('keeps tenants isolated', async () => {
    const outsiderGroup = await createGroup(ctx.outsider.accessToken, 'Outsider Hostel');
    await auth(
      request(app).get(`/api/groups/${outsiderGroup.groupId}/dashboard`),
      ctx.owner.accessToken,
    ).expect(404);
    await auth(
      request(app).get(`/api/groups/${outsiderGroup.groupId}/transactions`),
      ctx.owner.accessToken,
    ).expect(404);
    await auth(
      request(app).get(`/api/groups/${outsiderGroup.groupId}/wallet`),
      ctx.owner.accessToken,
    ).expect(404);
  });

  it('invites and joins members with preview and duplicate protection', async () => {
    const invitation = await auth(
      request(app).post(`/api/groups/${ctx.groupId}/invitations`),
      ctx.owner.accessToken,
    )
      .send({ role: 'MEMBER', expiresInDays: 7, maxUses: 3 })
      .expect(201);
    const code = invitation.body.data.code as string;
    expect(invitation.body.data.shareUrl).toContain(code);

    const preview = await request(app).get(`/api/invitations/${code}/preview`).expect(200);
    expect(preview.body.data.group.name).toBe('Sunrise Test Hostel');
    expect(preview.body.data.alreadyMember).toBe(false);

    await auth(request(app).post('/api/invitations/join'), ctx.member.accessToken)
      .send({ code })
      .expect(201);

    await auth(request(app).post('/api/invitations/join'), ctx.member.accessToken)
      .send({ code })
      .expect(409);

    const members = await auth(
      request(app).get(`/api/groups/${ctx.groupId}/members`),
      ctx.owner.accessToken,
    ).expect(200);
    expect(members.body.data).toHaveLength(2);
    const member = members.body.data.find((entry: any) => entry.userId !== ctx.owner.user.id);
    ctx.memberUserId = member.userId;
    expect(member.role).toBe('MEMBER');
    expect(member.stats.expectedMinor).toBe(100_000);
    expect(member.stats.status).toBe('UNPAID');

    await auth(request(app).get(`/api/groups/${ctx.groupId}/invitations`), ctx.member.accessToken).expect(403);
  });

  it('enforces member permissions on money and admin actions', async () => {
    await auth(request(app).post(`/api/groups/${ctx.groupId}/expenses`), ctx.member.accessToken)
      .set('Idempotency-Key', 'member-expense-denied')
      .send({
        amountMinor: 1000,
        categoryId: ctx.categoryId,
        description: 'Not allowed',
        purchasedAt: new Date().toISOString(),
        purchasedById: ctx.memberUserId,
      })
      .expect(403);

    await auth(request(app).post(`/api/groups/${ctx.groupId}/wallet/adjustments`), ctx.member.accessToken)
      .set('Idempotency-Key', 'member-adjust-denied')
      .send({ direction: 'IN', amountMinor: 1000, reason: 'Should not work' })
      .expect(403);

    await auth(request(app).post(`/api/groups/${ctx.groupId}/admins`), ctx.member.accessToken)
      .send({ memberId: ctx.memberUserId, appointmentType: 'TEMPORARY' })
      .expect(403);

    await auth(request(app).get(`/api/groups/${ctx.groupId}/audit-logs`), ctx.member.accessToken).expect(403);
  });

  it('records partial contributions idempotently and blocks duplicate payments', async () => {
    await auth(request(app).post(`/api/groups/${ctx.groupId}/contributions`), ctx.owner.accessToken)
      .send({
        memberId: ctx.memberUserId,
        periodId: ctx.periodId,
        amountMinor: 40_000,
        paymentMethod: 'CASH',
      })
      .expect(400);

    const key = 'contribution-key-0001';
    const first = await auth(
      request(app).post(`/api/groups/${ctx.groupId}/contributions`),
      ctx.owner.accessToken,
    )
      .set('Idempotency-Key', key)
      .send({
        memberId: ctx.memberUserId,
        periodId: ctx.periodId,
        amountMinor: 40_000,
        paymentMethod: 'CASH',
      })
      .expect(201);
    expect(first.body.data.contribution.amountMinor).toBe(40_000);

    const replay = await auth(
      request(app).post(`/api/groups/${ctx.groupId}/contributions`),
      ctx.owner.accessToken,
    )
      .set('Idempotency-Key', key)
      .send({
        memberId: ctx.memberUserId,
        periodId: ctx.periodId,
        amountMinor: 40_000,
        paymentMethod: 'CASH',
      })
      .expect(200);
    expect(replay.body.data.replayed).toBe(true);
    expect(replay.body.data.contribution.id).toBe(first.body.data.contribution.id);

    const concurrentKey = 'contribution-key-0002';
    const body = {
      memberId: ctx.memberUserId,
      periodId: ctx.periodId,
      amountMinor: 10_000,
      paymentMethod: 'BANK_TRANSFER',
    };
    const [a, b] = await Promise.all([
      auth(request(app).post(`/api/groups/${ctx.groupId}/contributions`), ctx.owner.accessToken)
        .set('Idempotency-Key', concurrentKey)
        .send(body),
      auth(request(app).post(`/api/groups/${ctx.groupId}/contributions`), ctx.owner.accessToken)
        .set('Idempotency-Key', concurrentKey)
        .send(body),
    ]);
    expect([a.status, b.status].every((status) => status === 200 || status === 201)).toBe(true);
    expect(await models.Contribution.countDocuments({ idempotencyKey: concurrentKey })).toBe(1);

    const member = await getMember(ctx.owner.accessToken, ctx.groupId, ctx.memberUserId);
    expect(member.stats.paidMinor).toBe(50_000);
    expect(member.stats.remainingMinor).toBe(50_000);
    expect(member.stats.status).toBe('PARTIAL');

    const wallet = await auth(
      request(app).get(`/api/groups/${ctx.groupId}/wallet`),
      ctx.owner.accessToken,
    ).expect(200);
    expect(wallet.body.data.contributionsMinor).toBe(50_000);
    expect(wallet.body.data.balanceMinor).toBe(50_000);
  });

  it('lets members submit claims and admins approve them atomically', async () => {
    const pending = await auth(
      request(app).post(`/api/groups/${ctx.groupId}/payment-requests`),
      ctx.member.accessToken,
    )
      .set('Idempotency-Key', 'payment-claim-0001')
      .send({
        periodId: ctx.periodId,
        amountMinor: 50_000,
        paymentMethod: 'EASYPAISA',
        note: 'Remaining contribution',
      })
      .expect(201);
    const requestId = pending.body.data.request.id as string;

    await auth(
      request(app).post(`/api/groups/${ctx.groupId}/payment-requests`),
      ctx.member.accessToken,
    )
      .set('Idempotency-Key', 'payment-claim-0002')
      .send({ periodId: ctx.periodId, amountMinor: 10_000, paymentMethod: 'CASH' })
      .expect(409);

    const reviewKey = 'payment-review-0001';
    await auth(
      request(app).post(`/api/groups/${ctx.groupId}/payment-requests/${requestId}/review`),
      ctx.owner.accessToken,
    )
      .set('Idempotency-Key', reviewKey)
      .send({ action: 'APPROVE' })
      .expect(200);

    const replay = await auth(
      request(app).post(`/api/groups/${ctx.groupId}/payment-requests/${requestId}/review`),
      ctx.owner.accessToken,
    )
      .set('Idempotency-Key', reviewKey)
      .send({ action: 'APPROVE' })
      .expect(200);
    expect(replay.body.data.replayed).toBe(true);

    const member = await getMember(ctx.owner.accessToken, ctx.groupId, ctx.memberUserId);
    expect(member.stats.status).toBe('PAID');

    const wallet = await auth(
      request(app).get(`/api/groups/${ctx.groupId}/wallet`),
      ctx.owner.accessToken,
    ).expect(200);
    expect(wallet.body.data.balanceMinor).toBe(100_000);
  });

  it('records expenses, checks balance and reverses without deleting history', async () => {
    const body = {
      amountMinor: 25_000,
      categoryId: ctx.categoryId,
      description: 'Weekly vegetables',
      purchasedAt: new Date().toISOString(),
      purchasedById: ctx.memberUserId,
      paymentMethod: 'CASH',
    };

    const expense = await auth(
      request(app).post(`/api/groups/${ctx.groupId}/expenses`),
      ctx.owner.accessToken,
    )
      .set('Idempotency-Key', 'expense-key-0001')
      .send(body)
      .expect(201);
    const expenseId = expense.body.data.expense.id as string;

    const replay = await auth(
      request(app).post(`/api/groups/${ctx.groupId}/expenses`),
      ctx.owner.accessToken,
    )
      .set('Idempotency-Key', 'expense-key-0001')
      .send(body)
      .expect(200);
    expect(replay.body.data.replayed).toBe(true);
    expect(replay.body.data.expense.id).toBe(expenseId);

    const tooBig = await auth(
      request(app).post(`/api/groups/${ctx.groupId}/expenses`),
      ctx.owner.accessToken,
    )
      .set('Idempotency-Key', 'expense-key-too-big')
      .send({ ...body, amountMinor: 99_999_999, description: 'Too large' });
    expect(tooBig.status, JSON.stringify(tooBig.body)).toBe(422);
    expect(tooBig.body.error.code).toBe('INSUFFICIENT_FUNDS');

    const reversed = await auth(
      request(app).post(`/api/groups/${ctx.groupId}/expenses/${expenseId}/reverse`),
      ctx.owner.accessToken,
    )
      .set('Idempotency-Key', 'expense-reversal-0001')
      .send({ reason: 'Entered by mistake, refund received' })
      .expect(200);
    expect(reversed.body.data.type).toBe('REVERSAL');
    expect(reversed.body.data.adjusts).toBe('EXPENSE');

    const reversalReplay = await auth(
      request(app).post(`/api/groups/${ctx.groupId}/expenses/${expenseId}/reverse`),
      ctx.owner.accessToken,
    )
      .set('Idempotency-Key', 'expense-reversal-0001')
      .send({ reason: 'Entered by mistake, refund received' })
      .expect(200);
    expect(reversalReplay.body.data.id).toBe(reversed.body.data.id);

    await auth(
      request(app).post(`/api/groups/${ctx.groupId}/expenses/${expenseId}/reverse`),
      ctx.owner.accessToken,
    )
      .set('Idempotency-Key', 'expense-reversal-0002')
      .send({ reason: 'Duplicate reversal should fail' })
      .expect(409);

    const wallet = await auth(
      request(app).get(`/api/groups/${ctx.groupId}/wallet`),
      ctx.owner.accessToken,
    ).expect(200);
    expect(wallet.body.data.expensesMinor).toBe(0);
    expect(wallet.body.data.balanceMinor).toBe(100_000);

    const transactions = await auth(
      request(app).get(`/api/groups/${ctx.groupId}/transactions?limit=50`),
      ctx.owner.accessToken,
    ).expect(200);
    const expenseRows = transactions.body.data.filter((row: any) => row.type === 'EXPENSE');
    expect(expenseRows).toHaveLength(1);
    expect(expenseRows[0].status).toBe('REVERSED');
  });

  it('posts owner adjustments and verifies the ledger', async () => {
    const adjusted = await auth(
      request(app).post(`/api/groups/${ctx.groupId}/wallet/adjustments`),
      ctx.owner.accessToken,
    )
      .set('Idempotency-Key', 'adjustment-key-0001')
      .send({ direction: 'IN', amountMinor: 10_000, reason: 'Bank profit credited to the hostel' })
      .expect(201);
    expect(adjusted.body.data.type).toBe('ADJUSTMENT');

    const verification = await auth(
      request(app).get(`/api/groups/${ctx.groupId}/wallet/verify`),
      ctx.owner.accessToken,
    ).expect(200);
    expect(verification.body.data.valid).toBe(true);
    expect(verification.body.data.differenceMinor).toBe(0);
    expect(verification.body.data.cachedBalanceMinor).toBe(110_000);
  });

  it('prevents concurrent expenses from overspending a wallet', async () => {
    const group = await createGroup(ctx.owner.accessToken, 'Concurrent debit test');
    const groupId = new mongoose.Types.ObjectId(group.groupId);
    await models.Wallet.updateOne(
      { groupId },
      { $set: { openingBalanceMinor: 100_000, balanceMinor: 100_000 } },
    );
    const categories = await auth(
      request(app).get(`/api/groups/${group.groupId}/categories`),
      ctx.owner.accessToken,
    ).expect(200);
    const categoryId = categories.body.data.find((item: any) => item.slug === 'vegetables').id as string;
    const expense = {
      amountMinor: 80_000,
      categoryId,
      description: 'Competing debit',
      purchasedAt: new Date().toISOString(),
      purchasedById: ctx.owner.user.id,
      paymentMethod: 'CASH',
    };

    const results = await Promise.all([
      auth(request(app).post(`/api/groups/${group.groupId}/expenses`), ctx.owner.accessToken)
        .set('Idempotency-Key', 'overspend-race-one')
        .send(expense),
      auth(request(app).post(`/api/groups/${group.groupId}/expenses`), ctx.owner.accessToken)
        .set('Idempotency-Key', 'overspend-race-two')
        .send(expense),
    ]);

    expect(results.map((result) => result.status).sort()).toEqual([201, 422]);
    const wallet = await auth(
      request(app).get(`/api/groups/${group.groupId}/wallet`),
      ctx.owner.accessToken,
    ).expect(200);
    expect(wallet.body.data.balanceMinor).toBe(20_000);
    expect(wallet.body.data.expensesMinor).toBe(80_000);
    expect(wallet.body.data.transactionCount).toBe(1);
  });

  it('manages admins and protects ownership', async () => {
    const appointed = await auth(
      request(app).post(`/api/groups/${ctx.groupId}/admins`),
      ctx.owner.accessToken,
    )
      .send({
        memberId: ctx.memberUserId,
        appointmentType: 'PERMANENT',
        reason: 'Helping with daily expenses',
      })
      .expect(200);
    expect(appointed.body.data.admins).toHaveLength(1);
    expect(appointed.body.data.admins[0].userId).toBe(ctx.memberUserId);

    const member = await getMember(ctx.owner.accessToken, ctx.groupId, ctx.memberUserId);
    expect(member.effectiveRole).toBe('ADMIN');

    await auth(
      request(app).delete(`/api/groups/${ctx.groupId}/members/${ctx.owner.user.id}`),
      ctx.owner.accessToken,
    ).expect(403);

    await auth(
      request(app).post(`/api/groups/${ctx.groupId}/ownership-transfer`),
      ctx.member.accessToken,
    )
      .send({ memberId: ctx.memberUserId, confirmText: 'TRANSFER OWNERSHIP' })
      .expect(403);

    await auth(
      request(app).post(`/api/groups/${ctx.groupId}/ownership-transfer`),
      ctx.owner.accessToken,
    )
      .send({ memberId: ctx.memberUserId, confirmText: 'WRONG TEXT' })
      .expect(422);
  });

  it('produces reports and enforces report export settings', async () => {
    const report = await auth(
      request(app).get(`/api/groups/${ctx.groupId}/reports/summary?period=month`),
      ctx.owner.accessToken,
    ).expect(200);
    expect(report.body.data.totalContributionsMinor).toBe(100_000);
    expect(report.body.data.canExport).toBe(true);
    expect(report.body.data.daily.length).toBeGreaterThan(0);

    const csv = await auth(
      request(app).get(`/api/groups/${ctx.groupId}/reports/export?format=csv`),
      ctx.owner.accessToken,
    ).expect(200);
    expect(csv.headers['content-type']).toContain('text/csv');
    expect(csv.headers['content-disposition']).toContain('attachment');

    await auth(request(app).patch(`/api/groups/${ctx.groupId}`), ctx.owner.accessToken)
      .send({ settings: { adminReportExport: false } })
      .expect(200);

    await auth(
      request(app).get(`/api/groups/${ctx.groupId}/reports/export?format=csv`),
      ctx.member.accessToken,
    ).expect(403);

    await auth(
      request(app).get(`/api/groups/${ctx.groupId}/reports/export?format=csv`),
      ctx.owner.accessToken,
    ).expect(200);
  });

  it('supports notifications, audit logs and transaction audit trails', async () => {
    const notifications = await auth(
      request(app).get('/api/notifications'),
      ctx.member.accessToken,
    ).expect(200);
    expect(notifications.body.data.length).toBeGreaterThan(0);
    expect(notifications.body.meta.unread).toBeGreaterThan(0);
    const notificationId = notifications.body.data[0].id;

    await auth(
      request(app).post(`/api/notifications/${notificationId}/read`),
      ctx.member.accessToken,
    ).expect(200);

    const count = await auth(
      request(app).get('/api/notifications/unread-count'),
      ctx.member.accessToken,
    ).expect(200);
    expect(count.body.data.unread).toBeGreaterThanOrEqual(0);

    await auth(request(app).post('/api/notifications/read-all'), ctx.member.accessToken).expect(200);
    const cleared = await auth(
      request(app).get('/api/notifications/unread-count'),
      ctx.member.accessToken,
    ).expect(200);
    expect(cleared.body.data.unread).toBe(0);

    const audit = await auth(
      request(app).get(`/api/groups/${ctx.groupId}/audit-logs`),
      ctx.owner.accessToken,
    ).expect(200);
    expect(audit.body.data.length).toBeGreaterThan(0);

    const transactions = await auth(
      request(app).get(`/api/groups/${ctx.groupId}/transactions?type=CONTRIBUTION&limit=5`),
      ctx.owner.accessToken,
    ).expect(200);
    const transactionId = transactions.body.data[0].id;

    const detail = await auth(
      request(app).get(`/api/groups/${ctx.groupId}/transactions/${transactionId}`),
      ctx.owner.accessToken,
    ).expect(200);
    expect(detail.body.data.auditTrail.length).toBeGreaterThan(0);

    const invitation = await auth(
      request(app).post(`/api/groups/${ctx.groupId}/invitations`),
      ctx.owner.accessToken,
    )
      .send({ role: 'MEMBER', expiresInDays: 7, maxUses: 1 })
      .expect(201);
    await auth(request(app).post('/api/invitations/join'), ctx.outsider.accessToken)
      .send({ code: invitation.body.data.code })
      .expect(201);

    const memberDetail = await auth(
      request(app).get(`/api/groups/${ctx.groupId}/transactions/${transactionId}`),
      ctx.outsider.accessToken,
    ).expect(200);
    expect(memberDetail.body.data.auditTrail).toBeUndefined();
  });

  it('uploads a profile image through the configured driver', async () => {
    await auth(request(app).post('/api/uploads?purpose=avatar'), ctx.owner.accessToken)
      .attach('file', Buffer.from('not a PNG image'), {
        filename: 'avatar.png',
        contentType: 'image/png',
      })
      .expect(400);

    const response = await auth(request(app).post('/api/uploads?purpose=avatar'), ctx.owner.accessToken)
      .attach('file', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), {
        filename: 'avatar.png',
        contentType: 'image/png',
      })
      .expect(201);
    expect(response.body.data.provider).toBe('local');
    expect(response.body.data.url).toContain('/uploads/');

    await request(app)
      .post('/api/uploads?purpose=avatar')
      .attach('file', Buffer.from([0x89, 0x50, 0x4e, 0x47]), {
        filename: 'avatar.png',
        contentType: 'image/png',
      })
      .expect(401);

    const filename = String(response.body.data.url).split('/uploads/')[1];
    const fs = await import('node:fs/promises');
    const path = await import('node:path');
    await fs.unlink(path.resolve(process.cwd(), 'uploads', filename)).catch(() => undefined);
  });

  it('sends deadline reminders once per period and day', async () => {
    const { dayjs, TIMEZONE } = await import('../utils/dates');
    await models.ContributionPeriod.updateOne(
      { _id: ctx.periodId },
      { $set: { deadline: dayjs().tz(TIMEZONE).add(1, 'day').toDate() } },
    );

    const first = await runDeadlineReminders();
    expect(first.reminded).toBeGreaterThan(0);

    const second = await runDeadlineReminders();
    expect(second.reminded).toBe(0);

    const ownerNotifications = await models.Notification.find({
      userId: ctx.owner.user.id,
      type: 'CONTRIBUTION_DUE_SOON',
    }).lean();
    expect(ownerNotifications.length).toBe(1);
  });

  it('transfers ownership with confirmation and keeps one authoritative owner', async () => {
    const transferred = await auth(
      request(app).post(`/api/groups/${ctx.groupId}/ownership-transfer`),
      ctx.owner.accessToken,
    )
      .send({
        memberId: ctx.memberUserId,
        confirmText: 'TRANSFER OWNERSHIP',
        reason: 'Handing over before moving out',
      })
      .expect(200);

    expect(transferred.body.data.owner.userId).toBe(ctx.memberUserId);
    expect(transferred.body.data.admins.some((entry: any) => entry.userId === ctx.owner.user.id)).toBe(
      true,
    );

    const newOwnerVerify = await auth(
      request(app).get(`/api/groups/${ctx.groupId}/wallet/verify`),
      ctx.member.accessToken,
    ).expect(200);
    expect(newOwnerVerify.body.data.valid).toBe(true);

    const oldOwnerAdjust = await auth(
      request(app).post(`/api/groups/${ctx.groupId}/wallet/adjustments`),
      ctx.owner.accessToken,
    )
      .set('Idempotency-Key', 'old-owner-adjustment')
      .send({ direction: 'IN', amountMinor: 1000, reason: 'Old owner must not adjust' })
      .expect(403);
    expect(oldOwnerAdjust.body.error.code).toBe('FORBIDDEN');
  });
});
