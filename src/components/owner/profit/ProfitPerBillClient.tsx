'use client';

import React, { useState, useMemo, Fragment } from 'react';
import Link from 'next/link';
import {
  Search,
  TrendingUp,
  IndianRupee,
  Receipt,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  type ProfitSummaryDTO,
  getProfitPerBillAction,
} from '@/lib/profitActions';
import { formatKolkataDateTime } from '@/lib/invoicePdfGenerator';
import { useLanguage } from '@/components/LanguageProvider';
import { toast } from 'sonner';

interface ProfitPerBillClientProps {
  initialData: ProfitSummaryDTO;
}

export default function ProfitPerBillClient({
  initialData,
}: ProfitPerBillClientProps) {
  const { lang } = useLanguage();
  const isGu = lang === 'gu';

  const [allBills, setAllBills] = useState<ProfitSummaryDTO['bills']>(initialData.bills);
  const [search, setSearch] = useState('');
  const [dateRange, setDateRange] = useState<'all' | 'today' | 'this_week' | 'this_month'>('all');
  const [isLoading, setIsLoading] = useState(false);
  const [expandedBillIds, setExpandedBillIds] = useState<Record<string, boolean>>({});

  const refreshProfit = async () => {
    setIsLoading(true);
    try {
      const fresh = await getProfitPerBillAction({ dateRange: 'all' });
      setAllBills(fresh.bills);
    } catch {
      toast.error('Failed to load profit report.');
    } finally {
      setIsLoading(false);
    }
  };

  // Instant 0ms client-side filtering & KPI matrix calculation (no slow DB round-trip on tab/search click)
  const data = useMemo<ProfitSummaryDTO>(() => {
    const q = search.trim().toLowerCase();
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startOfWeekDate = new Date(now);
    startOfWeekDate.setDate(now.getDate() - now.getDay());
    startOfWeekDate.setHours(0, 0, 0, 0);
    const startOfWeek = startOfWeekDate.getTime();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

    const filteredBills = allBills.filter((b) => {
      if (dateRange !== 'all') {
        const billTime = new Date(b.billDate).getTime();
        if (dateRange === 'today' && billTime < startOfToday) return false;
        if (dateRange === 'this_week' && billTime < startOfWeek) return false;
        if (dateRange === 'this_month' && billTime < startOfMonth) return false;
      }
      if (q) {
        const matchBill = b.billNumber.toLowerCase().includes(q);
        const matchName = b.customerName.toLowerCase().includes(q);
        const matchPhone = b.customerPhone.includes(q);
        if (!matchBill && !matchName && !matchPhone) return false;
      }
      return true;
    });

    let totalSales = 0;
    let totalCostedSales = 0;
    let totalCost = 0;
    let totalProfit = 0;

    for (const b of filteredBills) {
      totalSales += b.sellTotal;
      totalCost += b.costTotal;
      totalProfit += b.profit;
      for (const it of b.items) {
        if (it.costRate !== null) {
          totalCostedSales += it.sellTotal;
        }
      }
    }

    const overallMarginPct =
      totalCostedSales > 0 ? Number(((totalProfit / totalCostedSales) * 100).toFixed(1)) : null;

    return {
      billCount: filteredBills.length,
      totalSales,
      totalCost,
      totalProfit,
      overallMarginPct,
      bills: filteredBills,
    };
  }, [allBills, search, dateRange]);

  const toggleExpand = (id: string) => {
    setExpandedBillIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const fmt = (n: number) =>
    `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  return (
    <div className="space-y-4">
      {/* Top Action */}
      <div className="flex justify-end">
        <Link
          href="/owner/costing"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-xs font-extrabold text-indigo-700"
        >
          <IndianRupee className="w-3.5 h-3.5" />
          <span>{isGu ? 'કોસ્ટિંગ ભાવ મેનેજ કરો' : 'Manage Costing Prices'}</span>
        </Link>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[10.5px] font-bold uppercase text-slate-500">
              {isGu ? 'સક્રિય બિલ' : 'Active Bills'}
            </span>
            <Receipt className="w-4 h-4 text-slate-500" />
          </div>
          <p className="text-xl sm:text-2xl font-black text-slate-900 mt-1">{data.billCount}</p>
        </div>

        <div className="rounded-2xl border border-blue-200 bg-blue-50/50 p-3.5 sm:p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[10.5px] font-bold uppercase text-blue-700">
              {isGu ? 'કુલ વેચાણ' : 'Total Sales'}
            </span>
            <IndianRupee className="w-4 h-4 text-blue-600" />
          </div>
          <p className="text-lg sm:text-2xl font-black font-mono text-blue-900 mt-1">
            {fmt(data.totalSales)}
          </p>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-3.5 sm:p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[10.5px] font-bold uppercase text-amber-700">
              {isGu ? 'કુલ ખરીદી ખર્ચ' : 'Total Costing'}
            </span>
            <IndianRupee className="w-4 h-4 text-amber-600" />
          </div>
          <p className="text-lg sm:text-2xl font-black font-mono text-amber-900 mt-1">
            {fmt(data.totalCost)}
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5 sm:p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[10.5px] font-bold uppercase text-emerald-700">
              {isGu ? 'ચોખ્ખો નફો' : 'Net Profit'}
            </span>
            <TrendingUp className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-lg sm:text-2xl font-black font-mono text-emerald-700 mt-1">
            {fmt(data.totalProfit)}
            {data.overallMarginPct !== null && (
              <span className="ml-1.5 text-xs font-extrabold">({data.overallMarginPct}%)</span>
            )}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3 sm:p-4 shadow-2xs space-y-2.5">
        <div className="flex flex-col sm:flex-row gap-2">
          <form
            onSubmit={(e) => {
              e.preventDefault();
            }}
            className="relative flex-1"
          >
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={isGu ? 'બિલ નં., ગ્રાહકનું નામ અથવા ફોન શોધો...' : 'Search bill # or customer name/phone...'}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white pl-9 pr-8 py-2 text-base sm:text-xs font-medium text-slate-900 focus:border-blue-500 focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </form>

          <button
            type="button"
            disabled={isLoading}
            onClick={() => void refreshProfit()}
            className="px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5 text-xs">
          {(
            [
              { id: 'all', label: 'All Time' },
              { id: 'today', label: 'Today' },
              { id: 'this_week', label: 'This Week' },
              { id: 'this_month', label: 'This Month' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setDateRange(opt.id)}
              className={`px-3 py-1 rounded-lg font-bold transition-colors cursor-pointer ${
                dateRange === opt.id
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Profit Per Bill Table (Desktop) + Cards (Mobile) */}
      {data.bills.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
          No itemized active bills found for this filter.
        </div>
      ) : (
        <>
          <div className="hidden md:block rounded-2xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[10.5px] font-extrabold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Bill #</th>
                    <th className="py-3 px-3">Customer</th>
                    <th className="py-3 px-3">Date &amp; Time</th>
                    <th className="py-3 px-3 text-right">Selling Total</th>
                    <th className="py-3 px-3 text-right">Costing Total</th>
                    <th className="py-3 px-3 text-right">Net Profit</th>
                    <th className="py-3 px-4 text-right">Breakdown</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.bills.map((bill) => {
                    const isExpanded = Boolean(expandedBillIds[bill.id]);
                    return (
                      <Fragment key={bill.id}>
                        <tr className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3 px-4 font-mono font-extrabold text-slate-900">
                            #{bill.billNumber}
                            {bill.missingCostCount > 0 && (
                              <span
                                className="ml-2 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-[10px] font-bold text-amber-700"
                                title="Some items do not have a costing price yet"
                              >
                                <AlertTriangle className="w-3 h-3" />
                                {bill.missingCostCount} missing cost
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 font-bold text-slate-800">
                            {bill.customerName}
                            {bill.customerPhone && (
                              <span className="block text-[10.5px] font-mono text-slate-400">
                                {bill.customerPhone}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-slate-600 whitespace-nowrap">
                            {formatKolkataDateTime(bill.billDate, isGu ? 'gu' : 'en')}
                          </td>
                          <td className="py-3 px-3 text-right font-mono font-bold text-slate-900">
                            {fmt(bill.sellTotal)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono font-semibold text-amber-800">
                            {fmt(bill.costTotal)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono font-black">
                            <span
                              className={
                                bill.profit >= 0 ? 'text-emerald-700' : 'text-rose-600'
                              }
                            >
                              {fmt(bill.profit)}
                            </span>
                            {bill.marginPct !== null && (
                              <span className="ml-1 text-[10.5px] text-slate-500">
                                ({bill.marginPct}%)
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => toggleExpand(bill.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
                            >
                              <span>Items ({bill.items.length})</span>
                              {isExpanded ? (
                                <ChevronUp className="w-3.5 h-3.5" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </td>
                        </tr>

                        {isExpanded && (
                          <tr>
                            <td colSpan={7} className="bg-slate-50/80 px-6 py-3 border-t border-slate-100">
                              <table className="w-full text-left border-collapse text-xs">
                                <thead>
                                  <tr className="border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                                    <th className="py-1.5 pr-2">Product / Variant</th>
                                    <th className="py-1.5 px-2 text-center">Qty</th>
                                    <th className="py-1.5 px-2 text-right">Sell Rate</th>
                                    <th className="py-1.5 px-2 text-right">Cost Rate</th>
                                    <th className="py-1.5 pl-2 text-right">Item Profit</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-200/70">
                                  {bill.items.map((it) => (
                                    <tr key={it.id}>
                                      <td className="py-2 pr-2">
                                        <span className="font-bold text-slate-900">{it.productName}</span>
                                        {it.variantName && (
                                          <span className="ml-1.5 text-[11px] text-slate-500">
                                            ({it.variantName})
                                          </span>
                                        )}
                                      </td>
                                      <td className="py-2 px-2 text-center font-semibold">{it.quantity}</td>
                                      <td className="py-2 px-2 text-right font-mono">{fmt(it.sellRate)}</td>
                                      <td className="py-2 px-2 text-right font-mono">
                                        {it.costRate !== null ? (
                                          fmt(it.costRate)
                                        ) : (
                                          <span className="text-amber-600 font-bold">Not set</span>
                                        )}
                                      </td>
                                      <td className="py-2 pl-2 text-right font-mono font-bold">
                                        {it.costRate !== null ? (
                                          <span
                                            className={
                                              it.profit >= 0 ? 'text-emerald-700' : 'text-rose-600'
                                            }
                                          >
                                            {fmt(it.profit)}
                                            {it.marginPct !== null ? ` (${it.marginPct}%)` : ''}
                                          </span>
                                        ) : (
                                          <span className="text-slate-400">—</span>
                                        )}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Cards */}
          <div className="md:hidden space-y-2.5">
            {data.bills.map((bill) => {
              const isExpanded = Boolean(expandedBillIds[bill.id]);
              return (
                <div
                  key={bill.id}
                  className="rounded-2xl border border-slate-200 bg-white shadow-2xs overflow-hidden p-3.5 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-slate-900 truncate">
                        {bill.customerName}
                      </p>
                      <p className="text-[11px] font-mono text-slate-500 break-all">
                        #{bill.billNumber}
                      </p>
                      <p className="text-[10.5px] text-slate-400 mt-0.5">
                        {formatKolkataDateTime(bill.billDate, isGu ? 'gu' : 'en')}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleExpand(bill.id)}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-700 inline-flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      <span>{bill.items.length} items</span>
                      {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 border border-slate-100 p-2 text-center">
                    <div>
                      <span className="block text-[9.5px] font-bold uppercase text-slate-400">Sales</span>
                      <span className="font-mono text-xs font-extrabold text-slate-900">
                        {fmt(bill.sellTotal)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[9.5px] font-bold uppercase text-slate-400">Cost</span>
                      <span className="font-mono text-xs font-bold text-amber-800">
                        {fmt(bill.costTotal)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[9.5px] font-bold uppercase text-slate-400">Profit</span>
                      <span
                        className={`font-mono text-xs font-extrabold ${
                          bill.profit >= 0 ? 'text-emerald-700' : 'text-rose-600'
                        }`}
                      >
                        {fmt(bill.profit)}
                      </span>
                      {bill.marginPct !== null && (
                        <span className="block text-[10px] font-bold text-slate-500">
                          ({bill.marginPct}%)
                        </span>
                      )}
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="pt-2 border-t border-slate-100 space-y-1.5">
                      {bill.items.map((it) => (
                        <div
                          key={it.id}
                          className="flex items-center justify-between gap-2 text-[11px] border-b border-slate-100 pb-1 last:border-0"
                        >
                          <div className="min-w-0">
                            <p className="font-bold text-slate-800 truncate">{it.productName}</p>
                            <p className="text-[10px] text-slate-500">
                              Qty {it.quantity} • Sell {fmt(it.sellRate)} • Cost{' '}
                              {it.costRate !== null ? fmt(it.costRate) : 'Not set'}
                            </p>
                          </div>
                          <span
                            className={`font-mono font-extrabold shrink-0 ${
                              it.costRate === null
                                ? 'text-slate-400'
                                : it.profit >= 0
                                  ? 'text-emerald-700'
                                  : 'text-rose-600'
                            }`}
                          >
                            {it.costRate !== null ? fmt(it.profit) : '—'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
