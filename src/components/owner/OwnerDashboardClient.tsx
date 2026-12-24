'use client';

import Link from 'next/link';
import {
  Package,
  Users,
  ReceiptText,
  IndianRupee,
  ChevronRight,
  Receipt,
  PackageCheck,
  PackageX,
  TrendingUp,
  Banknote,
  ArrowUpRight,
  FileSpreadsheet,
  Wallet,
  History,
  BarChart3,
  UserPlus,
  PackagePlus,
  FolderPlus,
} from 'lucide-react';
import { useLanguage } from '@/components/LanguageProvider';
import type { OwnerDashboardMetrics } from '@/lib/dashboardMetrics';
import DashboardCashQuickActions from '@/components/owner/DashboardCashQuickActions';

interface OwnerDashboardClientProps {
  metrics: OwnerDashboardMetrics;
}

export default function OwnerDashboardClient({ metrics }: OwnerDashboardClientProps) {
  const { lang } = useLanguage();
  const isGu = lang === 'gu';

  const todayNetMoney = metrics.todayCashReceived - metrics.todaySales - metrics.todayCashGiven;
  const yesterdayNetMoney =
    metrics.yesterdayCashReceived - metrics.yesterdaySales - metrics.yesterdayCashGiven;
  const monthNetMoney = metrics.monthCashReceived - metrics.monthSales - metrics.monthCashGiven;
  const prevMonthNetMoney =
    metrics.prevMonthCashReceived - metrics.prevMonthSales - metrics.prevMonthCashGiven;
  const yearNetMoney = metrics.yearCashReceived - metrics.yearSales - metrics.yearCashGiven;
  const prevYearNetMoney =
    metrics.prevYearCashReceived - metrics.prevYearSales - metrics.prevYearCashGiven;

  const formatSignedINR = (val: number) =>
    val < 0 ? `−₹${Math.abs(val).toLocaleString('en-IN')}` : `₹${val.toLocaleString('en-IN')}`;

  const getCompareMeta = (current: number, previous: number, invertGood = false) => {
    if (previous === 0) {
      return { pctText: null, toneClass: 'text-slate-500' };
    }
    const pct = Math.round(((current - previous) / Math.abs(previous)) * 100);
    const arrow = pct > 0 ? '▲' : pct < 0 ? '▼' : '•';
    const isGood = invertGood ? pct <= 0 : pct >= 0;
    return {
      pctText: `${arrow}${pct > 0 ? '+' : ''}${pct}%`,
      toneClass: pct === 0 ? 'text-slate-500' : isGood ? 'text-emerald-700' : 'text-rose-700',
    };
  };

  const overviewCards = [
    {
      title: isGu ? 'કુલ પ્રોડક્ટ્સ' : 'Total Products',
      shortTitle: isGu ? 'પ્રોડક્ટ્સ' : 'Products',
      value: metrics.totalProducts,
      icon: Package,
      href: '/owner/products',
      subtitle: isGu ? 'કેટલોગમાં' : 'In catalog',
      iconColor: 'text-blue-600 bg-blue-50 border-blue-100',
    },
    {
      title: isGu ? 'ચાલુ પ્રોડક્ટ્સ' : 'Active Products',
      shortTitle: isGu ? 'ચાલુ' : 'Active',
      value: metrics.activeProducts,
      icon: PackageCheck,
      href: '/owner/products',
      subtitle: isGu ? 'લાઇવ આઇટમ્સ' : 'Live items',
      iconColor: 'text-emerald-600 bg-emerald-50 border-emerald-100',
    },
    {
      title: isGu ? 'બંધ પ્રોડક્ટ્સ' : 'Deactive Products',
      shortTitle: isGu ? 'બંધ' : 'Deactive',
      value: metrics.inactiveProducts,
      icon: PackageX,
      href: '/owner/products',
      subtitle: isGu ? 'છુપાવેલ આઇટમ્સ' : 'Hidden items',
      iconColor: 'text-amber-600 bg-amber-50 border-amber-100',
    },
    {
      title: isGu ? 'કુલ ગ્રાહકો' : 'Total Customers',
      shortTitle: isGu ? 'ગ્રાહકો' : 'Customers',
      value: metrics.totalCustomers,
      icon: Users,
      href: '/owner/customers',
      subtitle: isGu ? `${metrics.customersWithDueCount} બાકી` : `${metrics.customersWithDueCount} with due`,
      iconColor: 'text-indigo-600 bg-indigo-50 border-indigo-100',
    },
    {
      title: isGu ? 'કુલ બિલ' : 'Total Bills',
      shortTitle: isGu ? 'બિલ' : 'Bills',
      value: metrics.totalBillsCount,
      icon: ReceiptText,
      href: '/owner/billing/history',
      subtitle: isGu ? `${metrics.pendingBillsCount} બાકી` : `${metrics.pendingBillsCount} pending`,
      iconColor: 'text-purple-600 bg-purple-50 border-purple-100',
    },
    {
      title: isGu ? 'એડવાન્સ / જમા' : 'Advance / Jama',
      shortTitle: isGu ? 'જમા' : 'Advance',
      value: `₹${metrics.totalAdvanceCredit.toLocaleString('en-IN')}`,
      icon: Wallet,
      href: '/owner/customers',
      subtitle: isGu ? 'ગ્રાહક જમા' : 'Customer credit',
      iconColor: 'text-sky-600 bg-sky-50 border-sky-100',
    },
  ];

  return (
    <div className="min-h-[calc(100dvh-152px)] lg:min-h-0 flex flex-col justify-between lg:justify-start gap-2 lg:gap-3 font-sans">
      {/* Compact Header */}
      <div className="flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-baseline gap-2 min-w-0">
          <h1 className="text-base sm:text-xl font-black tracking-tight text-slate-900">
            {isGu ? 'ડેશબોર્ડ' : 'Dashboard'}
          </h1>
          <p className="hidden sm:inline text-xs text-slate-500 truncate">
            {isGu
              ? 'આજની રોકડ આવક-જાવક, બાકી રકમ અને ધંધાનો સારાંશ'
              : "Today's cash flow, pending dues & business overview"}
          </p>
        </div>
        <Link
          href="/owner/reports"
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-bold text-slate-700 shadow-2xs shrink-0 lg:hidden"
        >
          <FileSpreadsheet className="w-3.5 h-3.5 text-blue-600" />
          <span>{isGu ? 'રિપોર્ટ્સ' : 'Reports'}</span>
        </Link>
      </div>

      {/* Main Desktop 2-Column Split: Metrics (Left) + Compact Quick Actions Side Panel (Right) */}
      <div className="flex flex-col lg:flex-row lg:items-stretch gap-2 lg:gap-3 flex-1 lg:flex-initial min-h-0">
        {/* LEFT COLUMN: All Metric Matrices */}
        <div className="flex-1 min-w-0 flex flex-col justify-between lg:justify-start gap-2 lg:gap-3 min-h-0">
          {/* 1. TODAY (IST) — Only Section with Highlighted Cards & Colored Borders */}
          <section className="flex flex-col gap-1 min-h-0">
            <h2 className="text-[9.5px] sm:text-[10px] font-extrabold uppercase tracking-wider text-slate-500 shrink-0">
              {isGu ? 'આજનો હિસાબ (IST)' : 'Today (IST)'}
            </h2>

            <div className="grid grid-cols-6 lg:grid-cols-5 gap-1.5 sm:gap-2.5 min-h-0">
              {/* 1. Outstanding Due */}
              {(() => {
                const cmp = getCompareMeta(metrics.totalOutstanding, metrics.yesterdayOutstanding, true);
                return (
                  <Link
                    href="/owner/customers"
                    className="col-span-3 lg:col-span-1 rounded-xl border-2 border-rose-300 bg-rose-50/80 hover:border-rose-400 p-2 sm:p-2.5 lg:p-3 shadow-2xs transition-all flex flex-col justify-center gap-1 min-h-0"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[9.5px] sm:text-[11px] font-extrabold uppercase tracking-tight text-rose-900 truncate">
                        {isGu ? 'કુલ બાકી લેણું' : 'Outstanding Due'}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        {cmp.pctText && (
                          <span className={`text-[8.5px] sm:text-[9.5px] font-extrabold px-1 py-0.5 rounded bg-white/80 border border-rose-200/70 ${cmp.toneClass}`}>
                            {cmp.pctText}
                          </span>
                        )}
                        <span className="inline-flex p-0.5 sm:p-1 rounded-lg bg-white border border-rose-200 text-rose-600 shrink-0">
                          <IndianRupee className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                        </span>
                      </div>
                    </div>
                    <div className="mt-0.5">
                      <p className="text-sm sm:text-lg lg:text-xl font-black tracking-tight font-mono text-rose-700 leading-tight truncate">
                        ₹{metrics.totalOutstanding.toLocaleString('en-IN')}
                      </p>
                      <div className="flex items-center justify-between gap-1 text-[8px] sm:text-[9.5px] font-semibold text-rose-700/80 leading-tight">
                        <span className="truncate">
                          {isGu ? `${metrics.pendingBillsCount} બાકી` : `${metrics.pendingBillsCount} pending`}
                        </span>
                        <span className="shrink-0 whitespace-nowrap text-slate-600">
                          {isGu ? 'ગઈકાલે:' : 'Yday:'} ₹{metrics.yesterdayOutstanding.toLocaleString('en-IN')}
                        </span>
                      </div>
                    </div>
                  </Link>
                );
              })()}

              {/* 2. Today's Sales */}
              {(() => {
                const cmp = getCompareMeta(metrics.todaySales, metrics.yesterdaySales);
                return (
                  <Link
                    href="/owner/billing/history"
                    className="col-span-3 lg:col-span-1 rounded-xl border-2 border-teal-200 bg-teal-50/65 hover:border-teal-300 p-2 sm:p-2.5 lg:p-3 shadow-2xs transition-all flex flex-col justify-center gap-1 min-h-0"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[9.5px] sm:text-[11px] font-extrabold uppercase tracking-tight text-teal-900 truncate">
                        {isGu ? 'આજનું વેચાણ' : "Today's Sales"}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        {cmp.pctText && (
                          <span className={`text-[8.5px] sm:text-[9.5px] font-extrabold px-1 py-0.5 rounded bg-white/80 border border-teal-200/70 ${cmp.toneClass}`}>
                            {cmp.pctText}
                          </span>
                        )}
                        <span className="inline-flex p-0.5 sm:p-1 rounded-lg bg-white border border-teal-200 text-teal-700 shrink-0">
                          <TrendingUp className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                        </span>
                      </div>
                    </div>
                    <div className="mt-0.5">
                      <p className="text-sm sm:text-lg lg:text-xl font-black tracking-tight font-mono text-teal-800 leading-tight truncate">
                        ₹{metrics.todaySales.toLocaleString('en-IN')}
                      </p>
                      <div className="flex items-center justify-between gap-1 text-[8px] sm:text-[9.5px] font-semibold text-teal-700 leading-tight">
                        <span className="truncate">
                          {isGu ? `${metrics.todayBillsCount} બિલ` : `${metrics.todayBillsCount}b`}
                        </span>
                        <span className="shrink-0 whitespace-nowrap text-slate-600">
                          {isGu ? 'ગઈકાલે:' : 'Yday:'} ₹{metrics.yesterdaySales.toLocaleString('en-IN')}
                        </span>
                      </div>
                    </div>
                  </Link>
                );
              })()}

              {/* 3. Today Money Received */}
              {(() => {
                const cmp = getCompareMeta(metrics.todayCashReceived, metrics.yesterdayCashReceived);
                return (
                  <Link
                    href="/owner/reports"
                    className="col-span-2 lg:col-span-1 rounded-xl border-2 border-emerald-300 bg-emerald-50/75 hover:border-emerald-400 p-1.5 sm:p-2.5 lg:p-3 shadow-2xs transition-all flex flex-col justify-center gap-1 min-h-0"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[9px] sm:text-[11px] font-extrabold uppercase tracking-tight text-emerald-900 truncate">
                        <span className="sm:hidden">{isGu ? 'મળેલ રકમ' : 'Received'}</span>
                        <span className="hidden sm:inline">{isGu ? 'આજે મળેલ રકમ' : 'Money Received'}</span>
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        {cmp.pctText && (
                          <span className={`text-[8.5px] sm:text-[9.5px] font-extrabold px-1 py-0.5 rounded bg-white/80 border border-emerald-200/70 ${cmp.toneClass}`}>
                            {cmp.pctText}
                          </span>
                        )}
                        <span className="hidden sm:inline-flex p-1 rounded-lg bg-white border border-emerald-200 text-emerald-700 shrink-0">
                          <Banknote className="h-3.5 w-3.5" />
                        </span>
                      </div>
                    </div>
                    <div className="mt-0.5">
                      <p className="text-sm sm:text-lg lg:text-xl font-black tracking-tight font-mono text-emerald-800 leading-tight truncate">
                        ₹{metrics.todayCashReceived.toLocaleString('en-IN')}
                      </p>
                      <div className="flex items-center justify-between gap-1 text-[8px] sm:text-[9.5px] font-semibold text-emerald-700 leading-tight">
                        <span className="truncate">
                          {isGu ? `${metrics.todayPaymentsCount} ચૂક.` : `${metrics.todayPaymentsCount} pay`}
                        </span>
                        <span className="shrink-0 whitespace-nowrap text-slate-600">
                          {isGu ? 'ગઈકાલે:' : 'Yday:'} ₹{metrics.yesterdayCashReceived.toLocaleString('en-IN')}
                        </span>
                      </div>
                    </div>
                  </Link>
                );
              })()}

              {/* 4. Today's Expenses */}
              {(() => {
                const cmp = getCompareMeta(metrics.todayCashGiven, metrics.yesterdayCashGiven, true);
                return (
                  <Link
                    href="/owner/reports"
                    className="col-span-2 lg:col-span-1 rounded-xl border-2 border-amber-300 bg-amber-50/70 hover:border-amber-400 p-1.5 sm:p-2.5 lg:p-3 shadow-2xs transition-all flex flex-col justify-center gap-1 min-h-0"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[9px] sm:text-[11px] font-extrabold uppercase tracking-tight text-amber-900 truncate">
                        <span className="sm:hidden">{isGu ? 'ખર્ચ' : 'Expenses'}</span>
                        <span className="hidden sm:inline">{isGu ? 'આજનો ખર્ચ' : "Today's Expenses"}</span>
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        {cmp.pctText && (
                          <span className={`text-[8.5px] sm:text-[9.5px] font-extrabold px-1 py-0.5 rounded bg-white/80 border border-amber-200/70 ${cmp.toneClass}`}>
                            {cmp.pctText}
                          </span>
                        )}
                        <span className="hidden sm:inline-flex p-1 rounded-lg bg-white border border-rose-200 text-rose-600 shrink-0">
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </span>
                      </div>
                    </div>
                    <div className="mt-0.5">
                      <p className="text-sm sm:text-lg lg:text-xl font-black tracking-tight font-mono text-rose-700 leading-tight truncate">
                        ₹{metrics.todayCashGiven.toLocaleString('en-IN')}
                      </p>
                      <div className="flex items-center justify-between gap-1 text-[8px] sm:text-[9.5px] font-semibold text-amber-800 leading-tight">
                        <span className="truncate">
                          {isGu ? `${metrics.todayExpensesCount} ખર્ચ` : `${metrics.todayExpensesCount} exp`}
                        </span>
                        <span className="shrink-0 whitespace-nowrap text-slate-600">
                          {isGu ? 'ગઈકાલે:' : 'Yday:'} ₹{metrics.yesterdayCashGiven.toLocaleString('en-IN')}
                        </span>
                      </div>
                    </div>
                  </Link>
                );
              })()}

              {/* 5. Today Net Money */}
              {(() => {
                const cmp = getCompareMeta(todayNetMoney, yesterdayNetMoney);
                return (
                  <Link
                    href="/owner/reports"
                    className={`col-span-2 lg:col-span-1 rounded-xl border-2 p-1.5 sm:p-2.5 lg:p-3 shadow-2xs transition-all flex flex-col justify-center gap-1 min-h-0 ${todayNetMoney < 0
                      ? 'border-rose-300 bg-rose-50/65 hover:border-rose-400'
                      : 'border-emerald-300 bg-emerald-50/65 hover:border-emerald-400'
                      }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className={`text-[9px] sm:text-[11px] font-extrabold uppercase tracking-tight truncate ${todayNetMoney < 0 ? 'text-rose-900' : 'text-emerald-900'}`}>
                        {isGu ? 'આજની નેટ રકમ' : 'Today Net'}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        {cmp.pctText && (
                          <span className={`text-[8.5px] sm:text-[9.5px] font-extrabold px-1 py-0.5 rounded bg-white/80 border border-slate-200/70 ${cmp.toneClass}`}>
                            {cmp.pctText}
                          </span>
                        )}
                        <span
                          className={`hidden sm:inline-flex p-1 rounded-lg bg-white border shrink-0 ${todayNetMoney < 0
                            ? 'border-rose-200 text-rose-600'
                            : 'border-emerald-200 text-emerald-700'
                            }`}
                        >
                          <Wallet className="h-3.5 w-3.5" />
                        </span>
                      </div>
                    </div>
                    <div className="mt-0.5">
                      <p
                        className={`text-sm sm:text-lg lg:text-xl font-black tracking-tight font-mono leading-tight truncate ${todayNetMoney < 0 ? 'text-rose-700' : 'text-emerald-700'
                          }`}
                      >
                        {formatSignedINR(todayNetMoney)}
                      </p>
                      <div className="flex items-center justify-between gap-1 text-[8px] sm:text-[9.5px] font-semibold text-slate-600 leading-tight">
                        <span className="truncate">{isGu ? 'નેટ' : 'Net'}</span>
                        <span className="shrink-0 whitespace-nowrap">
                          {isGu ? 'ગઈકાલે:' : 'Yday:'} {formatSignedINR(yesterdayNetMoney)}
                        </span>
                      </div>
                    </div>
                  </Link>
                );
              })()}
            </div>
          </section>

          {/* 2. MONTHLY DETAILS (IST) */}
          <section className="flex flex-col gap-0.5 sm:gap-1 min-h-0">
            <h2 className="text-[9px] sm:text-[10px] font-extrabold uppercase tracking-wider text-slate-500 shrink-0">
              {isGu ? 'મહિનાની વિગત' : 'Monthly Details'}
            </h2>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 sm:gap-2.5 min-h-0">
              {/* Col 1: Month Net Money */}
              {(() => {
                const cmp = getCompareMeta(monthNetMoney, prevMonthNetMoney);
                return (
                  <Link
                    href="/owner/reports"
                    className="rounded-xl border border-slate-200/90 bg-white hover:border-slate-300 p-2 sm:p-2.5 lg:p-3 shadow-2xs transition-all flex flex-col justify-center gap-0.5 min-h-0"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[8.5px] sm:text-[11px] font-extrabold uppercase tracking-tight text-slate-600 truncate">
                        <span className="sm:hidden">{isGu ? 'નેટ' : 'Net'}</span>
                        <span className="hidden sm:inline">{isGu ? 'મહિનાની નેટ રકમ' : 'Month Net Money'}</span>
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        {cmp.pctText && (
                          <span className={`text-[7.5px] sm:text-[9.5px] font-extrabold ${cmp.toneClass}`}>
                            {cmp.pctText}
                          </span>
                        )}
                        <span
                          className={`hidden sm:inline-flex p-1 rounded-lg border shrink-0 ${monthNetMoney < 0
                            ? 'bg-rose-50 border-rose-100 text-rose-600'
                            : 'bg-emerald-50 border-emerald-100 text-emerald-700'
                            }`}
                        >
                          <Wallet className="h-3.5 w-3.5" />
                        </span>
                      </div>
                    </div>
                    <div className="mt-0.5">
                      <p
                        className={`text-[11px] sm:text-lg lg:text-xl font-black font-mono leading-tight truncate ${monthNetMoney < 0 ? 'text-rose-700' : 'text-emerald-700'
                          }`}
                      >
                        {formatSignedINR(monthNetMoney)}
                      </p>
                      <div className="flex items-center justify-between gap-1 text-[7.5px] sm:text-[9.5px] font-semibold text-slate-500 leading-tight">
                        <span className="truncate">{isGu ? 'નેટ' : 'Net'}</span>
                        <span className="shrink-0 whitespace-nowrap">
                          {isGu ? 'ગયા મહિને:' : 'Prev:'} {formatSignedINR(prevMonthNetMoney)}
                        </span>
                      </div>
                    </div>
                  </Link>
                );
              })()}

              {/* Col 2: This Month Sales */}
              {(() => {
                const cmp = getCompareMeta(metrics.monthSales, metrics.prevMonthSales);
                return (
                  <Link
                    href="/owner/reports"
                    className="rounded-xl border border-slate-200/90 bg-white hover:border-slate-300 p-2 sm:p-2.5 lg:p-3 shadow-2xs transition-all flex flex-col justify-center gap-0.5 min-h-0"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[8.5px] sm:text-[11px] font-extrabold uppercase tracking-tight text-slate-600 truncate">
                        <span className="sm:hidden">{isGu ? 'વેચાણ' : 'Sales'}</span>
                        <span className="hidden sm:inline">{isGu ? 'આ મહિનાનું વેચાણ' : 'This Month Sales'}</span>
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        {cmp.pctText && (
                          <span className={`text-[7.5px] sm:text-[9.5px] font-extrabold ${cmp.toneClass}`}>
                            {cmp.pctText}
                          </span>
                        )}
                        <span className="hidden sm:inline-flex p-1 rounded-lg bg-teal-50 border border-teal-100 text-teal-700 shrink-0">
                          <TrendingUp className="h-3.5 w-3.5" />
                        </span>
                      </div>
                    </div>
                    <div className="mt-0.5">
                      <p className="text-[11px] sm:text-lg lg:text-xl font-black font-mono text-teal-800 leading-tight truncate">
                        ₹{metrics.monthSales.toLocaleString('en-IN')}
                      </p>
                      <div className="flex items-center justify-between gap-1 text-[7.5px] sm:text-[9.5px] font-semibold text-slate-500 leading-tight">
                        <span className="truncate">{isGu ? `${metrics.monthBillsCount} બિલ` : `${metrics.monthBillsCount} bills`}</span>
                        <span className="shrink-0 whitespace-nowrap">
                          {isGu ? 'ગયા મહિને:' : 'Prev:'} ₹{metrics.prevMonthSales.toLocaleString('en-IN')}
                        </span>
                      </div>
                    </div>
                  </Link>
                );
              })()}

              {/* Col 3: Month Cash Received */}
              {(() => {
                const cmp = getCompareMeta(metrics.monthCashReceived, metrics.prevMonthCashReceived);
                return (
                  <Link
                    href="/owner/reports"
                    className="rounded-xl border border-slate-200/90 bg-white hover:border-slate-300 p-2 sm:p-2.5 lg:p-3 shadow-2xs transition-all flex flex-col justify-center gap-0.5 min-h-0"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[8.5px] sm:text-[11px] font-extrabold uppercase tracking-tight text-slate-600 truncate">
                        <span className="sm:hidden">{isGu ? 'મળેલ રકમ' : 'Money In'}</span>
                        <span className="hidden sm:inline">{isGu ? 'મહિનાની મળેલ રકમ' : 'Month Money Received'}</span>
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        {cmp.pctText && (
                          <span className={`text-[7.5px] sm:text-[9.5px] font-extrabold ${cmp.toneClass}`}>
                            {cmp.pctText}
                          </span>
                        )}
                        <span className="hidden sm:inline-flex p-1 rounded-lg bg-emerald-50 border border-emerald-100 text-emerald-700 shrink-0">
                          <Banknote className="h-3.5 w-3.5" />
                        </span>
                      </div>
                    </div>
                    <div className="mt-0.5">
                      <p className="text-[11px] sm:text-lg lg:text-xl font-black font-mono text-emerald-700 leading-tight truncate">
                        ₹{metrics.monthCashReceived.toLocaleString('en-IN')}
                      </p>
                      <div className="flex items-center justify-between gap-1 text-[7.5px] sm:text-[9.5px] font-semibold text-slate-500 leading-tight">
                        <span className="truncate">{isGu ? 'મળેલ' : 'Collected'}</span>
                        <span className="shrink-0 whitespace-nowrap">
                          {isGu ? 'ગયા મહિને:' : 'Prev:'} ₹{metrics.prevMonthCashReceived.toLocaleString('en-IN')}
                        </span>
                      </div>
                    </div>
                  </Link>
                );
              })()}

              {/* Col 4: Month Expenses */}
              {(() => {
                const cmp = getCompareMeta(metrics.monthCashGiven, metrics.prevMonthCashGiven, true);
                return (
                  <Link
                    href="/owner/reports"
                    className="rounded-xl border border-slate-200/90 bg-white hover:border-slate-300 p-2 sm:p-2.5 lg:p-3 shadow-2xs transition-all flex flex-col justify-center gap-0.5 min-h-0"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[8.5px] sm:text-[11px] font-extrabold uppercase tracking-tight text-slate-600 truncate">
                        <span className="sm:hidden">{isGu ? 'ખર્ચ' : 'Expense'}</span>
                        <span className="hidden sm:inline">{isGu ? 'મહિનાનો કુલ ખર્ચ' : 'Month Expenses'}</span>
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        {cmp.pctText && (
                          <span className={`text-[7.5px] sm:text-[9.5px] font-extrabold ${cmp.toneClass}`}>
                            {cmp.pctText}
                          </span>
                        )}
                        <span className="hidden sm:inline-flex p-1 rounded-lg bg-rose-50 border border-rose-100 text-rose-600 shrink-0">
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </span>
                      </div>
                    </div>
                    <div className="mt-0.5">
                      <p className="text-[11px] sm:text-lg lg:text-xl font-black font-mono text-rose-700 leading-tight truncate">
                        ₹{metrics.monthCashGiven.toLocaleString('en-IN')}
                      </p>
                      <div className="flex items-center justify-between gap-1 text-[7.5px] sm:text-[9.5px] font-semibold text-slate-500 leading-tight">
                        <span className="truncate">{isGu ? 'ખર્ચ' : 'Purchases'}</span>
                        <span className="shrink-0 whitespace-nowrap">
                          {isGu ? 'ગયા મહિને:' : 'Prev:'} ₹{metrics.prevMonthCashGiven.toLocaleString('en-IN')}
                        </span>
                      </div>
                    </div>
                  </Link>
                );
              })()}
            </div>
          </section>

          {/* 3. YEARLY DETAILS (IST) */}
          <section className="flex flex-col gap-0.5 sm:gap-1 min-h-0">
            <h2 className="text-[9px] sm:text-[10px] font-extrabold uppercase tracking-wider text-slate-500 shrink-0">
              {isGu ? 'વર્ષની વિગત' : 'Yearly Details'}
            </h2>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 sm:gap-2.5 min-h-0">
              {/* Col 1: Year Net Money */}
              {(() => {
                const cmp = getCompareMeta(yearNetMoney, prevYearNetMoney);
                return (
                  <Link
                    href="/owner/reports"
                    className="rounded-xl border border-slate-200/90 bg-white hover:border-slate-300 p-2 sm:p-2.5 lg:p-3 shadow-2xs transition-all flex flex-col justify-center gap-0.5 min-h-0"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[8.5px] sm:text-[11px] font-extrabold uppercase tracking-tight text-slate-600 truncate">
                        <span className="sm:hidden">{isGu ? 'નેટ' : 'Net'}</span>
                        <span className="hidden sm:inline">{isGu ? 'આ વર્ષની નેટ રકમ' : 'This Year Net'}</span>
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        {cmp.pctText && (
                          <span className={`text-[7.5px] sm:text-[9.5px] font-extrabold ${cmp.toneClass}`}>
                            {cmp.pctText}
                          </span>
                        )}
                        <span
                          className={`hidden sm:inline-flex p-1 rounded-lg border shrink-0 ${yearNetMoney < 0
                            ? 'bg-rose-50 border-rose-100 text-rose-600'
                            : 'bg-emerald-50 border-emerald-100 text-emerald-700'
                            }`}
                        >
                          <Wallet className="h-3.5 w-3.5" />
                        </span>
                      </div>
                    </div>
                    <div className="mt-0.5">
                      <p
                        className={`text-[11px] sm:text-lg lg:text-xl font-black font-mono leading-tight truncate ${yearNetMoney < 0 ? 'text-rose-700' : 'text-emerald-700'
                          }`}
                      >
                        {formatSignedINR(yearNetMoney)}
                      </p>
                      <div className="flex items-center justify-between gap-1 text-[7.5px] sm:text-[9.5px] font-semibold text-slate-500 leading-tight">
                        <span className="truncate">{isGu ? 'નેટ' : 'Net'}</span>
                        <span className="shrink-0 whitespace-nowrap">
                          {isGu ? 'ગયા વર્ષે:' : 'Last:'} {formatSignedINR(prevYearNetMoney)}
                        </span>
                      </div>
                    </div>
                  </Link>
                );
              })()}

              {/* Col 2: This Year Sales */}
              {(() => {
                const cmp = getCompareMeta(metrics.yearSales, metrics.prevYearSales);
                return (
                  <Link
                    href="/owner/reports"
                    className="rounded-xl border border-slate-200/90 bg-white hover:border-slate-300 p-2 sm:p-2.5 lg:p-3 shadow-2xs transition-all flex flex-col justify-center gap-0.5 min-h-0"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[8.5px] sm:text-[11px] font-extrabold uppercase tracking-tight text-slate-600 truncate">
                        <span className="sm:hidden">{isGu ? 'વેચાણ' : 'Sales'}</span>
                        <span className="hidden sm:inline">{isGu ? 'આ વર્ષનું વેચાણ' : 'This Year Sales'}</span>
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        {cmp.pctText && (
                          <span className={`text-[7.5px] sm:text-[9.5px] font-extrabold ${cmp.toneClass}`}>
                            {cmp.pctText}
                          </span>
                        )}
                        <span className="hidden sm:inline-flex p-1 rounded-lg bg-teal-50 border border-teal-100 text-teal-700 shrink-0">
                          <TrendingUp className="h-3.5 w-3.5" />
                        </span>
                      </div>
                    </div>
                    <div className="mt-0.5">
                      <p className="text-[11px] sm:text-lg lg:text-xl font-black font-mono text-teal-800 leading-tight truncate">
                        ₹{metrics.yearSales.toLocaleString('en-IN')}
                      </p>
                      <div className="flex items-center justify-between gap-1 text-[7.5px] sm:text-[9.5px] font-semibold text-slate-500 leading-tight">
                        <span className="truncate">{isGu ? `${metrics.yearBillsCount} બિલ` : `${metrics.yearBillsCount} bills`}</span>
                        <span className="shrink-0 whitespace-nowrap">
                          {isGu ? 'ગયા વર્ષે:' : 'Last:'} ₹{metrics.prevYearSales.toLocaleString('en-IN')}
                        </span>
                      </div>
                    </div>
                  </Link>
                );
              })()}

              {/* Col 3: This Year Cash Received */}
              {(() => {
                const cmp = getCompareMeta(metrics.yearCashReceived, metrics.prevYearCashReceived);
                return (
                  <Link
                    href="/owner/reports"
                    className="rounded-xl border border-slate-200/90 bg-white hover:border-slate-300 p-2 sm:p-2.5 lg:p-3 shadow-2xs transition-all flex flex-col justify-center gap-0.5 min-h-0"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[8.5px] sm:text-[11px] font-extrabold uppercase tracking-tight text-slate-600 truncate">
                        <span className="sm:hidden">{isGu ? 'મળેલ રકમ' : 'Money In'}</span>
                        <span className="hidden sm:inline">{isGu ? 'આ વર્ષની મળેલ રકમ' : 'This Year Money Received'}</span>
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        {cmp.pctText && (
                          <span className={`text-[7.5px] sm:text-[9.5px] font-extrabold ${cmp.toneClass}`}>
                            {cmp.pctText}
                          </span>
                        )}
                        <span className="hidden sm:inline-flex p-1 rounded-lg bg-emerald-50 border border-emerald-100 text-emerald-700 shrink-0">
                          <Banknote className="h-3.5 w-3.5" />
                        </span>
                      </div>
                    </div>
                    <div className="mt-0.5">
                      <p className="text-[11px] sm:text-lg lg:text-xl font-black font-mono text-emerald-700 leading-tight truncate">
                        ₹{metrics.yearCashReceived.toLocaleString('en-IN')}
                      </p>
                      <div className="flex items-center justify-between gap-1 text-[7.5px] sm:text-[9.5px] font-semibold text-slate-500 leading-tight">
                        <span className="truncate">{isGu ? 'મળેલ' : 'Collected'}</span>
                        <span className="shrink-0 whitespace-nowrap">
                          {isGu ? 'ગયા વર્ષે:' : 'Last:'} ₹{metrics.prevYearCashReceived.toLocaleString('en-IN')}
                        </span>
                      </div>
                    </div>
                  </Link>
                );
              })()}

              {/* Col 4: This Year Expenses */}
              {(() => {
                const cmp = getCompareMeta(metrics.yearCashGiven, metrics.prevYearCashGiven, true);
                return (
                  <Link
                    href="/owner/reports"
                    className="rounded-xl border border-slate-200/90 bg-white hover:border-slate-300 p-2 sm:p-2.5 lg:p-3 shadow-2xs transition-all flex flex-col justify-center gap-0.5 min-h-0"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[8.5px] sm:text-[11px] font-extrabold uppercase tracking-tight text-slate-600 truncate">
                        <span className="sm:hidden">{isGu ? 'ખર્ચ' : 'Expense'}</span>
                        <span className="hidden sm:inline">{isGu ? 'આ વર્ષનો ખર્ચ' : 'This Year Expenses'}</span>
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        {cmp.pctText && (
                          <span className={`text-[7.5px] sm:text-[9.5px] font-extrabold ${cmp.toneClass}`}>
                            {cmp.pctText}
                          </span>
                        )}
                        <span className="hidden sm:inline-flex p-1 rounded-lg bg-rose-50 border border-rose-100 text-rose-600 shrink-0">
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </span>
                      </div>
                    </div>
                    <div className="mt-0.5">
                      <p className="text-[11px] sm:text-lg lg:text-xl font-black font-mono text-rose-700 leading-tight truncate">
                        ₹{metrics.yearCashGiven.toLocaleString('en-IN')}
                      </p>
                      <div className="flex items-center justify-between gap-1 text-[7.5px] sm:text-[9.5px] font-semibold text-slate-500 leading-tight">
                        <span className="truncate">{isGu ? 'ખર્ચ' : 'Purchases'}</span>
                        <span className="shrink-0 whitespace-nowrap">
                          {isGu ? 'ગયા વર્ષે:' : 'Last:'} ₹{metrics.prevYearCashGiven.toLocaleString('en-IN')}
                        </span>
                      </div>
                    </div>
                  </Link>
                );
              })()}
            </div>
          </section>

          {/* 4. CATALOG & ACCOUNTS — Clean White Card & Subtle Border */}
          <section className="flex flex-col gap-0.5 sm:gap-1 min-h-0">
            <h2 className="text-[9px] sm:text-[10px] font-extrabold uppercase tracking-wider text-slate-500 shrink-0">
              {isGu ? 'કેટલોગ અને ખાતાની વિગત' : 'Catalog & Accounts'}
            </h2>

            <div className="grid grid-cols-3 lg:grid-cols-6 gap-1.5 sm:gap-2.5 min-h-0">
              {overviewCards.map((card) => {
                const Icon = card.icon;
                return (
                  <Link
                    key={card.href + card.shortTitle}
                    href={card.href}
                    className="group rounded-xl border border-slate-200/90 bg-white p-2 sm:p-2.5 lg:p-3 shadow-2xs hover:border-blue-300 hover:shadow-sm transition-all flex flex-col justify-center gap-0.5 min-h-0"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[9.5px] sm:text-[11px] font-bold text-slate-600 truncate">
                        <span className="sm:hidden">{card.shortTitle}</span>
                        <span className="hidden sm:inline">{card.title}</span>
                      </span>
                      <span className={`hidden sm:inline-flex p-1 rounded-lg border shrink-0 ${card.iconColor}`}>
                        <Icon className="h-3.5 w-3.5" />
                      </span>
                    </div>
                    <div className="mt-0.5">
                      <p className="text-xs sm:text-lg lg:text-xl font-black font-mono text-slate-900 leading-tight truncate">
                        {card.value}
                      </p>
                      <p className="text-[8.5px] sm:text-[10px] text-slate-500 font-medium leading-tight truncate">
                        {card.subtitle}
                      </p>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        </div>

        {/* RIGHT SIDE PANEL (Web View Only): Full-Height Quick Actions & Navigation */}
        <aside className="hidden lg:flex lg:w-44 xl:w-50 shrink-0 flex-col gap-1 min-h-0">
          <h2 className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 shrink-0">
            {isGu ? 'ઝડપી કામગીરી' : 'Quick Actions'}
          </h2>

          <div className="flex-1 rounded-xl border border-slate-200 bg-white p-2.5 shadow-2xs flex flex-col gap-2 min-h-0">
            <div className="flex flex-col gap-1.5 shrink-0">
              <Link
                href="/owner/billing"
                className="w-full px-2.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-black shadow-xs inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer"
              >
                <Receipt className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{isGu ? 'નવું બિલ' : 'New Bill'}</span>
              </Link>

              <DashboardCashQuickActions fullWidth={true} />
            </div>

            <div className="flex-1 border-t border-slate-100 pt-2 flex flex-col justify-between gap-1.5 min-h-0">
              {[
                {
                  href: '/owner/customers?add=1',
                  label: isGu ? 'ગ્રાહક ઉમેરો' : 'Add Customer',
                  icon: UserPlus,
                  iconColor: 'text-rose-600',
                },
                {
                  href: '/owner/products/new',
                  label: isGu ? 'પ્રોડક્ટ ઉમેરો' : 'Add Product',
                  icon: PackagePlus,
                  iconColor: 'text-blue-600',
                },
                {
                  href: '/owner/products?addCategory=1',
                  label: isGu ? 'કેટેગરી ઉમેરો' : 'Add Category',
                  icon: FolderPlus,
                  iconColor: 'text-indigo-600',
                },
                {
                  href: '/owner/bulk-update-costing',
                  label: isGu ? 'બલ્ક & કોસ્ટિંગ ભાવ' : 'Bulk & Costing Prices',
                  icon: IndianRupee,
                  iconColor: 'text-teal-600',
                },
                {
                  href: '/owner/billing/history',
                  label: isGu ? 'બિલ હિસ્ટ્રી' : 'Bill History',
                  icon: History,
                  iconColor: 'text-slate-600',
                },
                {
                  href: '/owner/profit',
                  label: isGu ? 'નફો / ખોટ' : 'Profit & Margin',
                  icon: BarChart3,
                  iconColor: 'text-emerald-600',
                },
                {
                  href: '/owner/reports',
                  label: isGu ? 'રિપોર્ટ્સ & PDF' : 'Reports & PDF',
                  icon: FileSpreadsheet,
                  iconColor: 'text-blue-600',
                },
              ].map((item) => {
                const ItemIcon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="flex-1 flex items-center justify-between gap-1.5 rounded-xl border border-slate-200 bg-slate-50/75 hover:bg-blue-50/60 hover:border-blue-300 text-slate-800 px-2.5 py-1.5 transition-colors min-h-0"
                  >
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold truncate">
                      <ItemIcon className={`h-3.5 w-3.5 shrink-0 ${item.iconColor}`} />
                      <span className="truncate">{item.label}</span>
                    </span>
                    <ChevronRight className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                  </Link>
                );
              })}
            </div>
          </div>
        </aside>
      </div>

      {/* MOBILE ONLY: Ultra-Compact Bottom Quick Actions (Zero Scroll) */}
      <section className="lg:hidden shrink-0 flex flex-col gap-0.5">
        <div className="rounded-xl border border-slate-200 bg-white p-1.5 shadow-2xs flex flex-col gap-1">
          <div className="grid grid-cols-3 gap-1.5">
            <Link
              href="/owner/billing"
              className="px-2 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-[11px] font-black shadow-xs inline-flex items-center justify-center gap-1 transition-all cursor-pointer"
            >
              <Receipt className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{isGu ? 'નવું બિલ' : 'New Bill'}</span>
            </Link>
            <DashboardCashQuickActions contentsOnly={true} />
          </div>

          <Link
            href="/owner/products"
            className="flex items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50/70 hover:bg-blue-100/70 px-2.5 py-1 transition-colors"
          >
            <span className="inline-flex items-center gap-1.5 text-[10.5px] font-extrabold text-blue-900">
              <Package className="h-3 w-3 text-blue-700 shrink-0" />
              <span>
                {isGu
                  ? `પ્રોડક્ટ્સ મેનેજ કરો (${metrics.totalProducts})`
                  : `Manage Products (${metrics.totalProducts})`}
              </span>
            </span>
            <ChevronRight className="h-3.5 w-3.5 text-blue-600 shrink-0" />
          </Link>
        </div>
      </section>
    </div>
  );
}
