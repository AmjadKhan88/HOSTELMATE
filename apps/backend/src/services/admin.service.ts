import { Types } from 'mongoose';
import type { Request } from 'express';
import type {
  AdminOverviewDTO,
  AdminAppointmentType,
  EffectiveRole,
  AppointAdminInput,
} from '@hostelmate/shared';
import { GroupMembership } from '../models/membership.model';
import { Group } from '../models/group.model';
import { AdminTransfer } from '../models/adminTransfer.model';
import { User } from '../models/user.model';
import { Errors } from '../utils/errors';
import { parseDate } from '../utils/api';
import { withTransaction } from '../utils/transaction';
import { recordAudit } from './audit.service';
import { notifyGroup, notifyUsers } from './notification.service';
import { serializeAdminTransfer, serializeMember } from './serializers';
import { listMembers } from './group.service';

type AnyDoc = Record<string, any>;

const MAX_TEMP_DAYS = 90;
const DEFAULT_TEMP_DAYS = 7;

export async function getAdminOverview(group: AnyDoc): Promise<AdminOverviewDTO> {
  const members = await listMembers(String(group._id));
  const historyRaw = await AdminTransfer.find({ groupId: group._id })
    .sort({ createdAt: -1 })
    .limit(50)
    .populate('fromUserId', 'name username avatarUrl')
    .populate('toUserId', 'name username avatarUrl')
    .populate('performedBy', 'name username avatarUrl')
    .lean();

  const owner =
    members.find((member) => member.userId === String(group.ownerId)) ??
    members.find((member) => member.isOriginalOwner);
  if (!owner) throw Errors.notFound('Hostel owner not found.');

  return {
    owner,
    admins: members.filter((member) => member.effectiveRole === 'ADMIN'),
    history: historyRaw.map(serializeAdminTransfer),
  };
}

export async function appointAdmin(params: {
  group: AnyDoc;
  actorId: string;
  actorRole: EffectiveRole;
  input: AppointAdminInput;
  req: Request;
}) {
  if (params.input.memberId === params.actorId) {
    throw Errors.forbidden('You cannot promote yourself.');
  }
  if (params.input.appointmentType === 'PERMANENT' && params.actorRole !== 'OWNER') {
    throw Errors.forbidden('Only the hostel owner can appoint a permanent admin.');
  }

  let expiresAt: Date | null = null;
  if (params.input.appointmentType === 'TEMPORARY') {
    expiresAt = params.input.expiresAt
      ? parseDate(params.input.expiresAt, 'admin expiry')
      : new Date(Date.now() + DEFAULT_TEMP_DAYS * 24 * 60 * 60 * 1000);
    if (expiresAt.getTime() <= Date.now()) {
      throw Errors.validation('Temporary admin expiry must be in the future.', {
        field: 'expiresAt',
      });
    }
    if (expiresAt.getTime() > Date.now() + MAX_TEMP_DAYS * 24 * 60 * 60 * 1000) {
      throw Errors.validation(`Temporary admin rights can last at most ${MAX_TEMP_DAYS} days.`, {
        field: 'expiresAt',
      });
    }
  }

  const result = await withTransaction(async (session) => {
    const group = await Group.findById(params.group._id).session(session);
    if (!group) throw Errors.notFound('Hostel group not found.');
    if (group.ownerId.equals(params.input.memberId)) {
      throw Errors.conflict('The hostel owner already has full control.');
    }
    const membership = await GroupMembership.findOne({
      groupId: group._id,
      userId: params.input.memberId,
      status: 'ACTIVE',
    }).session(session);
    if (!membership) throw Errors.notFound('Member not found in this hostel.');
    if (
      membership.role === 'ADMIN' &&
      (!membership.tempAdminUntil || membership.tempAdminUntil.getTime() > Date.now())
    ) {
      throw Errors.conflict('This member is already an admin.');
    }

    membership.role = 'ADMIN';
    membership.tempAdminUntil = params.input.appointmentType === 'TEMPORARY' ? expiresAt : null;
    await membership.save({ session });

    const appointmentType: AdminAppointmentType = params.input.appointmentType;
    const [transfer] = await AdminTransfer.create(
      [
        {
          groupId: group._id,
          type: 'APPOINTMENT',
          appointmentType,
          fromUserId: params.actorId,
          toUserId: membership.userId,
          performedBy: params.actorId,
          effectiveFrom: new Date(),
          expiresAt: membership.tempAdminUntil,
          reason: params.input.reason || null,
        },
      ],
      { session },
    );

    await recordAudit(
      {
        groupId: group._id,
        actorId: params.actorId,
        action: 'ADMIN_APPOINTED',
        entityType: 'GroupMembership',
        entityId: String(membership._id),
        reason: params.input.reason || null,
        metadata: {
          appointmentType,
          transferId: String(transfer._id),
          memberId: String(membership.userId),
          expiresAt,
        },
        req: params.req,
      },
      session,
    );

    return { group, membership, transfer };
  });

  const target = await User.findById(result.membership.userId).lean();
  await notifyUsers({
    userIds: [result.membership.userId],
    groupId: result.group._id,
    type: 'ADMIN_CHANGED',
    title:
      params.input.appointmentType === 'TEMPORARY'
        ? 'You are now a temporary admin'
        : 'You are now an admin',
    body:
      params.input.appointmentType === 'TEMPORARY'
        ? `You can manage ${result.group.name} until ${expiresAt?.toDateString()}.`
        : `You now have admin rights in ${result.group.name}.`,
    excludeUserId: params.actorId,
  });

  if (result.group.settings?.notifications?.onAdminChange ?? true) {
    await notifyGroup(result.group._id, {
      type: 'ADMIN_CHANGED',
      title: 'Admin team updated',
      body: `${target?.name ?? 'A member'} was appointed ${params.input.appointmentType === 'TEMPORARY' ? 'temporary ' : ''}admin.`,
      data: { groupId: String(result.group._id) },
      excludeUserId: params.actorId,
    });
  }

  return getAdminOverview(result.group);
}

