import { Schema, model, type Types } from 'mongoose';
import type { MemberStatus, Role } from '@hostelmate/shared';

export interface IMembership {
  groupId: Types.ObjectId;
  userId: Types.ObjectId;
  role: Role;
  isOriginalOwner: boolean;
  tempAdminUntil?: Date | null;
  status: MemberStatus;
  joinedAt: Date;
  nickname?: string | null;
  contributionOverrideMinor?: number | null;
  invitedBy?: Types.ObjectId | null;
  leftAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const membershipSchema = new Schema<IMembership>(
  {
    groupId: { type: Schema.Types.ObjectId, ref: 'Group', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    role: { type: String, enum: ['OWNER', 'ADMIN', 'MEMBER'], required: true, default: 'MEMBER' },
    isOriginalOwner: { type: Boolean, default: false },
    tempAdminUntil: { type: Date, default: null },
    status: {
      type: String,
      enum: ['ACTIVE', 'SUSPENDED', 'LEFT'],
      required: true,
      default: 'ACTIVE',
    },
    joinedAt: { type: Date, default: Date.now },
    nickname: { type: String, trim: true, maxlength: 40, default: null },
    contributionOverrideMinor: { type: Number, min: 0, default: null },
    invitedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    leftAt: { type: Date, default: null },
  },
  { timestamps: true },
);

membershipSchema.index({ groupId: 1, userId: 1 }, { unique: true });
membershipSchema.index({ groupId: 1, status: 1, joinedAt: 1 });
membershipSchema.index({ groupId: 1, role: 1 });

export const GroupMembership = model<IMembership>('GroupMembership', membershipSchema);
