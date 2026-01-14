import mongoose, { type ClientSession } from 'mongoose';

/**
 * Runs an accounting operation inside a MongoDB multi-document transaction and
 * retries automatically on transient errors. Requires a MongoDB replica set, such as Atlas.
 */
export async function withTransaction<T>(
  fn: (session: ClientSession) => Promise<T>,
): Promise<T> {
  const session = await mongoose.startSession();
  try {
    let result!: T;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}
