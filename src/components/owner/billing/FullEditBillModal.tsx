'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Loader2,
  Plus,
  Minus,
  Trash2,
  Search,
  CheckCircle2,
  FileEdit,
} from 'lucide-react';
import {
  getBillForFullEditAction,
  saveFullEditedBillAction,
  type FullEditBillItemDTO,
} from '@/lib/billEditActions';
import { getBillingProducts, type BillingProductOption } from '@/lib/billingActions';
import { toast } from 'sonner';

interface FullEditBillModalProps {
  billId: string | null;
  onClose: () => void;
  onSaved: () => void;
}

function toLocalDateTimeInput(isoStr: string): string {
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export default function FullEditBillModal({
  billId,
  onClose,
  onSaved,
}: FullEditBillModalProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [billNumber, setBillNumber] = useState('');
  const [billDate, setBillDate] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [notes, setNotes] = useState('');
  const [paymentReceived, setPaymentReceived] = useState('0');
  const [paymentMethod, setPaymentMethod] = useState('CASH');
  const [items, setItems] = useState<FullEditBillItemDTO[]>([]);
  const [manualTotal, setManualTotal] = useState('0');

  const [catalog, setCatalog] = useState<BillingProductOption[]>([]);
  const [productQuery, setProductQuery] = useState('');

  useEffect(() => {
    if (!billId) return;
    let cancelled = false;
    setIsLoading(true);
    setError(null);

    Promise.all([getBillForFullEditAction(billId), getBillingProducts()])
      .then(([billRes, products]) => {
        if (cancelled) return;
        setCatalog(products || []);
        if (!billRes.success || !billRes.bill) {
          setError(billRes.error || 'Failed to load bill.');
          return;
        }
        const b = billRes.bill;
        setBillNumber(b.billNumber);
        setBillDate(toLocalDateTimeInput(b.billDate));
        setCustomerName(b.customerName);
        setNotes(b.notes);
        setPaymentReceived(String(b.paymentReceived));
        setPaymentMethod(b.paymentMethod || 'CASH');
        setItems(b.items || []);
        const initSum = (b.items || []).reduce(
          (s, it) => s + Number(it.quantity) * Number(it.unitPrice),
          0
        );
        setManualTotal(String(initSum));
      })
      .catch((err: any) => {
        if (!cancelled) setError(err?.message || 'Failed to load bill.');
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [billId]);

  const computedItemsTotal = useMemo(() => {
    if (items.length === 0) return Number(manualTotal || 0);
    return items.reduce((s, it) => s + Number(it.quantity || 0) * Number(it.unitPrice || 0), 0);
  }, [items, manualTotal]);

  const searchResults = useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    if (!q) return [];
    const results: Array<{
      productId: string;
      productName: string;
      variantName: string | null;
      unitPrice: number;
    }> = [];

    for (const p of catalog) {
      const nameMatch =
        p.name.toLowerCase().includes(q) ||
        (p.nameGu && p.nameGu.toLowerCase().includes(q));
      if (p.variants && p.variants.length > 0) {
        for (const v of p.variants) {
          if (
            nameMatch ||
            v.name.toLowerCase().includes(q) ||
            (v.nameGu && v.nameGu.toLowerCase().includes(q))
          ) {
            results.push({
              productId: p.id,
              productName: p.name,
              variantName: v.name,
              unitPrice: Number(v.price || 0),
            });
          }
        }
      } else if (nameMatch && p.price !== null) {
        results.push({
          productId: p.id,
          productName: p.name,
          variantName: null,
          unitPrice: Number(p.price || 0),
        });
      }
      if (results.length >= 12) break;
    }
    return results.slice(0, 12);
  }, [catalog, productQuery]);

  if (!billId) return null;

  const handleAddCatalogItem = (entry: {
    productId: string;
    productName: string;
    variantName: string | null;
    unitPrice: number;
  }) => {
    setItems((prev) => {
      const idx = prev.findIndex(
        (it) =>
          it.productId === entry.productId &&
          (it.variantName || '') === (entry.variantName || '')
      );
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + 1 };
        return next;
      }
      return [
        ...prev,
        {
          productId: entry.productId,
          productName: entry.productName,
          variantName: entry.variantName,
          quantity: 1,
          unitPrice: entry.unitPrice,
        },
      ];
    });
    setProductQuery('');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSaving(true);
    try {
      const res = await saveFullEditedBillAction({
        billId,
        billNumber,
        billDate: billDate ? new Date(billDate).toISOString() : new Date().toISOString(),
        notes,
        paymentReceived: Number(paymentReceived || 0),
        paymentMethod,
        manualTotalAmount: items.length === 0 ? Number(manualTotal || 0) : undefined,
        items,
      });

      if (!res.success) {
        setError(res.error || 'Failed to save bill changes.');
        return;
      }

      toast.success('Bill updated successfully!');
      onSaved();
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Unexpected error saving bill.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto">
      <div className="fixed inset-0" onClick={onClose} />
      <div className="relative z-10 w-full max-w-2xl max-h-[92dvh] overflow-y-auto rounded-2xl bg-white shadow-2xl border border-slate-200 flex flex-col">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-slate-100 bg-slate-50/95 backdrop-blur-xs">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-blue-50 text-blue-700 border border-blue-200">
              <FileEdit className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-extrabold text-slate-900 truncate">
                Edit Bill {customerName ? `• ${customerName}` : ''}
              </h3>
              <p className="text-[11px] text-slate-500">
                Modify items, quantities, rates, payment, or notes
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-200 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {isLoading ? (
          <div className="p-12 flex flex-col items-center justify-center gap-2 text-slate-500">
            <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
            <span className="text-xs font-semibold">Loading bill details...</span>
          </div>
        ) : (
          <form onSubmit={handleSave} className="p-4 sm:p-5 space-y-4">
            {error && (
              <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs font-semibold text-red-700">
                {error}
              </div>
            )}

            {/* Metadata */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                  Bill Number *
                </label>
                <input
                  type="text"
                  required
                  value={billNumber}
                  onChange={(e) => setBillNumber(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-base sm:text-xs font-mono font-bold text-slate-900 focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                  Bill Date &amp; Time *
                </label>
                <input
                  type="datetime-local"
                  required
                  value={billDate}
                  onChange={(e) => setBillDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-base sm:text-xs font-semibold text-slate-900 focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>

            {/* Add Product Search */}
            <div className="space-y-1.5">
              <label className="block text-[11px] font-bold uppercase text-slate-600">
                Add Product to Bill
              </label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={productQuery}
                  onChange={(e) => setProductQuery(e.target.value)}
                  placeholder="Search product or variant to add..."
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 focus:bg-white pl-8 pr-3 py-2 text-base sm:text-xs font-medium text-slate-900 focus:border-blue-500 focus:outline-none"
                />
              </div>

              {searchResults.length > 0 && (
                <div className="max-h-44 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg divide-y divide-slate-100">
                  {searchResults.map((entry, idx) => (
                    <button
                      key={`${entry.productId}-${entry.variantName || 'single'}-${idx}`}
                      type="button"
                      onClick={() => handleAddCatalogItem(entry)}
                      className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-blue-50 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 truncate">
                          {entry.productName}
                        </p>
                        {entry.variantName && (
                          <p className="text-[11px] text-slate-500 truncate">
                            {entry.variantName}
                          </p>
                        )}
                      </div>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-blue-100 text-blue-800 text-[11px] font-bold shrink-0">
                        <Plus className="w-3 h-3" /> ₹{entry.unitPrice}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Items List */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase text-slate-600">
                  Bill Items ({items.length})
                </span>
                <span className="text-xs font-black text-blue-700">
                  Total: ₹{computedItemsTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </span>
              </div>

              {items.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                  <p className="text-xs text-slate-500">
                    This bill has no itemized lines (e.g. Opening/Adjustment bill). You can edit its amount directly or add products above:
                  </p>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={manualTotal}
                    onChange={(e) => setManualTotal(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base sm:text-xs font-bold text-slate-900"
                  />
                </div>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {items.map((it, idx) => (
                    <div
                      key={`${it.id || idx}-${it.productName}`}
                      className="rounded-xl border border-slate-200 bg-slate-50/60 p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-extrabold text-slate-900 truncate">
                          {idx + 1}. {it.productName}
                        </p>
                        {it.variantName && (
                          <p className="text-[11px] text-slate-500 truncate">{it.variantName}</p>
                        )}
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-2 flex-wrap w-full sm:w-auto">
                        {/* Rate */}
                        <div className="flex items-center gap-1">
                          <span className="text-[10px] font-bold text-slate-500">₹</span>
                          <input
                            type="number"
                            step="any"
                            min="0"
                            value={it.unitPrice}
                            onChange={(e) => {
                              const val = Number(e.target.value || 0);
                              setItems((prev) =>
                                prev.map((row, rIdx) =>
                                  rIdx === idx ? { ...row, unitPrice: val } : row
                                )
                              );
                            }}
                            className="w-20 rounded-lg border border-slate-300 bg-white px-2 py-1 text-base sm:text-xs font-bold text-slate-900 text-right"
                          />
                        </div>

                        {/* Qty */}
                        <div className="inline-flex items-center rounded-lg border border-slate-300 bg-white">
                          <button
                            type="button"
                            onClick={() =>
                              setItems((prev) =>
                                prev.map((row, rIdx) =>
                                  rIdx === idx
                                    ? { ...row, quantity: Math.max(1, row.quantity - 1) }
                                    : row
                                )
                              )
                            }
                            className="p-1 text-slate-600 hover:bg-slate-100 cursor-pointer"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <input
                            type="number"
                            min="1"
                            value={it.quantity}
                            onChange={(e) => {
                              const val = Math.max(1, parseInt(e.target.value || '1', 10) || 1);
                              setItems((prev) =>
                                prev.map((row, rIdx) =>
                                  rIdx === idx ? { ...row, quantity: val } : row
                                )
                              );
                            }}
                            className="w-12 text-center text-base sm:text-xs font-bold text-slate-900 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setItems((prev) =>
                                prev.map((row, rIdx) =>
                                  rIdx === idx ? { ...row, quantity: row.quantity + 1 } : row
                                )
                              )
                            }
                            className="p-1 text-slate-600 hover:bg-slate-100 cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>

                        <span className="text-xs font-black font-mono text-slate-900 min-w-[64px] text-right">
                          ₹{(Number(it.quantity) * Number(it.unitPrice || 0)).toLocaleString('en-IN')}
                        </span>

                        <button
                          type="button"
                          onClick={() =>
                            setItems((prev) => prev.filter((_, rIdx) => rIdx !== idx))
                          }
                          className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 cursor-pointer"
                          title="Remove item"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Payment & Notes */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                  Payment Received (₹)
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={paymentReceived}
                  onChange={(e) => setPaymentReceived(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-base sm:text-xs font-bold text-emerald-700 focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                  Payment Method
                </label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-base sm:text-xs font-bold text-slate-800 bg-white focus:border-blue-500 focus:outline-none"
                >
                  <option value="CASH">Cash</option>
                  <option value="UPI">UPI</option>
                  <option value="BANK_TRANSFER">Bank Transfer</option>
                  <option value="PENDING">Pending</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                Notes / Remarks
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional bill notes..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-base sm:text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
              />
            </div>

            {/* Footer */}
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                disabled={isSaving}
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm disabled:opacity-60 cursor-pointer"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Save Bill Changes</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
