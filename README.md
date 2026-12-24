# General Shop & Wholesale Billing System

A generalized Next.js + Prisma + PostgreSQL wholesale & retail catalog, billing, customer ledger, and thermal/PDF invoice application.

## First-Time Deployment Setup

1. Copy `env.example` to `.env` and fill in your **new** database (`DATABASE_URL`), `NEXTAUTH_SECRET`, `NEXTAUTH_URL`, and optional Cloudinary / Google OAuth / SMTP credentials.
2. Push the Prisma schema to your new database and generate the Prisma client:
   ```bash
   npx prisma generate
   npx prisma db push
   ```
3. Start the app (`npm run dev` or deploy to Vercel) and open `/setup` (or `/login`, which automatically redirects to `/setup` when no owner exists).
4. Fill in the **Shop Setup Form** (Owner account + Shop Name in English & Gujarati, Address, Phone, Email, Logo, etc.). All headers, public storefront, PDF invoices, and thermal receipts will automatically use your configured shop details.
5. You can update shop details or logo anytime from **Owner Portal → Shop Settings** (`/owner/settings`).
