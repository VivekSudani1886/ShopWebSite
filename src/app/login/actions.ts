'use server';

import { isOwnerPasswordExpired } from '@/lib/passwordPolicy';
import {
  authenticateOwnerCredentials,
  issueOwnerSessionCookie,
} from '@/lib/ownerSession';

export async function loginAction(formData: FormData) {
  const identifier = (formData.get('identifier') as string)?.trim();
  const password = (formData.get('password') as string)?.trim();

  if (!identifier || !password) {
    return { error: 'Identifier and password are required' };
  }

  const user = await authenticateOwnerCredentials(identifier, password);
  if (!user) {
    return { error: 'Invalid credentials' };
  }

  await issueOwnerSessionCookie({
    id: user.id,
    username: user.username,
    email: user.email,
    passwordUpdatedAt: user.passwordUpdatedAt,
  });

  const requiresPasswordChange = isOwnerPasswordExpired(
    user.passwordUpdatedAt,
    user.createdAt
  );

  return { success: true, requiresPasswordChange };
}
