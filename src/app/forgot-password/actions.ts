'use server';

import crypto from 'node:crypto';
import { cookies, headers } from 'next/headers';
import prisma from '@/lib/prisma';
import {
  generateResetTokenSecret,
  hashPassword,
  hashResetCode,
  normalizePhone,
  verifyResetCodeHash,
} from '@/lib/ownerAuthHelpers';
import {
  isGmailSenderConfigured,
  sendOwnerPasswordResetLinkEmail,
} from '@/lib/ownerMailer';
import { validateResetToken } from '@/lib/ownerResetToken';
import {
  getAuthSecret,
  invalidateOwnerCaches,
} from '@/lib/ownerSession';
import {
  OWNER_VERIFY_REQUEST_EXPIRY_HOURS,
  RESET_LINK_EXPIRY_MINUTES,
  RESET_REQUEST_COOLDOWN_MS,
  validateNewPassword,
} from '@/lib/passwordPolicy';

const RESET_CLAIM_COOKIE = 'shop_owner_reset_claim';

export interface ForgotPasswordActionResult {
  success?: boolean;
  error?: string;
  message?: string;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function resolveAppBaseUrl(): Promise<string> {
  const headerStore = await headers();
  const host = headerStore.get('x-forwarded-host') || headerStore.get('host');
  const protoHeader = headerStore.get('x-forwarded-proto');
  if (host) {
    const protocol = protoHeader || (host.includes('localhost') || host.startsWith('127.') ? 'http' : 'https');
    return `${protocol}://${host}`;
  }
  return (process.env.NEXTAUTH_URL || 'http://localhost:3000').replace(/\/+$/, '');
}

export async function requestPasswordResetLink(
  rawEmail: string
): Promise<ForgotPasswordActionResult> {
  if (!process.env.DATABASE_URL?.trim()) {
    return { error: 'Database is not configured yet.' };
  }
  const email = rawEmail.trim().toLowerCase();
  if (!email || !EMAIL_PATTERN.test(email)) {
    return { error: 'Please enter a valid registered email address.' };
  }

  const owner = await prisma.owner.findFirst({
    where: {
      email: { equals: email, mode: 'insensitive' },
    },
  });

  if (!owner || !owner.email) {
    return { error: 'No owner exists with this email.' };
  }

  if (!owner.isActive) {
    return { error: 'This owner account is inactive. Please contact the Primary Owner.' };
  }

  if (!isGmailSenderConfigured()) {
    return {
      error:
        'Gmail sender is not configured yet. Add SMTP_USER (or GMAIL_USER) and SMTP_PASS (Gmail App Password) in .env and restart the server.',
    };
  }

  if (!prisma.passwordResetRequest) {
    return {
      error:
        'Prisma client updated with PasswordResetRequest. Please restart your Next.js dev server and try again.',
    };
  }

  const linkSentMessage = `A password reset link has been sent to ${owner.email}. Please check your Gmail inbox.`;

  const now = new Date();
  const recentRequest = await prisma.passwordResetRequest.findFirst({
    where: {
      ownerId: owner.id,
      channel: 'GMAIL_LINK',
      status: 'PENDING',
      expiresAt: { gt: now },
      createdAt: { gt: new Date(now.getTime() - RESET_REQUEST_COOLDOWN_MS) },
    },
    select: { id: true },
  });

  if (recentRequest) {
    return { error: 'Please wait 1 minute before requesting another reset link.' };
  }

  await prisma.passwordResetRequest.updateMany({
    where: {
      ownerId: owner.id,
      channel: 'GMAIL_LINK',
      status: 'PENDING',
    },
    data: { status: 'CANCELLED' },
  });

  const requestId = crypto.randomUUID();
  const rawSecret = generateResetTokenSecret();
  const codeHash = hashResetCode(requestId, rawSecret, getAuthSecret());
  const expiresAt = new Date(now.getTime() + RESET_LINK_EXPIRY_MINUTES * 60 * 1000);

  await prisma.passwordResetRequest.create({
    data: {
      id: requestId,
      ownerId: owner.id,
      channel: 'GMAIL_LINK',
      codeHash,
      status: 'PENDING',
      expiresAt,
    },
  });

  const baseUrl = await resolveAppBaseUrl();
  const resetUrl = `${baseUrl}/reset-password?token=${encodeURIComponent(
    `${requestId}.${rawSecret}`
  )}`;

  try {
    await sendOwnerPasswordResetLinkEmail({
      to: owner.email,
      username: owner.username,
      resetUrl,
      expiresInMinutes: RESET_LINK_EXPIRY_MINUTES,
    });
  } catch (err) {
    console.error('Failed to send owner password reset link email:', err);
    await prisma.passwordResetRequest.update({
      where: { id: requestId },
      data: { status: 'CANCELLED' },
    });
    return {
      error:
        'Failed to send email via Gmail SMTP. Check SMTP_USER / SMTP_PASS (Gmail App Password) in .env and try again.',
    };
  }

  return { success: true, message: linkSentMessage };
}

export async function resetPasswordWithToken(input: {
  token: string;
  newPassword: string;
  confirmPassword: string;
}): Promise<ForgotPasswordActionResult> {
  if (!process.env.DATABASE_URL?.trim()) {
    return { error: 'Database is not configured yet.' };
  }
  const newPassword = (input.newPassword || '').trim();
  const confirmPassword = (input.confirmPassword || '').trim();

  const passwordError = validateNewPassword(newPassword, confirmPassword);
  if (passwordError) {
    return { error: passwordError };
  }

  const verified = await validateResetToken(input.token);
  if (!verified) {
    return { error: 'This reset link is invalid or has expired. Please request a new one.' };
  }

  const hashedPassword = await hashPassword(newPassword);
  const now = new Date();

  const updated = await prisma.$transaction(async (tx) => {
    const claimed = await tx.passwordResetRequest.updateMany({
      where: {
        id: verified.requestId,
        OR: [
          { channel: 'GMAIL_LINK', status: 'PENDING' },
          { channel: 'OWNER_VERIFY', status: 'APPROVED', approvedBy: { not: null } },
        ],
        expiresAt: { gt: now },
      },
      data: {
        status: 'USED',
        usedAt: now,
      },
    });

    if (claimed.count === 0) {
      return false;
    }

    await tx.owner.update({
      where: { id: verified.ownerId },
      data: {
        password: hashedPassword,
        passwordUpdatedAt: now,
      },
    });

    await tx.passwordResetRequest.updateMany({
      where: {
        ownerId: verified.ownerId,
        id: { not: verified.requestId },
        status: { in: ['PENDING', 'APPROVED'] },
      },
      data: { status: 'CANCELLED' },
    });

    return true;
  });

  if (!updated) {
    return { error: 'This reset link has already been used or expired. Please request a new one.' };
  }

  const cookieStore = await cookies();
  cookieStore.delete(RESET_CLAIM_COOKIE);

  invalidateOwnerCaches(verified.ownerId);

  return {
    success: true,
    message: 'Password updated! Sign in with your new password.',
  };
}

export async function requestPrimaryOwnerVerification(input: {
  phone: string;
}): Promise<ForgotPasswordActionResult> {
  if (!process.env.DATABASE_URL?.trim()) {
    return { error: 'Database is not configured yet.' };
  }
  const submittedPhone = normalizePhone(input.phone || '');

  if (!submittedPhone || submittedPhone.length !== 10) {
    return { error: 'Please enter a valid 10-digit registered phone number.' };
  }

  if (!prisma.passwordResetRequest) {
    return {
      error:
        'Prisma client updated with PasswordResetRequest. Please restart your Next.js dev server and try again.',
    };
  }

  const owner = await prisma.owner.findFirst({
    where: {
      phone: submittedPhone,
    },
  });

  if (!owner) {
    return { error: 'No owner account found with this phone number.' };
  }

  if (!owner.isActive) {
    return { error: 'This owner account is inactive. Please contact the Primary Owner.' };
  }

  if (owner.isPrimary) {
    return { error: 'Primary Owner must use the Gmail Reset Link option.' };
  }

  await prisma.passwordResetRequest.updateMany({
    where: {
      ownerId: owner.id,
      channel: 'OWNER_VERIFY',
      status: { in: ['PENDING', 'APPROVED'] },
    },
    data: { status: 'CANCELLED' },
  });

  const requestId = crypto.randomUUID();
  const now = new Date();
  const expiresAt = new Date(
    now.getTime() + OWNER_VERIFY_REQUEST_EXPIRY_HOURS * 60 * 60 * 1000
  );

  await prisma.passwordResetRequest.create({
    data: {
      id: requestId,
      ownerId: owner.id,
      channel: 'OWNER_VERIFY',
      status: 'PENDING',
      expiresAt,
    },
  });

  const claimSignature = hashResetCode(requestId, 'browser-claim', getAuthSecret());
  const headerStore = await headers();
  const isHttps = headerStore.get('x-forwarded-proto') === 'https';
  const cookieStore = await cookies();
  cookieStore.set(RESET_CLAIM_COOKIE, `${requestId}.${claimSignature}`, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: isHttps,
    maxAge: OWNER_VERIFY_REQUEST_EXPIRY_HOURS * 60 * 60,
  });

