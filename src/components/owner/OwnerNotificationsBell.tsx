'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import {
  Bell,
  KeyRound,
  Link2,
  ShieldAlert,
  Check,
  ExternalLink,
  X,
  RefreshCw,
} from 'lucide-react';
import { useLanguage } from '@/components/LanguageProvider';
import { useShopSettings } from '@/components/ShopSettingsProvider';
import { resolveCustomerPortalRequestAction } from '@/lib/customerPortalActions';

interface CustomerReqNotification {
  id: string;
  customerId: string;
  requestType: string;
  phone: string;
  note: string | null;
  createdAt: string;
  customerName: string;
  customerNameGu: string | null;
  portalShareToken: string | null;
  portalEnabled: boolean;
}

interface OwnerResetNotification {
  id: string;
  channel: string;
  createdAt: string;
  username: string;
  email: string | null;
  phone: string | null;
}

function formatTimeAgoIST(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.max(0, Math.floor(diffMs / 60000));
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export default function OwnerNotificationsBell() {
  const { lang } = useLanguage();
  const shop = useShopSettings();
  const isGu = lang === 'gu';
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [customerRequests, setCustomerRequests] = useState<CustomerReqNotification[]>([]);
  const [ownerResetRequests, setOwnerResetRequests] = useState<OwnerResetNotification[]>([]);
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const fetchNotifications = useCallback(async () => {
    if (!shop.isDbConfigured) {
      setHasLoadedOnce(true);
      return;
    }
    setIsLoading(true);
    try {
      const res = await fetch('/api/owner/notifications', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      setCustomerRequests(Array.isArray(data.customerRequests) ? data.customerRequests : []);
      setOwnerResetRequests(Array.isArray(data.ownerResetRequests) ? data.ownerResetRequests : []);
      setHasLoadedOnce(true);
    } catch {
    } finally {
      setIsLoading(false);
    }
  }, [shop.isDbConfigured]);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isOpen]);

  const totalCount = customerRequests.length + ownerResetRequests.length;

  const handleResolveCustomerReq = async (id: string) => {
    setResolvingId(id);
    setCustomerRequests((prev) => prev.filter((r) => r.id !== id));
    try {
      await resolveCustomerPortalRequestAction(id);
    } catch {
      fetchNotifications();
    } finally {
      setResolvingId(null);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          const next = !isOpen;
          setIsOpen(next);
          if (next && !hasLoadedOnce) fetchNotifications();
        }}
        className="relative h-8 w-8 lg:h-9 lg:w-9 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 flex items-center justify-center transition-all cursor-pointer shrink-0"
        title={isGu ? 'સૂચનાઓ (Notifications)' : 'Notifications'}
        aria-label="Notifications"
      >
        <Bell className="w-4 h-4" />
        {totalCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center shadow-xs">
            {totalCount > 9 ? '9+' : totalCount}
          </span>
        )}
      </button>

      {isOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[120] flex items-start justify-center sm:justify-end pt-14 sm:pt-16 px-2.5 sm:px-6 bg-slate-900/25 backdrop-blur-[1px]">
            <div
              className="fixed inset-0"
              onClick={() => setIsOpen(false)}
            />
            <div
              ref={containerRef}
              className="relative w-full sm:w-96 rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden z-10 animate-in fade-in zoom-in-95 duration-150"
            >
              <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-extrabold text-slate-900">
                    {isGu ? 'નોટિફિકેશન' : 'Notifications'}
                  </span>
                  {totalCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-bold">
                      {totalCount}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={fetchNotifications}
                    className="p-1 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-200/60 cursor-pointer"
                    title="Refresh"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsOpen(false)}
                    className="p-1 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-200/60 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="max-h-[72vh] overflow-y-auto divide-y divide-slate-100">
                {totalCount === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">
                    {isGu ? 'કોઈ નવી વિનંતી નથી.' : 'No pending requests right now.'}
                  </div>
                ) : (
                  <>
                    {ownerResetRequests.map((req) => (
                      <div key={req.id} className="p-3.5 bg-amber-50/40 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start gap-2 min-w-0">
                            <span className="w-7 h-7 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center shrink-0 mt-0.5">
                              <ShieldAlert className="w-4 h-4" />
                            </span>
                            <div className="min-w-0">
                              <p className="text-xs font-extrabold text-slate-900 truncate">
                                {req.username} — Owner Approval
                              </p>
                              <p className="text-[11px] text-slate-600">
                                Requested password reset approval ({req.channel})
                              </p>
                            </div>
                          </div>
                          <span className="text-[10px] font-semibold text-slate-400 shrink-0">
                            {formatTimeAgoIST(req.createdAt)}
                          </span>
                        </div>
                        <div className="flex justify-end">
                          <Link
                            href="/owner/owners"
                            onClick={() => setIsOpen(false)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold"
                          >
                            <span>Review &amp; Approve</span>
                            <ExternalLink className="w-3 h-3" />
                          </Link>
                        </div>
                      </div>
                    ))}

                    {customerRequests.map((req) => {
                      const displayName =
                        isGu && req.customerNameGu ? req.customerNameGu : req.customerName;
                      const typeLabel =
                        req.requestType === 'GET_LINK'
                          ? isGu
                            ? 'શેર લિંક જોઈએ છે'
                            : 'Get Share Link'
                          : req.requestType === 'ENABLE_ACCESS'
                            ? isGu
                              ? 'એક્સેસ ચાલુ કરો'
                              : 'Enable Access'
                            : isGu
                              ? 'નવો PIN જોઈએ છે'
                              : 'Update / New PIN';

                      return (
                        <div key={req.id} className="p-3.5 space-y-2 hover:bg-slate-50/70">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-start gap-2 min-w-0">
                              <span className="w-7 h-7 rounded-lg bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center shrink-0 mt-0.5">
                                {req.requestType === 'GET_LINK' ? (
                                  <Link2 className="w-3.5 h-3.5" />
                                ) : (
                                  <KeyRound className="w-3.5 h-3.5" />
                                )}
                              </span>
                              <div className="min-w-0">
                                <p className="text-xs font-extrabold text-slate-900 truncate">
                                  {displayName}
                                </p>
                                <p className="text-[11px] text-slate-500">
                                  {req.phone} •{' '}
                                  <span className="font-bold text-blue-700">{typeLabel}</span>
                                </p>
                                {req.note && (
                                  <p className="text-[11px] text-slate-600 mt-0.5 break-words">
                                    &ldquo;{req.note}&rdquo;
                                  </p>
                                )}
                              </div>
                            </div>
                            <span className="text-[10px] font-semibold text-slate-400 shrink-0">
                              {formatTimeAgoIST(req.createdAt)}
                            </span>
                          </div>

                          <div className="flex items-center justify-end gap-1.5">
                            <Link
                              href={`/owner/customers/${req.customerId}`}
                              onClick={() => setIsOpen(false)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold"
                            >
                              <span>{isGu ? 'ગ્રાહક ખોલો' : 'Open Customer'}</span>
                              <ExternalLink className="w-3 h-3" />
                            </Link>
                            <button
                              type="button"
                              disabled={resolvingId === req.id}
                              onClick={() => handleResolveCustomerReq(req.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-emerald-50 hover:border-emerald-200 hover:text-emerald-700 text-slate-600 text-[11px] font-bold cursor-pointer"
                            >
                              <Check className="w-3 h-3" />
                              <span>{isGu ? 'પૂર્ણ' : 'Done'}</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
