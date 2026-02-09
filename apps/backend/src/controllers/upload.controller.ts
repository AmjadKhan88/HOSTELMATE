import type { Request, Response } from 'express';
import { storeUpload } from '../services/upload.service';
import { query } from '../middleware/validate';
import { sendData } from '../utils/api';

export async function upload(req: Request, res: Response): Promise<void> {
  const params = query<{ purpose?: 'receipt' | 'avatar' | 'group-avatar' }>(req);
  const result = await storeUpload(req.file, params.purpose ?? 'receipt');
  sendData(res, result, 201);
}
