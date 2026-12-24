import crypto from 'crypto';

function getSigningSecret(): string {
  return (
    process.env.NEXTAUTH_SECRET ||
    process.env.AUTH_SECRET ||
    'fallback_secret_for_development_only_123'
  );
}

/**
 * Generates an HMAC-SHA256 signed token allowing 1-tap bill view/download from emails.
 */
export function createBillPrintToken(billId: string, ttlDays = 30): string {
  const exp = Math.floor(Date.now() / 1000) + ttlDays * 24 * 60 * 60;
  const payload = `${billId}:${exp}`;
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payload)
    .digest('base64url');
  return `${exp}.${sig}`;
}

/**
 * Verifies a signed bill print token and checks expiration.
 */
export function verifyBillPrintToken(billId: string, token: string): boolean {
  if (!billId || !token) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;

  const [expStr, sig] = parts;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) {
    return false;
  }

  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(`${billId}:${exp}`)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expectedBuf);
}

/**
 * Resolves the public application base URL for clickable email links.
 */
export function getAppBaseUrl(): string {
  const raw =
    process.env.NEXTAUTH_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '') ||
    'http://localhost:3000';
  return raw.replace(/\/+$/, '');
}
