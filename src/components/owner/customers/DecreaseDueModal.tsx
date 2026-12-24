'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import { X, MinusCircle, IndianRupee, FileText, Loader2, CheckCircle2, Calendar, Clock } from 'lucide-react';
import { recordPayment } from '@/lib/customerActions';
import { formatDateTime } from '@/lib/dateFormat';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';

interface PendingBillOption {
  id: string;
  billNumber: string;
  totalAmount: number;
  remainingDue: number;
  billDate: string;
}

interface DecreaseDueModalProps {
  isOpen: boolean;
  onClose: () => void;
  customerId: string;
  customerName: string;
  currentTotalDue: number;
  pendingBills: PendingBillOption[];
}

// Convert local Date to YYYY-MM-DDTHH:mm for datetime-local input
function toLocalDatetimeInput(d: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const year = d.getFullYear();
  const month = pad(d.getMonth() + 1);
  const day = pad(d.getDate());
  const hours = pad(d.getHours());
  const minutes = pad(d.getMinutes());
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

export default function DecreaseDueModal({
  isOpen,
  onClose,
  customerId,
  customerName,
  currentTotalDue,
  pendingBills,
}: DecreaseDueModalProps) {
  const router = useRouter();

  const [dateMode, setDateMode] = useState<'current' | 'custom'>('current');
  const [currentTimestamp, setCurrentTimestamp] = useState<Date>(() => new Date());
  const [customDateTime, setCustomDateTime] = useState<string>(() => toLocalDatetimeInput());

  const [amount, setAmount] = useState('');
  const [selectedBillId, setSelectedBillId] = useState<string>('auto');
  const [paymentMode, setPaymentMode] = useState<string>('CASH');
  const [notes, setNotes] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const isSubmittingRef = useRef(false);
  const [error, setError] = useState<string | null>(null);

  // Update current live timestamp whenever modal opens
  useEffect(() => {
    if (isOpen) {
      const now = new Date();
      setCurrentTimestamp(now);
      setDateMode('current');
      setCustomDateTime(toLocalDatetimeInput(now));
      setAmount('');
      setNotes('');
      setSelectedBillId('auto');
      setPaymentMode('CASH');
      setError(null);
    }
  }, [isOpen]);

  // Compute active effective date based on selected mode
  const effectiveDate = useMemo(() => {
    if (dateMode === 'custom' && customDateTime) {
      const parsed = new Date(customDateTime);
      if (!isNaN(parsed.getTime())) return parsed;
    }
    return currentTimestamp;
  }, [dateMode, customDateTime, currentTimestamp]);

  const formattedDateTime = formatDateTime(effectiveDate);

  const parsedAmount = parseFloat(amount) || 0;

  if (!isOpen) return null;

  const handleQuickAmount = (val: number) => {
    setAmount(val.toString());
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingRef.current) return;
    setError(null);

    if (!parsedAmount || parsedAmount <= 0) {
      setError('Please enter a payment amount greater than 0');
      return;
    }

    const submitDate = dateMode === 'current'
      ? new Date()
      : (customDateTime ? new Date(customDateTime) : new Date());

    if (isNaN(submitDate.getTime())) {
      setError('Please enter a valid payment date and time');
      return;
    }

    isSubmittingRef.current = true;
    setIsSubmitting(true);

    try {
      const trimmedNotes = notes.trim();
      const fullNotes = trimmedNotes 
        ? (paymentMode !== 'CASH' ? `[${paymentMode}] ${trimmedNotes}` : trimmedNotes)
        : (paymentMode !== 'CASH' ? `[${paymentMode}]` : undefined);

      const res = await recordPayment({
        customerId,
        amount: parsedAmount,
        paymentDate: submitDate.toISOString(),
        billId: selectedBillId === 'auto' ? undefined : selectedBillId,
        notes: fullNotes || undefined,
      });

      if (!res.success) {
        setError(res.error || 'Failed to record payment');
        isSubmittingRef.current = false;
        setIsSubmitting(false);
        return;
      }

      setAmount('');
      setNotes('');
      setSelectedBillId('auto');
      toast.success(`Payment of ₹${parsedAmount.toLocaleString('en-IN')} recorded successfully`);
      router.refresh();
      window.location.reload();
    } catch (err: any) {
      setError(err.message || 'An unexpected error occurred');
      isSubmittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="relative w-full max-w-md rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-slate-100 bg-emerald-50/80">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-emerald-100 text-emerald-800 rounded-xl border border-emerald-200">
              <MinusCircle className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-slate-900 leading-tight">Record Payment</h3>
              <p className="text-xs text-emerald-800 font-medium">Payment received from {customerName}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-xl p-2 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
          {error && (
            <div className="rounded-xl bg-red-50 p-3 text-xs text-red-700 border border-red-200 font-medium">
              {error}
            </div>
          )}

          {/* Date Option Selector: Current Date & Time (Default) vs Custom Date */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
                Payment Date & Time Option
              </label>
              <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                {dateMode === 'current' ? '⚡ Live Current Time' : '📅 Custom Date Selected'}
              </span>
            </div>

            {/* Segmented Option Tabs */}
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl border border-slate-200">
              <button
                type="button"
                onClick={() => setDateMode('current')}
                className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  dateMode === 'current'
                    ? 'bg-white text-emerald-800 shadow-xs border border-slate-200/80'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Clock className="h-3.5 w-3.5 text-emerald-600" />
                <span>Current Date & Time</span>
              </button>
              <button
                type="button"
                onClick={() => setDateMode('custom')}
                className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  dateMode === 'custom'
                    ? 'bg-white text-emerald-800 shadow-xs border border-slate-200/80'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Calendar className="h-3.5 w-3.5 text-emerald-600" />
                <span>Custom Date</span>
              </button>
            </div>

            {/* Custom Date Input (Shown when custom is selected) */}
            {dateMode === 'custom' ? (
              <div className="p-3 rounded-xl bg-emerald-50/50 border border-emerald-200 space-y-1.5 animate-in fade-in duration-150">
                <div className="flex items-center justify-between text-xs text-emerald-900 font-semibold">
                  <span className="flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-emerald-600" />
                    <span>Select Custom Payment Date & Time</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setCustomDateTime(toLocalDatetimeInput(new Date()))}
                    className="text-[11px] text-emerald-700 underline font-semibold hover:text-emerald-900 cursor-pointer"
                  >
                    Reset to now
                  </button>
                </div>
                <input
                  type="datetime-local"
                  required
                  value={customDateTime}
                  onChange={(e) => setCustomDateTime(e.target.value)}
                  className="w-full rounded-lg border border-emerald-300 bg-white px-3 py-2 text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-400 font-mono shadow-2xs"
                />
              </div>
            ) : null}

            {/* Effective Payment Date & Time Card */}
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-500 flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-slate-400" />
                <span>Effective Payment Date & Time:</span>
              </span>
              <span className="font-bold text-slate-800 font-mono">
                {formattedDateTime}
              </span>
            </div>
          </div>

          {/* Amount to receive */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
                Enter Amount (₹) <span className="text-red-500">*</span>
              </label>
              {currentTotalDue > 0 && (
                <button
                  type="button"
                  onClick={() => handleQuickAmount(currentTotalDue)}
                  className="text-xs font-bold text-emerald-700 hover:text-emerald-800 underline cursor-pointer"
                >
                  Pay Full (₹{currentTotalDue.toLocaleString('en-IN')})
                </button>
              )}
            </div>
            <div className="relative">
              <IndianRupee className="absolute left-3.5 top-1/2 -translate-y-1/2 h-5 w-5 text-emerald-700" />
              <input
                type="number"
                min="1"
                step="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="e.g. 5000"
                className="w-full rounded-xl border-2 border-emerald-200 bg-emerald-50/20 pl-11 pr-4 py-3 text-2xl font-extrabold text-slate-900 focus:bg-white focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100 transition-all font-mono"
              />
            </div>
          </div>

          {/* Payment Mode Selection (Only 3: Cash, UPI, Cheque) */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
              Payment Mode
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'CASH', label: 'Cash' },
                { id: 'UPI', label: 'UPI' },
                { id: 'CHEQUE', label: 'Cheque' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setPaymentMode(m.id)}
                  className={`py-2.5 px-2 text-xs font-bold rounded-xl border text-center transition-all cursor-pointer ${
                    paymentMode === m.id
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {/* Note (Optional) */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
              Note <span className="text-slate-400 text-[11px] font-normal">(Optional)</span>
            </label>
            <div className="relative">
              <FileText className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. UTR / Ref No., Received in cash"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 pl-10 pr-3.5 py-2.5 text-xs sm:text-sm text-slate-900 focus:bg-white focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100 transition-all"
              />
            </div>
          </div>

          {/* Modal Actions */}
          <div className="pt-3 flex items-center justify-end gap-2.5 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors shadow-2xs cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || parsedAmount <= 0}
              className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 text-xs sm:text-sm font-semibold text-white hover:bg-emerald-700 shadow-sm transition-all active:scale-98 disabled:opacity-50 cursor-pointer flex-1 sm:flex-none"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Recording...
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  Record Payment {parsedAmount > 0 ? `(₹${parsedAmount.toLocaleString('en-IN')})` : ''}
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

