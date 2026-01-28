import type { Request, Response } from 'express';
import type { CreateGroupInput, UpdateGroupInput } from '@hostelmate/shared';
import { GroupMembership } from '../models/membership.model';
import {
  createGroup,
  getMemberDetail,
  listAuditLogs,
  listMembers,
  listMyGroups,
  removeMember,
  updateGroup,
  updateMember,
} from '../services/group.service';
import { getDashboard } from '../services/dashboard.service';
import {
  serializeGroup,
  serializeMembership,
} from '../services/serializers';
import { getAuthedContext } from '../middleware/group';
import { body, query } from '../middleware/validate';
import { sendData, sendOk, sendPaginated } from '../utils/api';
import { Errors } from '../utils/errors';

export async function create(req: Request, res: Response): Promise<void> {
  const user = req.auth?.user;
  if (!user) throw Errors.unauthorized();
  const result = await createGroup({
    userId: String(user._id),
    input: body<CreateGroupInput>(req),
    req,
  });
  sendData(res, result, 201);
}

export async function list(req: Request, res: Response): Promise<void> {
  const user = req.auth?.user;
  if (!user) throw Errors.unauthorized();
  sendData(res, await listMyGroups(String(user._id)));
}

export async function detail(req: Request, res: Response): Promise<void> {
  const ctx = getAuthedContext(req);
  const memberCount = await GroupMembership.countDocuments({
    groupId: ctx.group._id,
    status: 'ACTIVE',
  });
  sendData(res, {
    group: serializeGroup(ctx.group),
    membership: serializeMembership(ctx.membership, ctx.group),
    memberCount,
  });
}

export async function update(req: Request, res: Response): Promise<void> {
  const ctx = getAuthedContext(req);
  const group = await updateGroup({
    group: ctx.group,
    actorId: String(ctx.user._id),
    role: ctx.role,
    input: body<UpdateGroupInput>(req),
    req,
  });
  sendData(res, group);
}

export async function dashboard(req: Request, res: Response): Promise<void> {
  const ctx = getAuthedContext(req);
  const data = await getDashboard({
    group: ctx.group,
    membership: ctx.membership,
    userId: String(ctx.user._id),
  });
  sendData(res, data);
}

export async function members(req: Request, res: Response): Promise<void> {
  const ctx = getAuthedContext(req);
  sendData(res, await listMembers(String(ctx.group._id)));
}

export async function memberDetail(req: Request, res: Response): Promise<void> {
  const ctx = getAuthedContext(req);
  sendData(
    res,
    await getMemberDetail({
      groupId: String(ctx.group._id),
      userId: String(req.params.userId ?? ''),
    }),
  );
}

export async function updateMemberSettings(req: Request, res: Response): Promise<void> {
  const ctx = getAuthedContext(req);
  const input = body<{
    nickname?: string;
    contributionOverrideMinor?: number | null;
    status?: 'ACTIVE' | 'SUSPENDED';
  }>(req);
  const member = await updateMember({
    group: ctx.group,
    actorId: String(ctx.user._id),
    actorRole: ctx.role,
    targetUserId: String(req.params.userId ?? ''),
    input,
    req,
  });
  sendData(res, member);
}

export async function remove(req: Request, res: Response): Promise<void> {
  const ctx = getAuthedContext(req);
  await removeMember({
    group: ctx.group,
    actorId: String(ctx.user._id),
    targetUserId: String(req.params.userId ?? ''),
    req,
  });
  sendOk(res, 'Member removed from the hostel.');
}

export async function auditLogs(req: Request, res: Response): Promise<void> {
  const ctx = getAuthedContext(req);
  const params = query<{ page?: number; limit?: number }>(req);
  const result = await listAuditLogs({
    groupId: String(ctx.group._id),
    page: params.page,
    limit: params.limit,
  });
  sendPaginated(res, result.items, result.meta);
}
