import * as Crypto from 'expo-crypto';

export function createIdempotencyKey(prefix = 'hm'): string {
  const random =
    typeof Crypto.randomUUID === 'function'
      ? Crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  return `${prefix}-${random}`;
}
