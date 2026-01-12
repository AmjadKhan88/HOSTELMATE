import type { HydratedDocument } from 'mongoose';
import type { EffectiveRole } from '@hostelmate/shared';
import type { IUser } from '../models/user.model';
import type { IGroup } from '../models/group.model';
import type { IMembership } from '../models/membership.model';

declare global {
  namespace Express {
    interface Request {
      auth?: {
        user: HydratedDocument<IUser>;
        group?: HydratedDocument<IGroup>;
        membership?: HydratedDocument<IMembership>;
        effectiveRole?: EffectiveRole;
        sessionId?: string;
      };
      validated?: {
        body: unknown;
        query: unknown;
        params: unknown;
      };
      idempotencyKey?: string;
    }
  }
}

export {};