export async function revokeAdmin(params: {
  group: AnyDoc;
  actorId: string;
  actorRole: EffectiveRole;
  memberId: string;
  reason: string;
  req: Request;
}) {
  if (params.memberId === String(params.group.ownerId)) {
    throw Errors.forbidden('The owner cannot be demoted.');
  }
  const result = await withTransaction(async (session) => {
    const group = await Group.findById(params.group._id).session(session);
    if (!group) throw Errors.notFound('Hostel group not found.');
    const membership = await GroupMembership.findOne({
      groupId: group._id,
      userId: params.memberId,
      status: 'ACTIVE',
    }).session(session);
    if (!membership) throw Errors.notFound('Member not found in this hostel.');
    if (membership.role !== 'ADMIN') throw Errors.conflict('This member is not an admin.');

    const isTemporary = Boolean(membership.tempAdminUntil);
    if (params.actorRole === 'ADMIN' && !isTemporary) {
      throw Errors.forbidden('Admins can only revoke temporary admin rights.');
    }

    const appointmentType: AdminAppointmentType = isTemporary ? 'TEMPORARY' : 'PERMANENT';
    membership.role = 'MEMBER';
    membership.tempAdminUntil = null;
    await membership.save({ session });

    await AdminTransfer.updateMany(
      {
        groupId: group._id,
        toUserId: membership.userId,
        type: 'APPOINTMENT',
        revokedAt: null,
      },
      { $set: { revokedAt: new Date() } },
      { session },
    );

    const [transfer] = await AdminTransfer.create(
      [
        {
          groupId: group._id,
          type: 'REVOCATION',
          appointmentType,
          fromUserId: params.actorId,
          toUserId: membership.userId,
          performedBy: params.actorId,
          effectiveFrom: new Date(),
          reason: params.reason,
        },
      ],
      { session },
    );

    await recordAudit(
      {
        groupId: group._id,
        actorId: params.actorId,
        action: 'ADMIN_REVOKED',
        entityType: 'GroupMembership',
        entityId: String(membership._id),
        reason: params.reason,
        metadata: {
          appointmentType,
          transferId: String(transfer._id),
          memberId: String(membership.userId),
        },
        req: params.req,
      },
      session,
    );

    return { group, membership };
  });

  await notifyUsers({
    userIds: [result.membership.userId],
    groupId: result.group._id,
    type: 'ADMIN_CHANGED',
    title: 'Admin rights removed',
    body: `Your admin rights in ${result.group.name} have been removed.`,
    excludeUserId: params.actorId,
  });

  if (result.group.settings?.notifications?.onAdminChange ?? true) {
    await notifyGroup(result.group._id, {
      type: 'ADMIN_CHANGED',
      title: 'Admin team updated',
      body: 'A member’s admin rights were removed.',
      data: { groupId: String(result.group._id) },
      excludeUserId: params.actorId,
    });
  }

  return getAdminOverview(result.group);
}

