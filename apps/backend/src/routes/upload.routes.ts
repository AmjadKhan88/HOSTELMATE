import { Router } from 'express';
import { z } from 'zod';
import { upload } from '../controllers/upload.controller';
import { uploadMiddleware } from '../services/upload.service';
import { uploadLimiter } from '../middleware/rateLimit';
import { validate } from '../middleware/validate';
import { asyncHandler } from '../utils/asyncHandler';

const router = Router();

const querySchema = z.object({
  purpose: z.enum(['receipt', 'avatar', 'group-avatar']).optional(),
});

router.post(
  '/',
  uploadLimiter,
  uploadMiddleware.single('file'),
  validate({ query: querySchema }),
  asyncHandler(upload),
);

export default router;
