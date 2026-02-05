import { randomInt } from 'node:crypto';
import { Types } from 'mongoose';
import type { Request } from 'express';
import type {
  CreateInvitationInput,
  EffectiveRole,
  InvitationPreviewDTO,
} from '@hostelmate/shared';
import { Invitation } from '../models/invitation.model';
import { Group } from '../models/group.model';
import { GroupMembership } from '../models/membership.model';
import { User } from '../models/user.model';
import { AdminTransfer } from '../models/adminTransfer.model';
import { Errors } from '../utils/errors';
import { withTransaction } from '../utils/transaction';
import { recordAudit } from './audit.service';
import { notifyGroup, notifyUsers } from './notification.service';
import { serializeGroup, serializeMembership } from './serializers';

type AnyDoc = Record<string, any>;

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateInviteCode(length = 8): string {
  let code = '';
  for (let index = 0; index < length; index += 1) {
    code += CODE_ALPHABET[randomInt(0, CODE_ALPHABET.length)];
  }
  return code;
}

async function uniqueCode(): Promise<string> {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const code = generateInviteCode();
    const exists = await Invitation.exists({ code });
    if (!exists) return code;
  }
  throw Errors.internal('Could not generate an invitation code. Please retry.');
}

async function expireStale(groupId?: string): Promise<void> {
  await Invitation.updateMany(
    {
      ...(groupId ? { groupId: new Types.ObjectId(groupId) } : {}),
      status: 'ACTIVE',
      expiresAt: { $lte: new Date() },
    },
    { $set: { status: 'EXPIRED' } },
  );
}

export async function createInvitation(params: {
  groupId: string;
  actorId: string;
  actorRole: EffectiveRole;
  input: CreateInvitationInput;
  req: Request;
}): Promise<AnyDoc> {
  if (params.input.role === 'ADMIN' && params.actorRole !== 'OWNER') {
    throw Errors.forbidden('Only the hostel owner can invite another admin.');
  }
  const code = await uniqueCode();
  const expiresAt = new Date(Date.now() + params.input.expiresInDays * 24 * 60 * 60 * 1000);

  const invitation = await Invitation.create({
    groupId: new Types.ObjectId(params.groupId),
    code,
    role: params.input.role,
    createdBy: new Types.ObjectId(params.actorId),
    expiresAt,
    maxUses: params.input.maxUses,
    uses: 0,
    status: 'ACTIVE',
  });

  await recordAudit({
    groupId: params.groupId,
    actorId: params.actorId,
    action: 'INVITATION_CREATED',
    entityType: 'Invitation',
    entityId: String(invitation._id),
    metadata: { role: invitation.role, expiresAt, maxUses: invitation.maxUses },
    req: params.req,
  });

  const populated = await Invitation.findById(invitation._id)
    .populate('createdBy', 'name username avatarUrl')
    .lean();
  return populated as AnyDoc;
}

export async function listInvitations(groupId: string): Promise<AnyDoc[]> {
  await expireStale(groupId);
  return Invitation.find({ groupId: new Types.ObjectId(groupId) })
    .sort({ createdAt: -1 })
    .populate('createdBy', 'name username avatarUrl')
    .populate('acceptedBy.userId', 'name username avatarUrl')
    .lean();
}

export async function revokeInvitation(params: {
  groupId: string;
  invitationId: string;
  actorId: string;
  req: Request;
}): Promise<void> {
  const invitation = await Invitation.findOne({
    _id: params.invitationId,
    groupId: new Types.ObjectId(params.groupId),
  });
  if (!invitation) throw Errors.notFound('Invitation not found.');
  if (invitation.status !== 'ACTIVE') {
    throw Errors.conflict('This invitation is no longer active.');
  }
  invitation.status = 'REVOKED';
  await invitation.save();
  await recordAudit({
    groupId: params.groupId,
    actorId: params.actorId,
    action: 'INVITATION_REVOKED',
    entityType: 'Invitation',
    entityId: String(invitation._id),
    req: params.req,
  });
}

export async function previewInvitation(
  code: string,
  userId?: string,
): Promise<InvitationPreviewDTO> {
  const normalized = code.trim().toUpperCase();
  const invitation = await Invitation.findOne({ code: normalized }).lean();
  if (!invitation) throw Errors.notFound('This invitation code is not valid.');
  if (invitation.status === 'REVOKED') {
    throw Errors.conflict('This invitation has been revoked.');
  }
  if (invitation.expiresAt.getTime() <= Date.now() || invitation.status === 'EXPIRED') {
    throw Errors.conflict('This invitation has expired. Ask the hostel owner for a new one.');
  }
  if (invitation.uses >= invitation.maxUses || invitation.status === 'EXHAUSTED') {
    throw Errors.conflict('This invitation has already been used the maximum number of times.');
  }

  const group = await Group.findById(invitation.groupId).lean();
  if (!group || group.status !== 'ACTIVE') {
    throw Errors.conflict('This hostel is no longer active.');
  }
  const memberCount = await GroupMembership.countDocuments({
    groupId: group._id,
    status: 'ACTIVE',
  });
  let alreadyMember = false;
  if (userId) {
    const membership = await GroupMembership.findOne({
      groupId: group._id,
      userId,
      status: 'ACTIVE',
    }).lean();
    alreadyMember = Boolean(membership);
  }

  return {
    code: normalized,
    group: {
      id: String(group._id),
      name: group.name,
      avatarUrl: group.avatarUrl ?? null,
      memberCount,
      currency: group.currency,
    },
    role: invitation.role,
    expiresAt: invitation.expiresAt.toISOString(),
    alreadyMember,
  };
}