  invalidateOwnerCaches(owner.id);

  return {
    success: true,
    message:
      'Verification request sent! Once the Primary Owner verifies & approves your account on Manage Owners, click Check Approval Status below to change your password.',
  };
}

export async function claimApprovedVerificationReset(): Promise<{
  status: 'PENDING' | 'APPROVED' | 'EXPIRED';
  resetPath?: string;
  message?: string;
  error?: string;
}> {
  if (!process.env.DATABASE_URL?.trim()) {
    return {
      status: 'EXPIRED',
      error: 'Database is not configured yet.',
    };
  }
  if (!prisma.passwordResetRequest) {
    return {
      status: 'EXPIRED',
      error: 'Please restart the Next.js dev server and submit your request again.',
    };
  }

  const cookieStore = await cookies();
  const claimValue = cookieStore.get(RESET_CLAIM_COOKIE)?.value;
  if (!claimValue) {
    return {
      status: 'EXPIRED',
      error: 'No pending verification session found on this browser. Please submit a new request.',
    };
  }

  const dotIdx = claimValue.indexOf('.');
  if (dotIdx <= 0 || dotIdx === claimValue.length - 1) {
    cookieStore.delete(RESET_CLAIM_COOKIE);
    return { status: 'EXPIRED', error: 'Invalid verification session.' };
  }

  const requestId = claimValue.slice(0, dotIdx);
  const sig = claimValue.slice(dotIdx + 1);
  if (!verifyResetCodeHash(requestId, 'browser-claim', sig, getAuthSecret())) {
    cookieStore.delete(RESET_CLAIM_COOKIE);
    return { status: 'EXPIRED', error: 'Invalid verification session.' };
  }

  const record = await prisma.passwordResetRequest.findUnique({
    where: { id: requestId },
    include: {
      owner: {
        select: { id: true, isActive: true, email: true },
      },
    },
  });

  const now = new Date();
  if (
    !record ||
    record.channel !== 'OWNER_VERIFY' ||
    record.expiresAt <= now ||
    !record.owner?.isActive ||
    record.status === 'CANCELLED' ||
    record.status === 'USED'
  ) {
    cookieStore.delete(RESET_CLAIM_COOKIE);
    return {
      status: 'EXPIRED',
      error: 'This verification request was rejected or expired. Submit a new request if needed.',
    };
  }

  if (record.status === 'PENDING' || !record.approvedBy) {
    return {
      status: 'PENDING',
      message:
        'Still waiting for the Primary Owner to verify and approve your request on Manage Owners.',
    };
  }

  // Approved by Primary Owner -> mint a fresh single-use reset token for this verified browser
  const rawSecret = generateResetTokenSecret();
  const codeHash = hashResetCode(record.id, rawSecret, getAuthSecret());
  await prisma.passwordResetRequest.update({
    where: { id: record.id },
    data: { codeHash },
  });

  cookieStore.delete(RESET_CLAIM_COOKIE);

  return {
    status: 'APPROVED',
    resetPath: `/reset-password?token=${encodeURIComponent(`${record.id}.${rawSecret}`)}`,
  };
}
