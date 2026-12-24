'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useRouter } from 'next/navigation';
import {
  OWNER_BILL_CHANGE_EVENT,
  OWNER_BILL_OPEN_EVENT,
  getOwnerLiveBillCount,
} from '@/lib/ownerBillDraft';
import {
  LayoutDashboard,
  Users,
  ShieldCheck,
  User,
  ExternalLink,
  Menu,
  X,
  ChevronRight,
  FileSpreadsheet,
  Pin,
  PinOff,
  Plus,
  Loader2,
  Receipt,
  History,
  TrendingUp,
  IndianRupee,
  Package,
  Store,
  AlertTriangle,
  BookOpen
} from 'lucide-react';
import LogoutButton from '@/components/owner/LogoutButton';
import LanguageToggle from '@/components/LanguageToggle';
import OwnerNotificationsBell from '@/components/owner/OwnerNotificationsBell';
import OwnerGuideModal from '@/components/owner/OwnerGuideModal';
import { useLanguage } from '@/components/LanguageProvider';
import { useShopSettings } from '@/components/ShopSettingsProvider';
import { getLocalizedShopField } from '@/lib/shopSettings';
import ResponsiveBrandTitle from '@/components/ResponsiveBrandTitle';

interface OwnerShellProps {
  user: {
    id?: string;
    username?: string | null;
    email?: string | null;
    image?: string | null;
    isPrimary?: boolean;
  };
  children: React.ReactNode;
}

