import { Schema, model, type Types } from 'mongoose';
import type { AdminAppointmentType, AdminTransferType } from '@hostelmate/shared';

export interface IAdminTransfer {
  groupId: Types.ObjectId;
  type: AdminTransferType;
  appointmentType: AdminAppointmentType;
  fromUserId?: Types.ObjectId | null;
  toUserId: Types.ObjectId;
  performedBy: Types.ObjectId;
  effectiveFrom: Date;
  expiresAt?: Date | null;
  reason?: string | null;
  revokedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const adminTransferSchema = new Schema<IAdminTransfer>(
  {
    groupId: { type: Schema.Types.ObjectId, ref: 'Group', required: true, index: true },
    type: {
      type: String,
      enum: ['APPOINTMENT', 'REVOCATION', 'OWNERSHIP_TRANSFER'],
      required: true,
    },
    appointmentType: { type: String, enum: ['TEMPORARY', 'PERMANENT'], required: true },
    fromUserId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    toUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    performedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    effectiveFrom: { type: Date, required: true, default: Date.now },
    expiresAt: { type: Date, default: null },
    reason: { type: String, trim: true, maxlength: 300, default: null },
    revokedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

adminTransferSchema.index({ groupId: 1, createdAt: -1 });

export const AdminTransfer = model<IAdminTransfer>('AdminTransfer', adminTransferSchema);
