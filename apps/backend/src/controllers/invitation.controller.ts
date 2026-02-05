import type { Request, Response } from 'express';
import type { CreateInvitationInput } from '@hostelmate/shared';
import {
  createInvitation,
  joinGroup,
  listInvitations,
  previewInvitation,
  revokeInvitation,
} from '../services/invitation.service';
import { serializeInvitation } from '../services/serializers';
import { getAuthedContext } from '../middleware/group';
import { body } from '../middleware/validate';
import { sendData, sendOk } from '../utils/api';
import { Errors } from '../utils/errors';

export async function preview(req: Request, res: Response): Promise<void> {
  const code = String(req.params.code ?? '');
  if (!code) throw Errors.badRequest('Invitation code is required.');
  const data = await previewInvitation(code, req.auth?.user ? String(req.auth.user._id) : undefined);
  sendData(res, data);
}

export async function join(req: Request, res: Response): Promise<void> {
  const user = req.auth?.user;
  if (!user) throw Errors.unauthorized();
  const input = body<{ code: string }>(req);
  const data = await joinGroup({ code: input.code, userId: String(user._id), req });
  sendData(res, data, 201);
}

export async function create(req: Request, res: Response): Promise<void> {
  const ctx = getAuthedContext(req);
  const invitation = await createInvitation({
    groupId: String(ctx.group._id),
    actorId: String(ctx.user._id),
    actorRole: ctx.role,
    input: body<CreateInvitationInput>(req),
    req,
  });
  sendData(res, serializeInvitation(invitation), 201);
}

export async function list(req: Request, res: Response): Promise<void> {
  const ctx = getAuthedContext(req);
  const rows = await listInvitations(String(ctx.group._id));
  sendData(res, rows.map(serializeInvitation));
}

export async function revoke(req: Request, res: Response): Promise<void> {
  const ctx = getAuthedContext(req);
  await revokeInvitation({
    groupId: String(ctx.group._id),
    invitationId: String(req.params.invitationId ?? ''),
    actorId: String(ctx.user._id),
    req,
  });
  sendOk(res, 'Invitation revoked.');
}
