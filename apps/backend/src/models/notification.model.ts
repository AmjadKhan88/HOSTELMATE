import { Schema, model, type Types } from 'mongoose';
import type { NotificationType } from '@hostelmate/shared';

export interface INotification {
  userId: Types.ObjectId;
  groupId?: Types.ObjectId | null;
  type: NotificationType;
  title: string;
  body: string;
  data?: Record<string, unknown> | null;
  readAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const notificationSchema = new Schema<INotification>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    groupId: { type: Schema.Types.ObjectId, ref: 'Group', default: null, index: true },
    type: {
      type: String,
      enum: [
        'CONTRIBUTION_RECORDED',
        'EXPENSE_ADDED',
        'PAYMENT_REQUEST_SUBMITTED',
        'PAYMENT_REQUEST_APPROVED',
        'PAYMENT_REQUEST_REJECTED',
        'CONTRIBUTION_DUE_SOON',
        'CONTRIBUTION_OVERDUE',
        'ADMIN_CHANGED',
        'OWNERSHIP_TRANSFERRED',
        'MEMBER_JOINED',
        'MEMBER_REMOVED',
        'REPORT_AVAILABLE',
        'GENERAL',
      ],
      required: true,
    },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    body: { type: String, required: true, trim: true, maxlength: 400 },
    data: { type: Schema.Types.Mixed, default: null },
    readAt: { type: Date, default: null },
  },
  { timestamps: true },
);

notificationSchema.index({ userId: 1, readAt: 1, createdAt: -1 });
notificationSchema.index({ userId: 1, groupId: 1, createdAt: -1 });

export const Notification = model<INotification>('Notification', notificationSchema);
