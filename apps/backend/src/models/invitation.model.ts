import { Schema, model, type Types } from 'mongoose';
import type { InvitationStatus, Role } from '@hostelmate/shared';

export interface IInvitationAcceptance {
  userId: Types.ObjectId;
  at: Date;
}

export interface IInvitation {
  groupId: Types.ObjectId;
  code: string;
  role: Role;
  createdBy: Types.ObjectId;
  expiresAt: Date;
  maxUses: number;
  uses: number;
  status: InvitationStatus;
  acceptedBy: IInvitationAcceptance[];
  createdAt: Date;
  updatedAt: Date;
}

const acceptanceSchema = new Schema<IInvitationAcceptance>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    at: { type: Date, default: Date.now },
  },
  { _id: false },
);

const invitationSchema = new Schema<IInvitation>(
  {
    groupId: { type: Schema.Types.ObjectId, ref: 'Group', required: true, index: true },
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    role: { type: String, enum: ['MEMBER', 'ADMIN'], default: 'MEMBER' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    expiresAt: { type: Date, required: true },
    maxUses: { type: Number, default: 6, min: 1, max: 20 },
    uses: { type: Number, default: 0, min: 0 },
    status: {
      type: String,
      enum: ['ACTIVE', 'REVOKED', 'EXPIRED', 'EXHAUSTED'],
      default: 'ACTIVE',
    },
    acceptedBy: { type: [acceptanceSchema], default: [] },
  },
  { timestamps: true },
);

invitationSchema.index({ groupId: 1, status: 1, createdAt: -1 });

export const Invitation = model<IInvitation>('Invitation', invitationSchema);
