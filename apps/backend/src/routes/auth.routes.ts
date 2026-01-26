import { Router } from 'express';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  refreshTokenSchema,
  registerSchema,
  resetPasswordSchema,
} from '@hostelmate/shared';
import {
  deleteAccount,
  forgotPassword,
  login,
  logoutSession,
  me,
  refresh,
  register,
  resetPasswordWithToken,
  revokeEverySession,
  revokeOneSession,
  sessions,
  updatePassword,
} from '../controllers/auth.controller';
import { requireAuth } from '../middleware/auth';
import { authLimiter } from '../middleware/rateLimit';
import { validate } from '../middleware/validate';
import { asyncHandler } from '../utils/asyncHandler';

const router = Router();

router.post('/register', authLimiter, validate({ body: registerSchema }), asyncHandler(register));
router.post('/login', authLimiter, validate({ body: loginSchema }), asyncHandler(login));
router.post('/refresh', authLimiter, validate({ body: refreshTokenSchema }), asyncHandler(refresh));
router.post('/logout', validate({ body: refreshTokenSchema }), asyncHandler(logoutSession));
router.post(
  '/forgot-password',
  authLimiter,
  validate({ body: forgotPasswordSchema }),
  asyncHandler(forgotPassword),
);
router.post(
  '/reset-password',
  authLimiter,
  validate({ body: resetPasswordSchema }),
  asyncHandler(resetPasswordWithToken),
);

router.get('/me', requireAuth, asyncHandler(me));
router.post(
  '/change-password',
  requireAuth,
  validate({ body: changePasswordSchema }),
  asyncHandler(updatePassword),
);
router.get('/sessions', requireAuth, asyncHandler(sessions));
router.delete('/sessions/:familyId', requireAuth, asyncHandler(revokeOneSession));
router.delete('/sessions', requireAuth, asyncHandler(revokeEverySession));
router.delete('/account', requireAuth, asyncHandler(deleteAccount));

export default router;
