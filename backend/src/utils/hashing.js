import { createHash } from 'node:crypto';

/** h1 and h2 are the first two 32-bit words of SHA-256(item), reduced mod m. */
export function hashPair(item, bitSize) {
  const digest = createHash('sha256').update(item, 'utf8').digest();
  // A zero step would make all k positions identical.
  return { h1: digest.readUInt32BE(0) % bitSize, h2: digest.readUInt32BE(4) % bitSize || 1 };
}

/** Double hashing: position(i) = (h1 + i * h2) mod m */
export function hashPositions(item, bitSize, hashCount) {
  const { h1, h2 } = hashPair(item, bitSize);
  // h1 and h2 are below bitSize, so h1 + i * h2 stays a safe integer (no BigInt needed).
  return Array.from({ length: hashCount }, (_, i) => (h1 + i * h2) % bitSize);
}
