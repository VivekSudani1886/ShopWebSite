import crypto from 'node:crypto';
import bcrypt from 'bcrypt';

export {
  MIN_OWNER_PASSWORD_LENGTH,
  MAX_OWNER_PASSWORD_LENGTH,
  PASSWORD_EXPIRY_DAYS,
  PASSWORD_EXPIRY_MS,
  isOwnerPasswordExpired,
  validateNewPassword,
} from '@/lib/passwordPolicy';

const BCRYPT_HASH_PATTERN = /^\$2[aby]\$\d{2}\$/;
const BCRYPT_SALT_ROUNDS = 10;

export function generateResetTokenSecret(): string {
  return crypto.randomBytes(32).toString('base64url');
}

export function hashResetCode(requestId: string, secretValue: string, signingKey: string): string {
  return crypto
    .createHmac('sha256', signingKey)
    .update(`${requestId}:${secretValue.trim()}`)
    .digest('hex');
}

export function verifyResetCodeHash(
  requestId: string,
  submittedSecret: string,
  expectedHash: string,
  signingKey: string
): boolean {
  const actualHash = hashResetCode(requestId, submittedSecret, signingKey);
  const actualBuf = Buffer.from(actualHash, 'utf8');
  const expectedBuf = Buffer.from(expectedHash, 'utf8');
  if (actualBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

export function isBcryptHash(value: string): boolean {
  return BCRYPT_HASH_PATTERN.test(value);
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
}

export async function verifyPassword(
  password: string,
  storedHashOrPlaintext: string
): Promise<boolean> {
  if (!password || !storedHashOrPlaintext) {
    return false;
  }

  if (isBcryptHash(storedHashOrPlaintext)) {
    return bcrypt.compare(password, storedHashOrPlaintext);
  }

  // Backward-compatible plaintext fallback for legacy owners created before hashing
  return password === storedHashOrPlaintext;
}

export function normalizePhone(
  raw: FormDataEntryValue | string | null | undefined
): string | null {
  if (typeof raw !== 'string') {
    return null;
  }
  const normalized = raw.trim().replace(/[\s\-()]/g, '');
  return normalized || null;
}

export function normalizeOptionalEmail(
  raw: FormDataEntryValue | string | null | undefined
): string | null {
  if (typeof raw !== 'string') {
    return null;
  }
  const normalized = raw.trim().toLowerCase();
  return normalized || null;
}

