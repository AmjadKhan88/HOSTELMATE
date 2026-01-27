import { Router } from 'express';
import { z } from 'zod';
import { updateProfileSchema } from '@hostelmate/shared';
import {
  addPushToken,
  deletePushToken,
  profile,
  updateMe,
} from '../controllers/user.controller';
import { validate } from '../middleware/validate';
import { asyncHandler } from '../utils/asyncHandler';

const router = Router();

const pushTokenBody = z.object({
  token: z.string().trim().min(8).max(300),
  platform: z.enum(['ios', 'android', 'web']).optional(),
  deviceId: z.string().trim().max(120).optional(),
});

router.get('/me', asyncHandler(profile));
router.patch('/me', validate({ body: updateProfileSchema }), asyncHandler(updateMe));
router.post('/push-token', validate({ body: pushTokenBody }), asyncHandler(addPushToken));
router.delete('/push-token', validate({ body: pushTokenBody }), asyncHandler(deletePushToken));

export default router;
