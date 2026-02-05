import { Router } from 'express';
import { joinGroupSchema } from '@hostelmate/shared';
import {
  join,
  preview,
} from '../controllers/invitation.controller';
import { optionalAuth, requireAuth } from '../middleware/auth';
import { authLimiter } from '../middleware/rateLimit';
import { validate } from '../middleware/validate';
import { asyncHandler } from '../utils/asyncHandler';

const router = Router();

router.get('/:code/preview', optionalAuth, asyncHandler(preview));
router.post(
  '/join',
  requireAuth,
  authLimiter,
  validate({ body: joinGroupSchema }),
  asyncHandler(join),
);

export default router;
