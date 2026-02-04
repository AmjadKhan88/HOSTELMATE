import { Types } from 'mongoose';
import type { Request } from 'express';
import {
  formatMoney,
  type CreatePaymentRequestInput,
  type EffectiveRole,
  type PaymentRequestStatus,
} from '@hostelmate/shared';
import { PaymentRequest } from '../models/paymentRequest.model';
import { ContributionPeriod } from '../models/contributionPeriod.model';
import { GroupMembership } from '../models/membership.model';
import { User } from '../models/user.model';
import { Contribution } from '../models/contribution.model';
import { Errors, isDuplicateKeyError } from '../utils/errors';
import { buildMeta, getPaging, parseDate } from '../utils/api';
import { withTransaction } from '../utils/transaction';
import { recordAudit } from './audit.service';
import { notifyAdmins, notifyUsers } from './notification.service';
import { applyContributionInSession } from './contribution.service';
import { serializeContribution, serializePaymentRequest } from './serializers';

type AnyDoc = Record<string, any>;

async function loadRequest(id: string): Promise<AnyDoc | null> {
  return PaymentRequest.findById(id)
    .populate('memberId', 'name username avatarUrl')
    .populate('reviewedBy', 'name username avatarUrl')
    .lean() as Promise<AnyDoc | null>;
}

export async function createPaymentRequest(params: {
  group: AnyDoc;
  actorId: string;
  input: CreatePaymentRequestInput;
  idempotencyKey: string;
  req: Request;
}) {
  if (params.idempotencyKey) {
    const existing = await PaymentRequest.findOne({
      groupId: params.group._id,
      idempotencyKey: params.idempotencyKey,
    })
      .populate('memberId', 'name username avatarUrl')
      .populate('reviewedBy', 'name username avatarUrl')
      .lean();
    if (existing) {
      return { request: serializePaymentRequest(existing), replayed: true };
    }
  }

  const membership = await GroupMembership.findOne({
    groupId: params.group._id,
    userId: params.actorId,
    status: 'ACTIVE',
  }).lean();
  if (!membership) throw Errors.forbidden('You are not an active member of this hostel.');

  let period: AnyDoc | null = null;
  if (params.input.periodId) {
    period = await ContributionPeriod.findOne({
      _id: params.input.periodId,
      groupId: params.group._id,
    }).lean();
    if (!period) throw Errors.validation('Contribution period not found.', { field: 'periodId' });
    if (period.status === 'CLOSED') {
      throw Errors.conflict('This contribution period is closed.');
    }
  }

  const duplicatePending = await PaymentRequest.exists({
    groupId: params.group._id,
    memberId: params.actorId,
    periodId: period?._id ?? null,
    status: 'PENDING',
  });
  if (duplicatePending) {
    throw Errors.conflict(
      'You already have a pending payment request for this period. Wait for an admin to review it.',
    );
  }

  try {
    const request = await PaymentRequest.create({
      groupId: params.group._id,
      memberId: new Types.ObjectId(params.actorId),
      periodId: period?._id ?? null,
      periodTitle: period?.title ?? null,
      amountMinor: params.input.amountMinor,
      currency: params.group.currency,
      paymentMethod: params.input.paymentMethod,
      note: params.input.note || null,
      proofUrl: params.input.proofUrl || null,
      status: 'PENDING',
      idempotencyKey: params.idempotencyKey || null,
    });

    await recordAudit({
      groupId: params.group._id,
      actorId: params.actorId,
      action: 'PAYMENT_REQUEST_SUBMITTED',
      entityType: 'PaymentRequest',
      entityId: String(request._id),
      metadata: { amountMinor: request.amountMinor, periodId: period ? String(period._id) : null },
      req: params.req,
    });

    await notifyAdmins(params.group._id, {
      type: 'PAYMENT_REQUEST_SUBMITTED',
      title: 'Payment awaiting approval',
      body: `${formatMoney(request.amountMinor, params.group.currency)} payment claim was submitted and needs review.`,
      data: {
        groupId: String(params.group._id),
        requestId: String(request._id),
      },
      excludeUserId: params.actorId,
    });

    const populated = await loadRequest(String(request._id));
    return { request: serializePaymentRequest(populated ?? request.toObject()), replayed: false };
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      const existing = await PaymentRequest.findOne({
        groupId: params.group._id,
        idempotencyKey: params.idempotencyKey,
      })
        .populate('memberId', 'name username avatarUrl')
        .populate('reviewedBy', 'name username avatarUrl')
        .lean();
      if (existing) return { request: serializePaymentRequest(existing), replayed: true };
      throw Errors.duplicateRequest('This payment request was already submitted.');
    }
    throw error;
  }
}

