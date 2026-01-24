import type { NextFunction, Request, Response } from 'express';
import { hasPermission, resolveEffectiveRole, type Permission } from '@hostelmate/shared';
import { Group } from '../models/group.model';
import { GroupMembership } from '../models/membership.model';
import { asyncHandler } from '../utils/asyncHandler';
import { Errors } from '../utils/errors';
import { parseObjectId } from '../utils/api';

export const requireGroupMember = asyncHandler(
  async (req: Request, _res: Response, next: NextFunction) => {
    const user = req.auth?.user;
    if (!user) throw Errors.unauthorized();
    const groupId = parseObjectId(String(req.params.groupId ?? ''), 'groupId');

    const group = await Group.findById(groupId);
    if (!group) throw Errors.notFound('Hostel group not found');

    const membership = await GroupMembership.findOne({ groupId, userId: user._id });
    if (!membership) throw Errors.notFound('Hostel group not found');
    if (membership.status !== 'ACTIVE') {
      throw Errors.forbidden('Your membership in this hostel is not active.');
    }

    const effectiveRole = resolveEffectiveRole({
      role: membership.role,
      tempAdminUntil: membership.tempAdminUntil,
    });

    req.auth = {
      ...req.auth,
      user,
      group,
      membership,
      effectiveRole: group.ownerId.equals(user._id) ? 'OWNER' : effectiveRole,
    };
    next();
  },
);

export function requireGroupRole(...roles: Array<'OWNER' | 'ADMIN' | 'MEMBER'>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const role = req.auth?.effectiveRole;
    if (!role) return next(Errors.unauthorized());
    if (!roles.includes(role)) return next(Errors.forbidden());
    next();
  };
}

export const requireOwner = requireGroupRole('OWNER');

export const requireAdmin = requireGroupRole('OWNER', 'ADMIN');

export function requirePermission(permission: Permission) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const role = req.auth?.effectiveRole;
    if (!role) return next(Errors.unauthorized());
    if (!hasPermission(role, permission)) {
      return next(Errors.forbidden('You do not have permission to perform this action.'));
    }
    next();
  };
}

export function getAuthedContext(req: Request) {
  const auth = req.auth;
  if (!auth?.user) throw Errors.unauthorized();
  if (!auth.group || !auth.membership || !auth.effectiveRole) {
    throw Errors.forbidden('This action requires a hostel group context.');
  }
  return {
    user: auth.user,
    group: auth.group,
    membership: auth.membership,
    role: auth.effectiveRole,
  };
}
