import { Schema, model, type Types } from 'mongoose';

export interface IAuditLog {
  groupId?: Types.ObjectId | null;
  actorId?: Types.ObjectId | null;
  action: string;
  entityType?: string | null;
  entityId?: string | null;
  reason?: string | null;
  metadata?: Record<string, unknown> | null;
  ip?: string | null;
  userAgent?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const auditLogSchema = new Schema<IAuditLog>(
  {
    groupId: { type: Schema.Types.ObjectId, ref: 'Group', default: null, index: true },
    actorId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    action: { type: String, required: true, trim: true, index: true },
    entityType: { type: String, default: null, trim: true },
    entityId: { type: String, default: null, trim: true },
    reason: { type: String, default: null, trim: true, maxlength: 500 },
    metadata: { type: Schema.Types.Mixed, default: null },
    ip: { type: String, default: null },
    userAgent: { type: String, default: null },
  },
  { timestamps: true },
);

auditLogSchema.index({ groupId: 1, createdAt: -1 });
auditLogSchema.index({ groupId: 1, action: 1, createdAt: -1 });

export const AuditLog = model<IAuditLog>('AuditLog', auditLogSchema);