export async function listPaymentRequests(params: {
  groupId: string;
  actorId: string;
  role: EffectiveRole;
  query: {
    page?: number;
    limit?: number;
    status?: PaymentRequestStatus;
    memberId?: string;
  };
}) {
  const { page, limit, skip } = getPaging(params.query);
  const filter: Record<string, unknown> = { groupId: new Types.ObjectId(params.groupId) };
  if (params.role === 'MEMBER') {
    filter.memberId = new Types.ObjectId(params.actorId);
  } else if (params.query.memberId) {
    filter.memberId = new Types.ObjectId(params.query.memberId);
  }
  if (params.query.status) filter.status = params.query.status;

  const [total, rows] = await Promise.all([
    PaymentRequest.countDocuments(filter),
    PaymentRequest.find(filter)
      .sort({ status: 1, createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('memberId', 'name username avatarUrl')
      .populate('reviewedBy', 'name username avatarUrl')
      .lean(),
  ]);

  return {
    items: rows.map(serializePaymentRequest),
    meta: buildMeta(page, limit, total),
  };
}

export async function getPendingPaymentRequestCount(groupId: string): Promise<number> {
  return PaymentRequest.countDocuments({
    groupId: new Types.ObjectId(groupId),
    status: 'PENDING',
  });
}

export async function reviewPaymentRequest(params: {
  group: AnyDoc;
  actorId: string;
  requestId: string;
  action: 'APPROVE' | 'REJECT';
  reason?: string;
  occurredAt?: string;
  idempotencyKey: string;
  req: Request;
}) {
  const occurredAt = params.occurredAt
    ? parseDate(params.occurredAt, 'payment date')
    : new Date();

  const result = await withTransaction(async (session) => {
    const request = await PaymentRequest.findOne({
      _id: params.requestId,
      groupId: params.group._id,
    }).session(session);
    if (!request) throw Errors.notFound('Payment request not found.');

    if (request.status === 'APPROVED' && params.action === 'APPROVE') {
      return { request, replayed: true, contribution: null };
    }
    if (request.status === 'REJECTED' && params.action === 'REJECT') {
      return { request, replayed: true, contribution: null };
    }
    if (request.status !== 'PENDING') {
      throw Errors.conflict(`This payment request is already ${request.status.toLowerCase()}.`);
    }

    if (params.action === 'REJECT') {
      const reason = params.reason?.trim();
      if (!reason) {
        throw Errors.validation('Add a short reason so the member understands the decision.', {
          field: 'reason',
        });
      }
      request.status = 'REJECTED';
      request.reviewedBy = new Types.ObjectId(params.actorId);
      request.reviewedAt = new Date();
      request.rejectionReason = reason;
      await request.save({ session });
      await recordAudit(
        {
          groupId: params.group._id,
          actorId: params.actorId,
          action: 'PAYMENT_REQUEST_REJECTED',
          entityType: 'PaymentRequest',
          entityId: String(request._id),
          reason,
          metadata: { amountMinor: request.amountMinor },
        },
        session,
      );
      return { request, replayed: false, contribution: null };
    }

    const memberUser = await User.findById(request.memberId).session(session).lean();
    if (!memberUser) throw Errors.notFound('The member for this request no longer exists.');
    const period = request.periodId
      ? await ContributionPeriod.findById(request.periodId).session(session).lean()
      : null;

    const applied = await applyContributionInSession({
      session,
      group: params.group,
      memberUser,
      period,
      amountMinor: request.amountMinor,
      paymentMethod: request.paymentMethod,
      description: `Approved payment claim${request.periodTitle ? ` · ${request.periodTitle}` : ''}`,
      occurredAt,
      receiptUrl: request.proofUrl ?? null,
      actorId: params.actorId,
      idempotencyKey: `pr-${request._id}`,
    });

    request.status = 'APPROVED';
    request.reviewedBy = new Types.ObjectId(params.actorId);
    request.reviewedAt = new Date();
    request.contributionId = applied.contribution._id;
    await request.save({ session });

    await recordAudit(
      {
        groupId: params.group._id,
        actorId: params.actorId,
        action: 'PAYMENT_REQUEST_APPROVED',
        entityType: 'PaymentRequest',
        entityId: String(request._id),
        metadata: {
          amountMinor: request.amountMinor,
          contributionId: String(applied.contribution._id),
          memberId: String(request.memberId),
        },
      },
      session,
    );

    return { request, replayed: false, contribution: applied.contribution };
  });

  const populated = await loadRequest(params.requestId);

  if (!result.replayed) {
    if (params.action === 'APPROVE') {
      await notifyUsers({
        userIds: [result.request.memberId],
        groupId: params.group._id,
        type: 'PAYMENT_REQUEST_APPROVED',
        title: 'Payment approved',
        body: `${formatMoney(result.request.amountMinor, params.group.currency)} was confirmed and added to the group wallet.`,
        data: { groupId: String(params.group._id), requestId: String(result.request._id) },
        excludeUserId: params.actorId,
      });
    } else {
      await notifyUsers({
        userIds: [result.request.memberId],
        groupId: params.group._id,
        type: 'PAYMENT_REQUEST_REJECTED',
        title: 'Payment claim needs attention',
        body: `Your payment claim was not approved. ${result.request.rejectionReason ?? ''}`.trim(),
        data: { groupId: String(params.group._id), requestId: String(result.request._id) },
        excludeUserId: params.actorId,
      });
    }
  }

  let contribution = null;
  if (result.contribution?._id) {
    const doc = await Contribution.findById(result.contribution._id)
      .populate('memberId', 'name username avatarUrl')
      .populate('recordedBy', 'name username avatarUrl')
      .populate('transactionId', 'reference')
      .lean();
    if (doc) {
      contribution = serializeContribution({
        ...doc,
        reference: (doc.transactionId as AnyDoc | null)?.reference ?? null,
      });
    }
  } else if (result.request.contributionId) {
    const doc = await Contribution.findById(result.request.contributionId)
      .populate('memberId', 'name username avatarUrl')
      .populate('recordedBy', 'name username avatarUrl')
      .populate('transactionId', 'reference')
      .lean();
    if (doc) {
      contribution = serializeContribution({
        ...doc,
        reference: (doc.transactionId as AnyDoc | null)?.reference ?? null,
      });
    }
  }

  return {
    request: serializePaymentRequest(populated ?? {}),
    contribution,
    replayed: result.replayed,
  };
}

export async function cancelPaymentRequest(params: {
  group: AnyDoc;
  actorId: string;
  requestId: string;
  req: Request;
}): Promise<void> {
  const request = await PaymentRequest.findOne({
    _id: params.requestId,
    groupId: params.group._id,
    memberId: params.actorId,
    status: 'PENDING',
  });
  if (!request) throw Errors.notFound('Pending payment request not found.');
  request.status = 'CANCELLED';
  await request.save();
  await recordAudit({
    groupId: params.group._id,
    actorId: params.actorId,
    action: 'PAYMENT_REQUEST_SUBMITTED',
    entityType: 'PaymentRequest',
    entityId: String(request._id),
    metadata: { cancelled: true },
    req: params.req,
  });
}
