import http from 'node:http';
import { createApp } from './app';
import { connectDatabase, disconnectDatabase } from './config/db';
import { env } from './config/env';
import { logger } from './config/logger';
import { startDeadlineJob, stopDeadlineJob } from './jobs/deadlineReminder.job';

async function main(): Promise<void> {
  if (env.isProduction && env.uploadDriver === 'local') {
    throw new Error('Refusing to start: configure Cloudinary before running in production.');
  }
  if (env.isProduction && !env.RESEND_API_KEY) {
    logger.warn('RESEND_API_KEY is not set; password reset emails will be skipped.');
  }

  await connectDatabase();
  const app = createApp();
  const server = http.createServer(app);

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(env.PORT, '0.0.0.0', () => {
      server.off('error', reject);
      resolve();
    });
  });

  logger.info({ port: env.PORT, env: env.NODE_ENV }, 'HostelMate API listening');
  if (env.deadlineJobEnabled) startDeadlineJob();

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, 'Shutting down gracefully');
    stopDeadlineJob();

    const forced = setTimeout(() => {
      logger.error('Graceful shutdown timed out; forcing exit');
      process.exit(1);
    }, 10_000);
    forced.unref();

    await new Promise<void>((resolve) => {
      server.close(() => resolve());
      setTimeout(resolve, 5_000).unref();
    });
    await disconnectDatabase();
    clearTimeout(forced);
    process.exit(0);
  };

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

process.on('unhandledRejection', (reason) => {
  logger.error({ err: reason }, 'Unhandled promise rejection');
});

process.on('uncaughtException', (error) => {
  logger.fatal({ err: error }, 'Uncaught exception');
  process.exit(1);
});

void main().catch((error) => {
  logger.fatal({ err: error }, 'Failed to start HostelMate API');
  process.exit(1);
});
