import type { Request, Response } from 'express';
import type { ExportFormat, ReportQueryInput } from '@hostelmate/shared';
import {
  buildReport,
  exportReport,
} from '../services/report.service';
import { getAuthedContext } from '../middleware/group';
import { query } from '../middleware/validate';
import { sendData } from '../utils/api';

export async function summary(req: Request, res: Response): Promise<void> {
  const ctx = getAuthedContext(req);
  const report = await buildReport({
    group: ctx.group,
    role: ctx.role,
    query: query<ReportQueryInput>(req),
  });
  sendData(res, report);
}

export async function download(req: Request, res: Response): Promise<void> {
  const ctx = getAuthedContext(req);
  const params = query<ReportQueryInput & { format: ExportFormat }>(req);
  const file = await exportReport({
    group: ctx.group,
    role: ctx.role,
    actorId: String(ctx.user._id),
    query: params,
    req,
  });

  res.setHeader('Content-Type', file.contentType);
  res.setHeader('Content-Length', String(file.buffer.length));
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${file.filename}"`,
  );
  res.setHeader('Cache-Control', 'private, no-store');
  res.send(file.buffer);
}