export async function joinGroup(params: {
  code: string;
  userId: string;
  req: Request;
}): Promise<{
  group: ReturnType<typeof serializeGroup>;
  membership: ReturnType<typeof serializeMembership>;
}> {
  const normalized = params.code.trim().toUpperCase();
  const userObjectId = new Types.ObjectId(params.userId);

  const result = await withTransaction(async (session) => {
    const now = new Date();
    const invitation = await Invitation.findOne({
      code: normalized,
      status: 'ACTIVE',
      expiresAt: { $gt: now },
      $expr: { $lt: ['$uses', '$maxUses'] },
    }).session(session);
    if (!invitation) {
      throw Errors.conflict('This invitation is invalid, expired or fully used.');
    }

    const group = await Group.findById(invitation.groupId).session(session);
    if (!group || group.status !== 'ACTIVE') {
      throw Errors.conflict('This hostel is no longer active.');
    }

    const existing = await GroupMembership.findOne({
      groupId: group._id,
      userId: userObjectId,
    }).session(session);
    if (existing?.status === 'ACTIVE') {
      throw Errors.conflict('You are already a member of this hostel.');
    }
    if (existing?.status === 'SUSPENDED') {
      throw Errors.forbidden('Your membership is paused. Contact the hostel owner.');
    }

    const claimed = await Invitation.findOneAndUpdate(
      {
        _id: invitation._id,
        status: 'ACTIVE',
        expiresAt: { $gt: now },
        $expr: { $lt: ['$uses', '$maxUses'] },
      },
      {
        $inc: { uses: 1 },
        $push: { acceptedBy: { userId: userObjectId, at: now } },
      },
      { returnDocument: 'after', session },
    );
    if (!claimed) throw Errors.conflict('This invitation was just used. Ask for a new code.');
    if (claimed.uses >= claimed.maxUses) {
      claimed.status = 'EXHAUSTED';
      await claimed.save({ session });
    }

    let membership;
    if (existing) {
      existing.status = 'ACTIVE';
      existing.role = invitation.role;
      existing.tempAdminUntil = null;
      existing.joinedAt = now;
      existing.leftAt = null;
      existing.invitedBy = invitation.createdBy;
      await existing.save({ session });
      membership = existing;
    } else {
      const [createdMembership] = await GroupMembership.create(
        [
          {
            groupId: group._id,
            userId: userObjectId,
            role: invitation.role,
            isOriginalOwner: false,
            status: 'ACTIVE',
            joinedAt: now,
            invitedBy: invitation.createdBy,
          },
        ],
        { session },
      );
      membership = createdMembership;
    }

    if (invitation.role === 'ADMIN') {
      await AdminTransfer.create(
        [
          {
            groupId: group._id,
            type: 'APPOINTMENT',
            appointmentType: 'PERMANENT',
            fromUserId: invitation.createdBy,
            toUserId: userObjectId,
            performedBy: invitation.createdBy,
            effectiveFrom: now,
            reason: 'Admin invitation accepted',
          },
        ],
        { session },
      );
    }

    await recordAudit(
      {
        groupId: group._id,
        actorId: userObjectId,
        action: 'MEMBER_JOINED',
        entityType: 'GroupMembership',
        entityId: String(membership._id),
        metadata: { role: invitation.role, invitationId: String(invitation._id) },
        req: params.req,
      },
      session,
    );

    return { group, membership, invitation };
  });

  const groupDoc = result.group;
  const membershipDoc = result.membership;

  await notifyUsers({
    userIds: [userObjectId],
    groupId: groupDoc._id,
    type: 'GENERAL',
    title: `Welcome to ${groupDoc.name}`,
    body: 'You have joined the hostel wallet. Add the app to your home screen and stay in the loop.',
  });

  if (groupDoc.settings?.notifications?.onMemberJoin !== false) {
    await notifyGroup(groupDoc._id, {
      type: 'MEMBER_JOINED',
      title: 'New member joined',
      body: `A new member joined ${groupDoc.name}.`,
      data: { groupId: String(groupDoc._id) },
      excludeUserId: userObjectId,
    });
  }

  return {
    group: serializeGroup(groupDoc),
    membership: serializeMembership(membershipDoc, groupDoc),
  };
}