export default function OwnerShell({ user, children }: OwnerShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { lang } = useLanguage();
  const shop = useShopSettings();
  const fullShopName = getLocalizedShopField(shop, lang);
  const shortShopName = getLocalizedShopField(shop.shortNameEn, shop.shortNameGu, lang, fullShopName);
  const shopLogoUrl = shop.logoUrl || '/logo.png';
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [navigatingHref, setNavigatingHref] = useState<string | null>(null);
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const [liveBillCount, setLiveBillCount] = useState<number>(0);
  const [currentTab, setCurrentTab] = useState<string>('');

  // Sync active billing tab between URL query param and sidebar state
  useEffect(() => {
    const updateTab = () => {
      if (typeof window === 'undefined') return;
      const p = new URLSearchParams(window.location.search);
      setCurrentTab(p.get('tab') || '');
    };
    updateTab();
    window.addEventListener('popstate', updateTab);
    window.addEventListener('billing-tab-change', updateTab);
    return () => {
      window.removeEventListener('popstate', updateTab);
      window.removeEventListener('billing-tab-change', updateTab);
    };
  }, [pathname]);

  const handleDesktopSidebarClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    link: { href: string; isActive: boolean; isExternal?: boolean }
  ) => {
    if (link.isExternal) return;

    if (!isPinned) {
      setIsHovered(false);
    }

    // Ignore repeated clicks if already on this route or already navigating to it (prevents duplicate API calls)
    if (link.isActive || navigatingHref === link.href) {
      e.preventDefault();
      return;
    }

    setNavigatingHref(link.href);
  };

  // Sync active draft bill item count across owner pages, menu switches & browser tabs
  useEffect(() => {
    const syncCount = () => setLiveBillCount(getOwnerLiveBillCount());
    syncCount();

    const handleCustomChange = (e: Event) => {
      const detail = (e as CustomEvent<{ count?: number }>).detail;
      if (typeof detail?.count === 'number') {
        setLiveBillCount(detail.count);
      } else {
        syncCount();
      }
    };

    window.addEventListener(OWNER_BILL_CHANGE_EVENT, handleCustomChange);
    window.addEventListener('storage', syncCount);
    return () => {
      window.removeEventListener(OWNER_BILL_CHANGE_EVENT, handleCustomChange);
      window.removeEventListener('storage', syncCount);
    };
  }, [pathname]);

  const handleTopbarBillClick = () => {
    if (pathname.startsWith('/owner/billing')) {
      window.dispatchEvent(new CustomEvent(OWNER_BILL_OPEN_EVENT));
    } else {
      router.push('/owner/billing?openBill=1');
    }
  };

  const handleMobileNavClick = (href: string, isExternal?: boolean) => {
    setIsModalOpen(false);
    if (isExternal || href === pathname || navigatingHref === href) return;
    setNavigatingHref(href);
  };

  const [isHovered, setIsHovered] = useState(false);
  const [isPinned, setIsPinned] = useState(false);
  const [hasMounted, setHasMounted] = useState(false);

  // Restore pinned state from localStorage on client mount & set owner hint cookie
  useEffect(() => {
    setHasMounted(true);
    try {
      document.cookie = 'shop_owner_hint=1; path=/; max-age=2592000; SameSite=Lax';
      const savedPin = localStorage.getItem('owner_sidebar_pinned');
      if (savedPin !== null) {
        setIsPinned(savedPin === 'true');
      }
    } catch {
      // ignore
    }
  }, []);

  const togglePin = () => {
    setIsPinned((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('owner_sidebar_pinned', String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  // Close mobile modal and reset navigation indicator whenever route changes
  useEffect(() => {
    setNavigatingHref(null);
    setIsModalOpen(false);
  }, [pathname]);

  // Safety timer to clear loading popup if navigation is cancelled or delayed
  useEffect(() => {
    if (navigatingHref) {
      const timer = setTimeout(() => setNavigatingHref(null), 15000);
      return () => clearTimeout(timer);
    }
  }, [navigatingHref]);

  // Handle ESC key to close mobile modal
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsModalOpen(false);
      }
    };
    if (isModalOpen) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isModalOpen]);

  const navLinks = [
    {
      name: 'Dashboard',
      nameGu: 'ડેશબોર્ડ',
      description: 'Overview & metrics',
      href: '/owner',
      icon: LayoutDashboard,
      isActive: pathname === '/owner',
    },
    {
      name: 'Products',
      nameGu: 'પ્રોડક્ટ્સ',
      description: 'Catalog, prices & categories',
      href: '/owner/products',
      icon: Package,
      isActive: pathname.startsWith('/owner/products'),
    },
    {
      name: 'Billing',
      nameGu: 'બિલિંગ',
      description: 'Create customer bill',
      href: '/owner/billing',
      icon: Receipt,
      isActive: pathname === '/owner/billing',
    },
    {
      name: 'History',
      nameGu: 'હિસ્ટ્રી',
      description: 'Billing history & records',
      href: '/owner/billing/history',
      icon: History,
      isActive: pathname === '/owner/billing/history',
    },
    {
      name: 'Customers',
      nameGu: 'ગ્રાહકો & ખાતાવહી',
      description: 'Accounts & ledger',
      href: '/owner/customers',
      icon: Users,
      isActive: pathname.startsWith('/owner/customers'),
    },
    {
      name: 'Reports',
      nameGu: 'રિપોર્ટ્સ',
      description: 'Customer-wise bills & dues',
      href: '/owner/reports',
      icon: FileSpreadsheet,
      isActive: pathname.startsWith('/owner/reports'),
    },
    {
      name: 'Profit Per Bill',
      nameGu: 'બિલ મુજબ નફો',
      description: 'Sales, costing & net profit per bill',
      href: '/owner/profit',
      icon: TrendingUp,
      isActive: pathname.startsWith('/owner/profit'),
    },
    {
      name: 'Bulk Update & Costing',
      nameGu: 'બલ્ક અને કોસ્ટિંગ ભાવ',
      description: 'Bulk update sell & cost prices',
      href: '/owner/bulk-update-costing',
      icon: IndianRupee,
      isActive: pathname.startsWith('/owner/bulk-update-costing') || pathname.startsWith('/owner/costing'),
    },
    {
      name: 'Google Sheets',
      nameGu: 'ગૂગલ શીટ્સ',
      description: 'Spreadsheet links & rates',
      href: '/owner/sheets',
      icon: FileSpreadsheet,
      isActive: pathname.startsWith('/owner/sheets'),
    },
    {
      name: 'Owners',
      nameGu: 'એડમિન / ઓનર્સ',
      description: 'Manage admin accounts',
      href: '/owner/owners',
      icon: ShieldCheck,
      isActive: pathname.startsWith('/owner/owners'),
    },
    {
      name: 'Profile',
      nameGu: 'પ્રોફાઇલ',
      description: 'Account settings',
      href: '/owner/profile',
      icon: User,
      isActive: pathname.startsWith('/owner/profile'),
    },
    {
      name: 'Shop Settings',
      nameGu: 'દુકાન સેટિંગ્સ',
      description: 'Shop name, logo & details',
      href: '/owner/settings',
      icon: Store,
      isActive: pathname.startsWith('/owner/settings'),
    },
    {
      name: 'Public Site',
      nameGu: 'દુકાન જુઓ',
      description: 'Customer store view',
      href: '/',
      icon: ExternalLink,
      isExternal: true,
      isActive: false,
    },
  ];

  const activeLink = navLinks.find(link => link.isActive) || navLinks[0];
  const targetNavigatingLink = navLinks.find(link => link.href === navigatingHref);
  const targetLabel = targetNavigatingLink
    ? (lang === 'gu' ? targetNavigatingLink.nameGu : targetNavigatingLink.name)
    : (navigatingHref === '/owner/products/new' ? (lang === 'gu' ? 'નવી પ્રોડક્ટ' : 'Add Product') : null);

  const ownerImage = user.image || null;
  const initial = user.username?.[0]?.toUpperCase() || 'O';

  // Effective expanded state: expanded if user is hovering OR has pinned it open
  const isExpanded = isPinned || isHovered;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 font-sans overflow-x-clip lg:overflow-x-visible max-w-full">

      {/* =========================================================================
          1. MOBILE TOP HEADER (< lg)
          ========================================================================= */}
      <header className="sticky top-0 z-40 h-14 bg-white/98 backdrop-blur-md border-b border-slate-200 shadow-2xs lg:hidden">
        <div className="max-w-7xl mx-auto h-full px-2.5 sm:px-6 flex items-center justify-between gap-2 sm:gap-3">

          {/* Brand Logo & Portal Identity (Never truncated on mobile) */}
          <Link href="/owner" className="flex items-center gap-1.5 sm:gap-3 min-w-0 flex-1 group">
            <Image
              src={shopLogoUrl}
              alt={`${fullShopName} Logo`}
              width={36}
              height={36}
              priority
              className="h-7 sm:h-9 w-auto object-contain rounded-md shadow-2xs group-hover:scale-105 transition-transform shrink-0"
            />
            <div className="flex flex-col min-w-0 flex-1">
              <ResponsiveBrandTitle
                fullText={fullShopName}
                shortText={shortShopName}
                className="w-full text-[13px] min-[390px]:text-[13.5px] sm:text-lg font-black tracking-tight text-slate-900 group-hover:text-blue-700 transition-colors leading-[1.4]"
              />
              <div className="flex items-center gap-1.5 leading-[1.4] mt-0.5 flex-wrap">
                <span className="text-[10px] sm:text-xs font-bold text-blue-700">
                  {lang === 'gu' ? 'ઓનર પોર્ટલ' : 'Owner Portal'}
                </span>
                {user.isPrimary && (
                  <span className="text-[9px] sm:text-[9.5px] font-extrabold uppercase tracking-wider bg-amber-100 text-amber-800 px-1.5 py-0.2 rounded border border-amber-200 shrink-0 leading-[1.35]">
                    {lang === 'gu' ? 'પ્રાથમિક' : 'Primary'}
                  </span>
                )}
              </div>
            </div>
          </Link>

          {/* Right Mobile Actions: Notifications, Live Order Bill, Public Store, Language toggle & Direct Logout */}
          <div className="flex items-center gap-1 min-[390px]:gap-1.5 sm:gap-2 shrink-0">
            {!shop.isConfigured && !pathname.startsWith('/owner/settings') && (
              <Link
                href="/owner/settings"
                className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2 py-1 text-[10px] font-extrabold text-amber-900 hover:bg-amber-100 shrink-0"
                title={lang === 'gu' ? 'દુકાન સેટિંગ્સ પૂર્ણ કરો' : 'Complete Shop Settings'}
              >
                <AlertTriangle className="h-3 w-3 text-amber-600 shrink-0" />
                <span className="hidden min-[420px]:inline">{lang === 'gu' ? 'સેટિંગ બાકી' : 'Setup'}</span>
              </Link>
            )}
            <OwnerNotificationsBell />
            <button
              type="button"
              onClick={() => setIsGuideOpen(true)}
              className="p-1.5 sm:p-2 rounded-xl border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 active:scale-95 transition-all flex items-center justify-center cursor-pointer shadow-2xs"
              title={lang === 'gu' ? 'સોફ્ટવેર માર્ગદર્શિકા' : 'How to Use Guide'}
              aria-label="How to Use Guide"
            >
              <BookOpen className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </button>
            {liveBillCount > 0 && (
              <button
                type="button"
                onClick={handleTopbarBillClick}
                className="h-7 sm:h-8 px-1.5 min-[390px]:px-2 sm:px-2.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-1 text-[11px] sm:text-xs font-black active:scale-95 transition-all shrink-0 shadow-sm cursor-pointer animate-in zoom-in-95"
                title={lang === 'gu' ? 'ચાલુ ઓર્ડર બિલ જુઓ' : 'Open Live Order Bill'}
              >
                <Receipt className="h-3.5 w-3.5 shrink-0" />
                <span className="leading-none">
                  <span className="hidden sm:inline">{lang === 'gu' ? 'ઓર્ડર બિલ ' : 'Order Bill '}</span>
                  ({liveBillCount})
                </span>
              </button>
            )}

            <Link
              href="/"
              target="_blank"
              rel="noopener noreferrer"
              className="p-1.5 sm:p-2 rounded-xl border border-slate-200 bg-slate-50 text-slate-600 hover:text-blue-700 hover:bg-blue-50 active:scale-95 transition-all flex items-center justify-center cursor-pointer shadow-2xs"
              title={lang === 'gu' ? 'દુકાન જુઓ' : 'View Public Store'}
              aria-label="View Public Store"
            >
              <ExternalLink className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </Link>
            <LanguageToggle compact />

            {/* Direct Logout Button replacing Menu icon */}
            <LogoutButton compact className="rounded-xl" />
          </div>
        </div>
      </header>

      {/* MOBILE CENTERED NAVIGATION MODAL (Dialog popup type, NOT full screen sidebar) */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 lg:hidden animate-in fade-in duration-150">
          {/* Backdrop Overlay */}
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity cursor-pointer"
            onClick={() => setIsModalOpen(false)}
            aria-hidden="true"
          />

          {/* Centered Modal Card */}
          <div className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-200 z-10 overflow-hidden flex flex-col animate-in zoom-in-95 duration-200 max-h-[90vh]">

            {/* Modal Header */}
            <div className="flex items-center justify-between p-4 sm:p-5 border-b border-slate-100 bg-slate-50/70">
              <div className="flex items-center gap-2.5">
                <Image
                  src={shopLogoUrl}
                  alt={fullShopName}
                  width={36}
                  height={36}
                  className="h-9 w-auto rounded-md shadow-2xs object-contain"
                />
                <div>
                  <p className="font-extrabold text-slate-900 text-sm leading-tight">
                    {fullShopName}
                  </p>
                  <p className="text-[11px] font-bold text-blue-700 leading-none mt-0.5">
                    {lang === 'gu' ? 'ઓનર પોર્ટલ નેવિગેશન' : 'Owner Portal Navigation'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-2 rounded-full bg-slate-200/80 hover:bg-slate-300/80 text-slate-700 transition-colors cursor-pointer active:scale-95"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Modal Scrollable Body */}
            <div className="p-4 sm:p-5 overflow-y-auto space-y-4">

              {/* User Account Info Bar */}
              <div className="flex items-center gap-3 p-3 rounded-2xl bg-blue-50/60 border border-blue-100">
                <div className="h-10 w-10 rounded-xl bg-blue-600 text-white font-extrabold flex items-center justify-center text-sm shadow-xs shrink-0 overflow-hidden">
                  {ownerImage ? (
                    <img src={ownerImage} alt="Profile" className="h-full w-full object-cover" />
                  ) : (
                    <span>{initial}</span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-slate-900 truncate">
                    {user.username || 'Owner Profile'}
                  </p>
                  <p className="text-xs text-slate-500 truncate">
                    {user.email || 'Administrator Account'}
                  </p>
                </div>
                <Link
                  href="/owner/profile"
                  onClick={() => handleMobileNavClick('/owner/profile')}
                  className="text-xs font-bold text-blue-700 hover:text-blue-900 bg-white px-2.5 py-1 rounded-lg border border-blue-200 shadow-2xs shrink-0"
                >
                  {lang === 'gu' ? 'પ્રોફાઇલ' : 'Profile'}
                </Link>
              </div>

              {/* Navigation Links List */}
              <div className="space-y-1.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-1">
                  {lang === 'gu' ? 'મેનૂ' : 'Portal Menu'}
                </p>
                {navLinks.map((link) => {
                  const Icon = link.icon;
                  return (
                    <Link
                      key={link.name}
                      href={link.href}
                      target={link.isExternal ? '_blank' : undefined}
                      rel={link.isExternal ? 'noopener noreferrer' : undefined}
                      onClick={() => handleMobileNavClick(link.href, link.isExternal)}
                      className={`flex items-center justify-between p-3 rounded-2xl text-sm font-semibold transition-all cursor-pointer ${link.isActive
                        ? 'bg-blue-600 text-white shadow-md'
                        : 'bg-slate-50/80 hover:bg-slate-100 border border-slate-200/80 text-slate-800'
                        }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className={`p-2 rounded-xl shrink-0 ${link.isActive ? 'bg-white/20 text-white' : 'bg-white text-blue-700 border border-slate-200'
                          }`}>
                          <Icon className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <p className={`font-bold text-sm ${link.isActive ? 'text-white' : 'text-slate-900'}`}>
                            {lang === 'gu' ? link.nameGu : link.name}
                          </p>
                          <p className={`text-xs ${link.isActive ? 'text-blue-100' : 'text-slate-500'}`}>
                            {link.description}
                          </p>
                        </div>
                      </div>

                      {navigatingHref === link.href ? (
                        <Loader2 className="h-4 w-4 text-blue-600 animate-spin shrink-0" />
                      ) : link.isActive ? (
                        <span className="text-[10px] font-black uppercase tracking-wider bg-white text-blue-700 px-2.5 py-0.5 rounded-full shadow-2xs shrink-0">
                          {lang === 'gu' ? 'સક્રિય' : 'Active'}
                        </span>
                      ) : (
                        <ChevronRight className="h-4 w-4 text-slate-400 shrink-0" />
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>

            {/* Modal Bottom Footer Actions */}
            <div className="p-4 border-t border-slate-100 bg-slate-50/80 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-500">Language:</span>
                <LanguageToggle />
              </div>
              <LogoutButton />
            </div>

          </div>
        </div>
      )}

      {/* =========================================================================
          MOBILE-ONLY CENTER LOADING RECTANGLE POPUP OVER RUNNING PAGE (< lg)
          - Appears when user chooses a page to open from the menu
          - Small square/rectangle popup in the center portion of the mobile view
          - Running page stays visible underneath
          ========================================================================= */}
      {navigatingHref && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 lg:hidden animate-in fade-in duration-150 pointer-events-none">
          {/* Translucent backdrop so the running page remains clearly visible */}
          <div
            className="fixed inset-0 bg-slate-900/30 backdrop-blur-[1px] transition-opacity"
            aria-hidden="true"
          />

          {/* Small Square / Rectangle Popup Card */}
          <div className="relative z-10 flex flex-col items-center justify-center w-36 h-32 bg-white/95 backdrop-blur-md rounded-2xl shadow-2xl border border-slate-200/90 text-center animate-in zoom-in-95 duration-150 px-3">
            <div className="p-2.5 rounded-xl bg-blue-50 text-blue-600 mb-2 border border-blue-100/80 shadow-2xs">
              <Loader2 className="h-6 w-6 animate-spin stroke-[2.5]" />
            </div>
            <p className="text-xs font-black text-slate-900 tracking-tight truncate max-w-full">
              {targetLabel || (lang === 'gu' ? 'લોડ થઈ રહ્યું છે...' : 'Loading...')}
            </p>
            <p className="text-[10px] font-bold text-blue-600 mt-0.5">
              {lang === 'gu' ? 'ઓપન થઈ રહ્યું છે...' : 'Opening...'}
            </p>
          </div>
        </div>
      )}

      {/* =========================================================================
          2. WEB / DESKTOP SLEEK DARK MODERN SIDEBAR (>= lg)
             - Collapsed by default (w-20 / 80px)
             - Expands on Hover (w-64 / 256px) smoothly floating with shadow-2xl
             - Pin button to keep it locked open if desired
             - Icon size fixed to crisp h-5 w-5
          ========================================================================= */}
      <aside
        data-tour="sidebar"
        onMouseLeave={() => setIsHovered(false)}
        className={`hidden lg:flex fixed inset-y-0 left-0 z-50 bg-white text-slate-900 border-r border-slate-200/90 flex-col transition-all duration-300 ease-in-out select-none ${isExpanded
          ? 'w-64 shadow-xl ring-1 ring-slate-200/60'
          : 'w-20 shadow-2xs'
          }`}
      >
        {/* Sidebar Header: Brand & Pin/Lock Toggle */}
        <div className={`h-16 border-b border-slate-200/80 flex items-center px-4 transition-all ${isExpanded ? 'justify-between' : 'justify-center'
          }`}>
          {isExpanded ? (
            <>
              {/* Full Brand Identity */}
              <Link href="/owner" className="flex items-center gap-2.5 min-w-0 group">
                <Image
                  src={shopLogoUrl}
                  alt={`${fullShopName} Logo`}
                  width={44}
                  height={24}
                  priority
                  className="h-6 w-auto object-contain group-hover:scale-105 transition-transform shrink-0"
                />
                <div className="flex flex-col min-w-0">
                  <span className="text-xs font-black tracking-tight text-slate-900 group-hover:text-blue-700 transition-colors leading-tight truncate">
                    {fullShopName}
                  </span>
                  <div className="flex items-center gap-1.5 leading-none mt-0.5">
                    <span className="text-[10px] font-extrabold text-blue-600">
                      {lang === 'gu' ? 'ઓનર પોર્ટલ' : 'Owner Portal'}
                    </span>
                    {user.isPrimary && (
                      <span className="text-[8px] font-black uppercase tracking-wider bg-amber-50 text-amber-800 border border-amber-200 px-1 py-0.2 rounded">
                        Primary
                      </span>
                    )}
                  </div>
                </div>
              </Link>

              {/* Pin / Lock Toggle Button */}
              <button
                type="button"
                onClick={togglePin}
                className={`p-1.5 rounded-lg border transition-all cursor-pointer ${isPinned
                  ? 'bg-blue-50 text-blue-700 border-blue-200'
                  : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100 border-slate-200'
                  }`}
                title={isPinned ? 'Unpin sidebar (auto-collapse)' : 'Pin sidebar open'}
                aria-label={isPinned ? 'Unpin sidebar' : 'Pin sidebar open'}
              >
                {isPinned ? (
                  <Pin className="h-3.5 w-3.5 fill-blue-600 text-blue-600" />
                ) : (
                  <PinOff className="h-3.5 w-3.5" />
                )}
              </button>
            </>
          ) : (
            /* Collapsed Brand Icon + Expand Button */
            <div className="flex items-center justify-between gap-1 w-full">
              <Link href="/owner" className="group flex items-center justify-center min-w-0" title={`${fullShopName} - Owner Portal`}>
                <Image
                  src={shopLogoUrl}
                  alt={`${shortShopName} Logo`}
                  width={32}
                  height={24}
                  priority
                  className="h-6 w-auto max-w-[32px] object-contain group-hover:scale-105 transition-transform"
                />
              </Link>
              <button
                type="button"
                onClick={togglePin}
                className="p-1 rounded-lg border border-slate-200 text-slate-500 hover:text-blue-700 hover:bg-blue-50 transition-all cursor-pointer shrink-0"
                title={lang === 'gu' ? 'સાઇડબાર ખોલો' : 'Expand sidebar'}
                aria-label="Expand sidebar"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Sidebar Nav Links Body */}
        <nav className="flex-1 overflow-y-auto no-scrollbar py-4 px-2.5 space-y-1.5">
          {navLinks.map((link) => {
            const Icon = link.icon;
            const isActive = link.isActive;

            if (!isExpanded) {
              // COLLAPSED: ONLY ICON SHOWS WITH FLOATING TOOLTIP
              return (
                <div key={link.name} className="relative group flex justify-center">
                  <Link
                    href={link.href}
                    target={link.isExternal ? '_blank' : undefined}
                    rel={link.isExternal ? 'noopener noreferrer' : undefined}
                    onClick={(e) => handleDesktopSidebarClick(e, link)}
                    className={`flex items-center justify-center h-11 w-11 rounded-xl transition-all ${isActive
                      ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/25 font-bold'
                      : 'text-slate-500 hover:text-blue-700 hover:bg-blue-50/80'
                      }`}
                    aria-label={link.name}
                  >
                    {navigatingHref === link.href ? (
                      <Loader2 className="h-5 w-5 shrink-0 animate-spin text-blue-600" />
                    ) : (
                      <Icon className="h-5 w-5 shrink-0" />
                    )}
                  </Link>

                  {/* Floating Tooltip positioned on the right */}
                  <div className="absolute left-full ml-3 top-1/2 -translate-y-1/2 px-3 py-1.5 bg-slate-900 text-white text-xs font-bold rounded-lg shadow-xl border border-slate-700 whitespace-nowrap opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity z-50">
                    {lang === 'gu' ? link.nameGu : link.name}
                    {link.isExternal && <ExternalLink className="inline h-3 w-3 ml-1 text-slate-400" />}
                  </div>
                </div>
              );
            }

            // EXPANDED: ICON + NAME + DESCRIPTION + PILL
            return (
              <Link
                key={link.name}
                href={link.href}
                target={link.isExternal ? '_blank' : undefined}
                rel={link.isExternal ? 'noopener noreferrer' : undefined}
                onClick={(e) => handleDesktopSidebarClick(e, link)}
                className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl transition-all duration-150 group cursor-pointer ${isActive
                  ? 'bg-blue-600 text-white font-bold shadow-sm shadow-blue-600/20'
                  : 'text-slate-700 hover:text-slate-950 hover:bg-slate-100/90 font-medium'
                  }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`p-1.5 rounded-lg shrink-0 ${isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500 group-hover:bg-blue-50 group-hover:text-blue-600'
                    }`}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="text-sm font-semibold truncate leading-[1.5]">
                      {lang === 'gu' ? link.nameGu : link.name}
                    </span>
                    <span className={`text-[11px] truncate leading-[1.45] mt-0.5 ${isActive ? 'text-blue-100' : 'text-slate-500'
                      }`}>
                      {link.description}
                    </span>
                  </div>
                </div>

                {isActive && (
                  <span className="h-2 w-2 rounded-full bg-white shrink-0 shadow-xs" />
                )}
                {link.isExternal && !isActive && (
                  <ExternalLink className="h-3.5 w-3.5 text-slate-400 group-hover:text-slate-600 shrink-0" />
                )}
              </Link>
            );
          })}
        </nav>

        {/* Sidebar Footer: User Profile & Compact Logout */}
        <div className={`p-3 border-t border-slate-200/80 bg-slate-50/50 flex items-center transition-all ${isExpanded ? 'justify-between gap-3' : 'justify-center'
          }`}>
          {isExpanded ? (
            <>
              <Link
                href="/owner/profile"
                className="flex items-center gap-3 min-w-0 group hover:opacity-90 flex-1"
                title="Account Settings"
              >
                <div className="h-9 w-9 rounded-xl bg-blue-600 text-white font-extrabold flex items-center justify-center text-sm shadow-xs shrink-0 overflow-hidden">
                  {ownerImage ? (
                    <img src={ownerImage} alt="Profile" className="h-full w-full object-cover" />
                  ) : (
                    <span>{initial}</span>
                  )}
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="text-xs font-bold text-slate-900 truncate group-hover:text-blue-700 transition-colors">
                    {user.username || 'Owner'}
                  </span>
                  <span className="text-[10px] text-slate-500 truncate">
                    {user.email || 'Administrator'}
                  </span>
                </div>
              </Link>

              <LogoutButton compact={true} className="!w-9 !h-9 !p-0 flex items-center justify-center" />
            </>
          ) : (
            <>
              <LogoutButton compact={true} className="!w-10 !h-10 !p-0 flex items-center justify-center" />
            </>
          )}
        </div>
      </aside>

      {/* =========================================================================
          3. MAIN CONTENT WRAPPER
             - Padding on desktop: lg:pl-20 by default (when pinned: lg:pl-64)
             - Mobile: pl-0
          ========================================================================= */}
      <div
        className={`flex-1 flex flex-col transition-all duration-300 ease-in-out ${isPinned ? 'lg:pl-64' : 'lg:pl-20'
          }`}
      >
        {/* Desktop Top Header (Sticky top-0, h-16, clean breadcrumbs + Public Store + Language + Profile + LOGOUT BUTTON) */}
        <header className="hidden lg:flex sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-md border-b border-slate-200 px-6 sm:px-8 items-center justify-between shadow-2xs">

          {/* Clickable Breadcrumbs: Owner / Section */}
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm font-sans leading-[1.5]">
            <Link
              href="/owner"
              className="font-bold text-slate-500 hover:text-blue-700 hover:underline transition-colors cursor-pointer py-0.5"
              title={lang === 'gu' ? 'ડેશબોર્ડ પર જાઓ' : 'Go to Dashboard'}
            >
              {lang === 'gu' ? 'ઓનર' : 'Owner'}
            </Link>
            <span className="text-slate-300 select-none">/</span>
            <Link
              href={activeLink.href}
              className="font-black text-slate-900 hover:text-blue-700 transition-colors cursor-pointer py-0.5"
              title={lang === 'gu' ? activeLink.nameGu : activeLink.name}
            >
              {lang === 'gu' ? activeLink.nameGu : activeLink.name}
            </Link>
          </nav>

          {/* Quick Header Actions: Notifications, Live Order Bill, Public Site Link, Language Toggle, Profile, and LOGOUT BUTTON */}
          <div className="flex items-center gap-3">
            {!shop.isConfigured && (
              <Link
                href="/owner/settings"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-extrabold transition-colors shadow-2xs"
                title={lang === 'gu' ? 'દુકાનનું સેટિંગ પૂર્ણ કરો' : 'Shop settings are not completed yet'}
              >
                <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                <span>{lang === 'gu' ? 'દુકાન સેટિંગ બાકી' : 'Shop Setup Incomplete'}</span>
              </Link>
            )}
            <OwnerNotificationsBell />
            <button
              type="button"
              onClick={() => setIsGuideOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-extrabold transition-all shadow-2xs active:scale-95 cursor-pointer"
              title={lang === 'gu' ? 'દરેક સ્ક્રીન કેવી રીતે વાપરવી તે જુઓ' : 'Open Screen-by-Screen Software Guide'}
            >
              <BookOpen className="h-3.5 w-3.5 shrink-0" />
              <span>{lang === 'gu' ? 'માર્ગદર્શિકા' : 'Guide'}</span>
            </button>
            {liveBillCount > 0 && (
              <button
                type="button"
                onClick={handleTopbarBillClick}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold leading-[1.45] transition-all shadow-sm active:scale-95 cursor-pointer animate-in zoom-in-95"
                title={lang === 'gu' ? 'ચાલુ ઓર્ડર બિલ જુઓ' : 'Open Live Order Bill'}
              >
                <Receipt className="h-3.5 w-3.5 shrink-0" />
                <span>{lang === 'gu' ? `ઓર્ડર બિલ (${liveBillCount})` : `Order Bill (${liveBillCount})`}</span>
              </button>
            )}

            <Link
              data-tour="public-store"
              href="/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold leading-[1.45] transition-all shadow-2xs hover:text-blue-700"
              title="View customer-facing wholesale shop in new tab"
            >
              <ExternalLink className="h-3.5 w-3.5 text-blue-600" />
              <span>{lang === 'gu' ? 'દુકાન જુઓ' : 'Public Store'}</span>
            </Link>

            <LanguageToggle />

            <Link
              href="/owner/profile"
              className="flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-800 transition-all shadow-2xs hover:text-blue-700"
              title="View Owner Profile"
            >
              <div className="h-6 w-6 rounded-lg bg-blue-600 text-white font-black flex items-center justify-center text-xs shrink-0 overflow-hidden shadow-2xs">
                {ownerImage ? (
                  <img src={ownerImage} alt="Profile" className="h-full w-full object-cover" />
                ) : (
                  <span>{initial}</span>
                )}
              </div>
              <span className="max-w-[110px] truncate">
                {user.username || 'Owner'}
              </span>
            </Link>

            {/* LOGOUT BUTTON IN HORIZONTAL BAR TOO */}
            <LogoutButton />
          </div>
        </header>

        {/* Page Content Body (Extra bottom padding on mobile for fixed bottom bar) */}
        <main className="flex-1 max-w-full overflow-x-clip lg:overflow-x-visible pb-20 lg:pb-0 relative">
          <div className="px-3 sm:px-5 lg:px-6 pt-2 pb-4 max-w-[1640px] mx-auto w-full">
            {children}
          </div>
          {navigatingHref && (
            <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/25 backdrop-blur-[1px] animate-in fade-in duration-100">
              <div className="w-56 bg-white/95 rounded-2xl shadow-2xl border border-slate-200/80 p-4 flex flex-col items-center justify-center gap-2.5 animate-in zoom-in-95 duration-100">
                <div className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center">
                  <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
                </div>
                <div className="text-center px-1">
                  <p className="text-sm font-black text-slate-800 truncate max-w-[190px]">
                    {targetLabel || (lang === 'gu' ? 'લોડ થઈ રહ્યું છે...' : 'Loading...')}
                  </p>
                  <p className="text-[11px] font-semibold text-slate-500 mt-0.5">
                    {lang === 'gu' ? 'કૃપા કરીને થોડીવાર રાહ જુઓ' : 'Please wait a moment'}
                  </p>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* =========================================================================
          4. MOBILE FIXED BOTTOM NAVIGATION BAR (< lg)
          - Sleek, app-like, ultra responsive
          - 5 Items: Dashboard, Customers, Add (+), Sheets, Menu
          ========================================================================= */}
      <nav
        className="fixed bottom-0 left-0 right-0 z-40 lg:hidden bg-white/95 backdrop-blur-md border-t border-slate-200/90 shadow-[0_-4px_20px_rgba(0,0,0,0.06)] font-sans pb-[max(0.35rem,env(safe-area-inset-bottom))]"
        role="navigation"
        aria-label="Owner Mobile Navigation"
      >
        <div className="grid grid-cols-7 items-center px-0.5 py-1 gap-0.5">
          {/* 1. Dashboard */}
          <Link
            href="/owner"
            onClick={() => handleMobileNavClick('/owner')}
            className={`flex flex-col items-center justify-center py-1 px-0.5 rounded-xl transition-all cursor-pointer ${pathname === '/owner'
              ? 'text-blue-600 font-bold bg-blue-50/80 shadow-2xs'
              : 'text-slate-500 hover:text-slate-800'
              }`}
          >
            {navigatingHref === '/owner' ? (
              <Loader2 className="h-5 w-5 mb-0.5 stroke-[2.2] animate-spin text-blue-600" />
            ) : (
              <LayoutDashboard className="h-5 w-5 mb-0.5 stroke-[2.2]" />
            )}
            <span className="text-[8.5px] leading-[1.4] py-0.5 font-semibold tracking-tight truncate max-w-full">
              {lang === 'gu' ? 'ડેશબોર્ડ' : 'Dashboard'}
            </span>
          </Link>

          {/* 2. Products */}
          <Link
            href="/owner/products"
            onClick={() => handleMobileNavClick('/owner/products')}
            className={`flex flex-col items-center justify-center py-1 px-0.5 rounded-xl transition-all cursor-pointer ${pathname === '/owner/products'
              ? 'text-blue-600 font-bold bg-blue-50/80 shadow-2xs'
              : 'text-slate-500 hover:text-slate-800'
              }`}
          >
            {navigatingHref === '/owner/products' ? (
              <Loader2 className="h-5 w-5 mb-0.5 stroke-[2.2] animate-spin text-blue-600" />
            ) : (
              <Package className="h-5 w-5 mb-0.5 stroke-[2.2]" />
            )}
            <span className="text-[9px] leading-[1.4] py-0.5 font-semibold tracking-tight truncate max-w-full">
              {lang === 'gu' ? 'પ્રોડક્ટ્સ' : 'Products'}
            </span>
          </Link>

          {/* 2. Add Product (Circular gradient icon aligned inside navbar) */}
          <Link
            href="/owner/products/new"
            onClick={() => handleMobileNavClick('/owner/products/new')}
            className={`flex flex-col items-center justify-center py-1 px-0.5 rounded-xl transition-all cursor-pointer group ${pathname.startsWith('/owner/products/new')
              ? 'text-blue-600 font-bold bg-blue-50/80 shadow-2xs'
              : 'text-blue-700 hover:bg-blue-50/60'
              }`}
            title={lang === 'gu' ? 'નવી પ્રોડક્ટ ઉમેરો' : 'Add New Product'}
          >
            <div className="h-6 w-6 mb-0.5 rounded-full bg-gradient-to-tr from-blue-700 via-indigo-600 to-blue-700 text-white flex items-center justify-center shadow-sm group-active:scale-95 transition-transform">
              {navigatingHref === '/owner/products/new' ? (
                <Loader2 className="h-3.5 w-3.5 stroke-[2.8] animate-spin text-white" />
              ) : (
                <Plus className="h-3.5 w-3.5 stroke-[2.8]" />
              )}
            </div>
            <span className="text-[9.5px] leading-[1.4] py-0.5 font-extrabold text-blue-700 tracking-tight truncate max-w-full">
              {lang === 'gu' ? 'પ્રોડક્ટ +' : 'Add Item'}
            </span>
          </Link>

          {/* 3. Billing / Bill */}
          <Link
            href="/owner/billing"
            onClick={() => handleMobileNavClick('/owner/billing')}
            className={`relative flex flex-col items-center justify-center py-1 px-0.5 rounded-xl transition-all cursor-pointer ${pathname === '/owner/billing'
              ? 'text-blue-600 font-bold bg-blue-50/80 shadow-2xs'
              : 'text-slate-500 hover:text-slate-800'
              }`}
          >
            {liveBillCount > 0 && (
              <span className="absolute top-0.5 right-1.5 min-w-[15px] h-3.5 px-1 rounded-full bg-emerald-600 text-white text-[8.5px] font-black flex items-center justify-center shadow-2xs">
                {liveBillCount}
              </span>
            )}
            {navigatingHref === '/owner/billing' ? (
              <Loader2 className="h-5 w-5 mb-0.5 stroke-[2.2] animate-spin text-blue-600" />
            ) : (
              <Receipt className="h-5 w-5 mb-0.5 stroke-[2.2]" />
            )}
            <span className="text-[9.5px] leading-[1.4] py-0.5 font-semibold tracking-tight truncate max-w-full">
              {lang === 'gu' ? 'બિલ' : 'Bill'}
            </span>
          </Link>

          {/* 4. Bill History */}
          <Link
            href="/owner/billing/history"
            onClick={() => handleMobileNavClick('/owner/billing/history')}
            className={`flex flex-col items-center justify-center py-1 px-0.5 rounded-xl transition-all cursor-pointer ${pathname.startsWith('/owner/billing/history')
              ? 'text-blue-600 font-bold bg-blue-50/80 shadow-2xs'
              : 'text-slate-500 hover:text-slate-800'
              }`}
          >
            {navigatingHref === '/owner/billing/history' ? (
              <Loader2 className="h-5 w-5 mb-0.5 stroke-[2.2] animate-spin text-blue-600" />
            ) : (
              <History className="h-5 w-5 mb-0.5 stroke-[2.2]" />
            )}
            <span className="text-[9.5px] leading-[1.4] py-0.5 font-semibold tracking-tight truncate max-w-full">
              {lang === 'gu' ? 'હિસ્ટ્રી' : 'History'}
            </span>
          </Link>

          {/* 5. Customers / Ledger */}
          <Link
            href="/owner/customers"
            onClick={() => handleMobileNavClick('/owner/customers')}
            className={`flex flex-col items-center justify-center py-1 px-0.5 rounded-xl transition-all cursor-pointer ${pathname.startsWith('/owner/customers')
              ? 'text-blue-600 font-bold bg-blue-50/80 shadow-2xs'
              : 'text-slate-500 hover:text-slate-800'
              }`}
          >
            {navigatingHref === '/owner/customers' ? (
              <Loader2 className="h-5 w-5 mb-0.5 stroke-[2.2] animate-spin text-blue-600" />
            ) : (
              <Users className="h-5 w-5 mb-0.5 stroke-[2.2]" />
            )}
            <span className="text-[9.5px] leading-[1.4] py-0.5 font-semibold tracking-tight truncate max-w-full">
              {lang === 'gu' ? 'ગ્રાહકો' : 'Customers'}
            </span>
          </Link>

          {/* 6. More / Menu */}
          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className={`flex flex-col items-center justify-center py-1 px-0.5 rounded-xl transition-all cursor-pointer ${isModalOpen || pathname.startsWith('/owner/profile') || pathname.startsWith('/owner/owners')
              ? 'text-blue-600 font-bold bg-blue-50/80 shadow-2xs'
              : 'text-slate-500 hover:text-slate-800'
              }`}
          >
            <Menu className="h-5 w-5 mb-0.5 stroke-[2.2]" />
            <span className="text-[9.5px] leading-[1.4] py-0.5 font-semibold tracking-tight truncate max-w-full">
              {lang === 'gu' ? 'મેનૂ' : 'Menu'}
            </span>
          </button>
        </div>
      </nav>

      <OwnerGuideModal
        pathname={pathname}
        isOpenExternal={isGuideOpen}
        onOpenExternal={() => setIsGuideOpen(true)}
        onCloseExternal={() => setIsGuideOpen(false)}
        onNavigateToScreen={(href) => {
          if (href !== pathname) {
            setNavigatingHref(href);
            router.push(href);
          }
        }}
      />
    </div>
  );
}
