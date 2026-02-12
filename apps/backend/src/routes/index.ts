import { Router } from 'express';
import authRoutes from './auth.routes';
import userRoutes from './user.routes';
import groupRoutes from './group.routes';
import invitationRoutes from './invitation.routes';
import notificationRoutes from './notification.routes';
import uploadRoutes from './upload.routes';
import { requireAuth } from '../middleware/auth';

const router = Router();

router.use('/auth', authRoutes);
router.use('/invitations', invitationRoutes);
router.use('/users', requireAuth, userRoutes);
router.use('/groups', requireAuth, groupRoutes);
router.use('/notifications', requireAuth, notificationRoutes);
router.use('/uploads', requireAuth, uploadRoutes);

export default router;
