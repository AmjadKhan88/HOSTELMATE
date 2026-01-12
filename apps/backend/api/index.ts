import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApp } from '../src/app';
import { connectDatabase } from '../src/config/db';
import { logger } from '../src/config/logger';

const app = createApp();

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    await connectDatabase();
    app(req, res);
  } catch (error) {
    logger.error({ err: error }, 'Vercel request could not connect to MongoDB');
    if (!res.headersSent) {
      res.statusCode = 503;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ error: { code: 'DATABASE_UNAVAILABLE', message: 'Service temporarily unavailable' } }));
    }
  }
}
