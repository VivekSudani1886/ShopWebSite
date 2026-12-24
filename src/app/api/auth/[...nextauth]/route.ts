import { NextRequest, NextResponse } from "next/server";
import NextAuth, { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import GoogleProvider from "next-auth/providers/google";
import {
  authenticateOwnerCredentials,
  findActiveOwnerByEmail,
  findOwnerByEmail,
  getAuthSecret,
  getPasswordTimestampMs,
} from "@/lib/ownerSession";

const isGoogleAuthConfigured = Boolean(
  process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
);

const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      name: "Credentials",
      credentials: {
        identifier: { label: "Username/Email/Phone", type: "text" },
        password: { label: "Password", type: "password" }
      },
      async authorize(credentials) {
        if (!process.env.DATABASE_URL?.trim()) return null;
        if (!credentials?.identifier || !credentials?.password) return null;
        const user = await authenticateOwnerCredentials(
          credentials.identifier,
          credentials.password
        );
        if (!user) return null;
        return {
          id: user.id,
          name: user.username,
          email: user.email,
          pwdAt: getPasswordTimestampMs(user.passwordUpdatedAt),
        };
      }
    }),
    ...(isGoogleAuthConfigured
      ? [
          GoogleProvider({
            clientId: process.env.GOOGLE_CLIENT_ID as string,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET as string,
          }),
        ]
      : []),
  ],
  session: {
    strategy: "jwt",
    maxAge: 30 * 24 * 60 * 60, // 30 days session persistence
  },
  pages: {
    signIn: '/login',
    error: '/login',
  },
  callbacks: {
    async signIn({ user, account, profile }) {
      if (account?.provider === 'google') {
        const googleProfile = profile as { email_verified?: boolean } | undefined;
        if (!user.email || googleProfile?.email_verified !== true) {
          return '/login?error=GoogleEmailUnverified';
        }
        const dbOwner = await findOwnerByEmail(user.email);
        if (!dbOwner) {
          return '/login?error=OwnerEmailNotFound';
        }
        if (!dbOwner.isActive) {
          return '/login?error=OwnerAccountInactive';
        }
      }
      return true;
    },
    async jwt({ token, user, account }) {
      if (account?.provider === 'google' && user?.email) {
        const dbOwner = await findActiveOwnerByEmail(user.email);
        if (dbOwner) {
          token.id = dbOwner.id;
          token.sub = dbOwner.id;
          token.name = dbOwner.username;
          token.email = dbOwner.email;
          token.pwdAt = getPasswordTimestampMs(dbOwner.passwordUpdatedAt);
        }
        return token;
      }
      if (user) {
        token.id = user.id;
        token.pwdAt = (user as { pwdAt?: number }).pwdAt ?? 0;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        (session.user as { id?: unknown }).id = token.id;
      }
      return session;
    }
  },
  secret: getAuthSecret(),
};

const handler = NextAuth(authOptions);

function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}

export async function GET(req: NextRequest, context: { params: Promise<{ nextauth: string[] }> }) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "Database is not configured yet." }, { status: 503 });
  }
  return handler(req, context);
}

export async function POST(req: NextRequest, context: { params: Promise<{ nextauth: string[] }> }) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "Database is not configured yet." }, { status: 503 });
  }
  return handler(req, context);
}
