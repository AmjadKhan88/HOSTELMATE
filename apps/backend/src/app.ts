import path from 'node:path';
import compression from 'compression';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env';
import { databaseStatus } from './config/db';
import { requestLogger } from './middleware/requestLogger';
import { globalLimiter } from './middleware/rateLimit';
import { errorHandler, notFoundHandler } from './middleware/error';
import routes from './routes';
import { asyncHandler } from './utils/asyncHandler';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: false,
    }),
  );
  app.use(
    cors({
      origin(origin, callback) {
        if (
          !origin ||
          env.corsOrigins.includes(origin) ||
          (env.isDevelopment &&
            (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin) ||
              /^exp:\/\//i.test(origin)))
        ) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
      credentials: true,
      methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
      allowedHeaders: [
        'Authorization',
        'Content-Type',
        'Idempotency-Key',
        'X-Device-Name',
        'X-Device-Platform',
        'X-Request-Id',
      ],
      exposedHeaders: ['X-Request-Id', 'Content-Disposition'],
      maxAge: 86400,
    }),
  );
  app.use(compression());
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));
  app.use(requestLogger);

  app.use(
    '/uploads',
    express.static(path.resolve(process.cwd(), 'uploads'), {
      index: false,
      fallthrough: true,
      maxAge: '7d',
      setHeaders: (res) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
      },
    }),
  );

  app.get(
    '/api/health',
    asyncHandler(async (_req, res) => {
      const db = await databaseStatus();
      res.status(db === 'connected' ? 200 : 503).json({
        data: {
          status: db === 'connected' ? 'ok' : 'degraded',
          db,
          uptime: Math.round(process.uptime()),
          timestamp: new Date().toISOString(),
        },
      });
    }),
  );

  app.use('/api', globalLimiter, routes);

  app.get('/', (_req, res) => {
    res.json({
      data: {
        name: 'HostelMate API',
        version: '1.0.0',
        health: '/api/health',
      },
    });
  });

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
