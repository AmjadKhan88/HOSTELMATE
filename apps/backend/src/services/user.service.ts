import type { UserDTO } from '@hostelmate/shared';
import { User } from '../models/user.model';
import { Errors } from '../utils/errors';
import { serializeUser } from './serializers';

export async function getMe(userId: string): Promise<UserDTO> {
  const user = await User.findById(userId).lean();
  if (!user) throw Errors.notFound('Account not found.');
  return serializeUser(user);
}

export async function updateProfile(
  userId: string,
  input: { name?: string; phone?: string; avatarUrl?: string },
): Promise<UserDTO> {
  const update: Record<string, unknown> = {};
  if (input.name !== undefined) update.name = input.name;
  if (input.phone !== undefined) update.phone = input.phone || null;
  if (input.avatarUrl !== undefined) update.avatarUrl = input.avatarUrl || null;
  const user = await User.findByIdAndUpdate(userId, { $set: update }, { returnDocument: 'after' }).lean();
  if (!user) throw Errors.notFound('Account not found.');
  return serializeUser(user);
}
