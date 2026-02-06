import { Router } from 'express';
import { notificationQuerySchema, objectIdSchema } from '@hostelmate/shared';
import { z } from 'zod';
import {
  list,
  markAllRead,
  markRead,
  unreadCount,
} from '../controllers/notification.controller';
import { validate } from '../middleware/validate';
import { asyncHandler } from '../utils/asyncHandler';

const router = Router();
const notificationParams = z.object({ notificationId: objectIdSchema });

router.get('/', validate({ query: notificationQuerySchema }), asyncHandler(list));
router.get('/unread-count', asyncHandler(unreadCount));
router.post('/read-all', asyncHandler(markAllRead));
router.post(
  '/:notificationId/read',
  validate({ params: notificationParams }),
  asyncHandler(markRead),
);

export default router;