export async function transferOwnership(params: {
  group: AnyDoc;
  actorId: string;
  memberId: string;
  confirmText: string;
  reason?: string;
  req: Request;
}) {
  if (params.confirmText !== 'TRANSFER OWNERSHIP') {
    throw Errors.validation('Type TRANSFER OWNERSHIP exactly to confirm.');
  }
  if (String(params.group.ownerId) !== params.actorId) {
    throw Errors.forbidden('Only the current owner can transfer ownership.');
  }
  if (params.memberId === params.actorId) {
    throw Errors.validation('Choose another member to become the owner.');
  }

  const result = await withTransaction(async (session) => {
    const group = await Group.findById(params.group._id).session(session);
    if (!group) throw Errors.notFound('Hostel group not found.');
    if (String(group.ownerId) !== params.actorId) {
      throw Errors.forbidden('Only the current owner can transfer ownership.');
    }
    const target = await GroupMembership.findOne({
      groupId: group._id,
      userId: params.memberId,
      status: 'ACTIVE',
    }).session(session);
    if (!target) throw Errors.notFound('Member not found in this hostel.');
    const previousOwner = await GroupMembership.findOne({
      groupId: group._id,
      userId: group.ownerId,
      status: 'ACTIVE',
    }).session(session);
    if (!previousOwner) throw Errors.internal('Owner membership is missing.');

    const previousOwnerId = group.ownerId;
    group.ownerId = target.userId;
    await group.save({ session });

    previousOwner.role = 'ADMIN';
    previousOwner.tempAdminUntil = null;
    await previousOwner.save({ session });

    target.role = 'OWNER';
    target.tempAdminUntil = null;
    target.isOriginalOwner = String(target.userId) === String(group.originalOwnerId);
    await target.save({ session });

    await AdminTransfer.create(
      [
        {
          groupId: group._id,
          type: 'OWNERSHIP_TRANSFER',
          appointmentType: 'PERMANENT',
          fromUserId: previousOwnerId,
          toUserId: target.userId,
          performedBy: params.actorId,
          effectiveFrom: new Date(),
          reason: params.reason || null,
        },
      ],
      { session },
    );

    await recordAudit(
      {
        groupId: group._id,
        actorId: params.actorId,
        action: 'OWNERSHIP_TRANSFERRED',
        entityType: 'Group',
        entityId: String(group._id),
        reason: params.reason || null,
        metadata: {
          previousOwnerId: String(previousOwnerId),
          newOwnerId: String(target.userId),
        },
        req: params.req,
      },
      session,
    );

    return { group, target };
  });

  await notifyGroup(result.group._id, {
    type: 'OWNERSHIP_TRANSFERRED',
    title: 'Hostel ownership transferred',
    body: 'The owner has transferred ownership of this hostel. The previous owner remains an admin.',
    data: { groupId: String(result.group._id) },
    excludeUserId: params.actorId,
  });

  return getAdminOverview(result.group);
}
