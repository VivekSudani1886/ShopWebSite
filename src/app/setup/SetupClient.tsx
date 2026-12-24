'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { ShieldCheck, Sparkles } from 'lucide-react';
import ShopSettingsForm, { type ShopFormValues } from '@/components/owner/ShopSettingsForm';
import type { ShopSettingsData } from '@/lib/shopSettings';

export default function SetupClient({
  initialData,
}: {
  initialData: ShopSettingsData;
}) {
  const router = useRouter();
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');

  const handleSetupSubmit = async (shopValues: ShopFormValues) => {
    if (!username.trim() || username.trim().length < 3) {
      toast.error('Owner username must be at least 3 characters.');
      return;
    }
    if (!password || password.length < 6) {
      toast.error('Owner password must be at least 6 characters.');
      return;
    }

    const res = await fetch('/api/setup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        owner: {
          username: username.trim(),
          password,
          email: ownerEmail.trim(),
          phone: ownerPhone.trim(),
        },
        shop: shopValues,
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast.error(data.error || 'Setup failed.');
      return;
    }

    toast.success('Shop setup completed! Please sign in with your new owner account.');
    router.push('/login');
    router.refresh();
  };

  return (
    <div className="min-h-screen bg-slate-50 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="rounded-2xl bg-gradient-to-r from-blue-700 to-indigo-700 p-6 text-white shadow-md">
          <div className="flex items-center gap-2 text-blue-100 text-xs font-bold uppercase tracking-wider mb-1">
            <Sparkles className="h-4 w-4" />
            <span>First-Time Deployment Setup</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
            Configure Your Shop & Owner Account
          </h1>
          <p className="text-sm text-blue-100 mt-1">
            Enter your shop name (English &amp; Gujarati), address, contact details, and logo. All headers, invoices, and bills will automatically use these details.
          </p>
        </div>

        <ShopSettingsForm
          initialData={initialData}
          submitLabel="Complete Setup & Create Shop"
          onSubmitValues={handleSetupSubmit}
          alwaysShowSubmit
          extraTopContent={
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
              <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                <ShieldCheck className="h-5 w-5 text-blue-600" />
                <h2 className="text-base font-extrabold text-slate-900">
                  Primary Owner Account
                </h2>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Owner Username *
                  </label>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="admin"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Owner Password *
                  </label>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Owner Login Email (Optional)
                  </label>
                  <input
                    type="email"
                    value={ownerEmail}
                    onChange={(e) => setOwnerEmail(e.target.value)}
                    placeholder="owner@example.com"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Owner Mobile (Optional)
                  </label>
                  <input
                    type="text"
                    value={ownerPhone}
                    onChange={(e) => setOwnerPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
              </div>
            </div>
          }
        />
      </div>
    </div>
  );
}
