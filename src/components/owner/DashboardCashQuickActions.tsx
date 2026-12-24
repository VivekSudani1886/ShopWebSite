'use client';

import { useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Minus, X, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { useLanguage } from '@/components/LanguageProvider';
import { createCashbookEntryAction } from '@/lib/cashbookActions';

function getTodayISTStr(): string {
  const ist = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
  return `${ist.getUTCFullYear()}-${String(ist.getUTCMonth() + 1).padStart(2, '0')}-${String(
    ist.getUTCDate()
  ).padStart(2, '0')}`;
}

export default function DashboardCashQuickActions({
  fullWidth = false,
  contentsOnly = false,
}: {
  fullWidth?: boolean;
  contentsOnly?: boolean;
}) {
  const router = useRouter();
  const { lang } = useLanguage();
  const isGu = lang === 'gu';
  const [modalOpen, setModalOpen] = useState(false);
  const [cashType, setCashType] = useState<'IN' | 'OUT'>('OUT');
  const [category, setCategory] = useState('Stock Purchase');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('CASH');
  const [party, setParty] = useState('');
  const [notes, setNotes] = useState('');
  const [entryDate, setEntryDate] = useState(getTodayISTStr);
  const [isSaving, setIsSaving] = useState(false);
  const isSavingRef = useRef(false);

  const openModal = (type: 'IN' | 'OUT') => {
    setCashType(type);
    setCategory(type === 'OUT' ? 'Stock Purchase' : 'Other Income');
    setAmount('');
    setMethod('CASH');
    setParty('');
    setNotes('');
    setEntryDate(getTodayISTStr());
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingRef.current) return;
    const parsed = parseFloat(amount);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      toast.error('Please enter a valid amount > 0');
      return;
    }

    isSavingRef.current = true;
    setIsSaving(true);
    try {
      const iso = entryDate
        ? new Date(`${entryDate}T12:00:00+05:30`).toISOString()
        : new Date().toISOString();
      const res = await createCashbookEntryAction({
        entryType: cashType,
        category,
        amount: parsed,
        paymentMethod: method,
        partyName: party,
        notes,
        entryDate: iso,
      });
      if (!res.success) {
        toast.error(res.error || 'Failed to save entry');
        return;
      }
      toast.success(
        cashType === 'OUT' ? 'Purchase / Expense added!' : 'Money In recorded!'
      );
      setModalOpen(false);
      router.refresh();
    } finally {
      isSavingRef.current = false;
      setIsSaving(false);
    }
  };

  const actionButtons = (
    <>
      <button
        type="button"
        onClick={() => openModal('OUT')}
        className={`inline-flex items-center justify-center gap-1 rounded-xl bg-rose-600 hover:bg-rose-700 px-2.5 sm:px-3 py-1.5 sm:py-2 text-[11px] sm:text-xs font-extrabold text-white shadow-xs transition-all cursor-pointer ${
          fullWidth ? 'w-full' : ''
        }`}
      >
        <Minus className="h-3.5 w-3.5 stroke-[3] shrink-0" />
        <span className="truncate">{isGu ? 'ખર્ચ ઉમેરો' : 'Add Expense'}</span>
      </button>
      <button
        type="button"
        onClick={() => openModal('IN')}
        className={`inline-flex items-center justify-center gap-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-2.5 sm:px-3 py-1.5 sm:py-2 text-[11px] sm:text-xs font-extrabold text-white shadow-xs transition-all cursor-pointer ${
          fullWidth ? 'w-full' : ''
        }`}
      >
        <Plus className="h-3.5 w-3.5 stroke-[3] shrink-0" />
        <span className="truncate">{isGu ? 'આવક ઉમેરો' : 'Money In'}</span>
      </button>
    </>
  );

  return (
    <>
      {contentsOnly ? (
        actionButtons
      ) : (
        <div className={fullWidth ? 'flex flex-col gap-2 w-full' : 'flex items-center gap-1.5 flex-wrap'}>
          {actionButtons}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
            <div
              className={`flex items-center justify-between px-5 py-4 border-b border-slate-100 ${
                cashType === 'OUT' ? 'bg-rose-50/70' : 'bg-emerald-50/70'
              }`}
            >
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  {cashType === 'OUT'
                    ? isGu
                      ? 'ખરીદી / ખર્ચ ઉમેરો (રોકડ જાવક)'
                      : 'Add Purchase / Expense (Money Out)'
                    : isGu
                      ? 'આવક ઉમેરો (રોકડ આવક)'
                      : 'Add Money In'}
                </h3>
                <p className="text-xs text-slate-600">
                  {cashType === 'OUT'
                    ? isGu
                      ? 'માલ ખરીદી અથવા દુકાનના ખર્ચની નોંધ'
                      : 'Money spent on stock purchase or shop expense'
                    : isGu
                      ? 'અન્ય રોકડ અથવા ઓનલાઇન મળેલ રકમ'
                      : 'Other cash or online money received'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">
                    Amount (₹) *
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="1"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="e.g. 5000"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-base sm:text-sm font-black font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">
                    Date (IST)
                  </label>
                  <input
                    type="date"
                    value={entryDate}
                    onChange={(e) => setEntryDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-base sm:text-xs font-semibold"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">
                  Category
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {(cashType === 'OUT'
                    ? [
                        'Stock Purchase',
                        'Supplier Payment',
                        'Transport',
                        'Labour',
                        'Shop Expense',
                        'Other',
                      ]
                    : ['Other Income', 'Cash Deposit', 'Other']
                  ).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategory(cat)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold border cursor-pointer ${
                        category === cat
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-slate-50 text-slate-700 border-slate-200'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">
                    Payment Mode
                  </label>
                  <select
                    value={method}
                    onChange={(e) => setMethod(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-base sm:text-xs font-bold"
                  >
                    <option value="CASH">CASH</option>
                    <option value="UPI">UPI</option>
                    <option value="BANK">BANK</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">
                    Party / Supplier
                  </label>
                  <input
                    type="text"
                    value={party}
                    onChange={(e) => setParty(e.target.value)}
                    placeholder="Optional"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-base sm:text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">
                  Notes
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional details..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-base sm:text-xs"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className={`px-5 py-2 rounded-xl text-xs font-extrabold text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                    cashType === 'OUT'
                      ? 'bg-rose-600 hover:bg-rose-700'
                      : 'bg-emerald-600 hover:bg-emerald-700'
                  }`}
                >
                  {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{isSaving ? 'Saving...' : 'Save Entry'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
