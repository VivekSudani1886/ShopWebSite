import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { getAuthenticatedOwner } from '@/lib/auth';
import { isDummyMode } from '@/lib/devDummyStore';

export const dynamic = 'force-dynamic';

export async function GET() {
  if (!isDummyMode() && !process.env.DATABASE_URL?.trim()) {
    return NextResponse.json(
      { authenticated: false },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  }

  const owner = await getAuthenticatedOwner();
  const authenticated = Boolean(owner);

  const response = NextResponse.json(
    { authenticated },
    {
      headers: {
        'Cache-Control': 'no-store, max-age=0',
      },
    }
  );

  // Clean up stale session cookies on the browser when session was invalidated
  if (!authenticated) {
    const cookieStore = await cookies();
    if (cookieStore.get('next-auth.session-token')) {
      response.cookies.delete('next-auth.session-token');
    }
    if (cookieStore.get('__Secure-next-auth.session-token')) {
      response.cookies.delete('__Secure-next-auth.session-token');
    }
    if (cookieStore.get('shop_owner_hint')) {
      response.cookies.delete('shop_owner_hint');
    }
  }

  return response;
}

