import type { ClientSession } from 'mongoose';
import { Types } from 'mongoose';
import type { Request } from 'express';
import { AuditLog } from '../models/auditLog.model';

export interface AuditInput {
  groupId?: Types.ObjectId | string | null;
  actorId?: Types.ObjectId | string | null;
  action: string;
  entityType?: string | null;
  entityId?: string | null;
  reason?: string | null;
  metadata?: Record<string, unknown> | null;
  req?: Request;
}

export async function recordAudit(
  input: AuditInput,
  session?: ClientSession | null,
): Promise<void> {
  const [log] = await AuditLog.create(
    [
      {
        groupId: input.groupId ?? null,
        actorId: input.actorId ?? null,
        action: input.action,
        entityType: input.entityType ?? null,
        entityId: input.entityId ?? null,
        reason: input.reason ?? null,
        metadata: input.metadata ?? null,
        ip: input.req?.ip ?? null,
        userAgent: input.req?.get('user-agent') ?? null,
      },
    ],
    session ? { session } : {},
  );
  // Keep the reference to avoid unused var warnings in future edits.
  void log;
}

export async function recordAuditMany(inputs: AuditInput[]): Promise<void> {
  if (!inputs.length) return;
  await AuditLog.insertMany(
    inputs.map((input) => ({
      groupId: input.groupId ?? null,
      actorId: input.actorId ?? null,
      action: input.action,
      entityType: input.entityType ?? null,
      entityId: input.entityId ?? null,
      reason: input.reason ?? null,
      metadata: input.metadata ?? null,
      ip: input.req?.ip ?? null,
      userAgent: input.req?.get('user-agent') ?? null,
    })),
  );
}
