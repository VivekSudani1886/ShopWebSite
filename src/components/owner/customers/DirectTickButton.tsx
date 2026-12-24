'use client';

import { useState } from 'react';
import { Check, Loader2, CheckCircle2 } from 'lucide-react';
import { clearBillDirectly } from '@/lib/customerActions';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { useLanguage } from '@/components/LanguageProvider';

interface DirectTickButtonProps {
  billId: string;
  billNumber: string;
  customerId?: string;
  actualAmount?: number;
  remainingDue?: number;
  totalPayable?: number;
  customerName?: string;
  isCompact?: boolean;
  onPaymentSuccess?: () => void | Promise<void>;
}

export default function DirectTickButton({
  billId,
  billNumber,
  customerId,
  actualAmount,
  remainingDue,
  totalPayable,
  customerName,
  isCompact = false,
  onPaymentSuccess,
}: DirectTickButtonProps) {
  const router = useRouter();
  const { lang } = useLanguage();
  const isGu = lang === 'gu';
  const [showConfirm, setShowConfirm] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [cleared, setCleared] = useState(false);

  const settleAmount = actualAmount !== undefined ? actualAmount : (remainingDue ?? 0);
  const effectiveTotalPayable =
    totalPayable !== undefined && totalPayable > 0 ? totalPayable : settleAmount;
  const [customAmount, setCustomAmount] = useState<string>('');

  const openModal = () => {
    setCustomAmount('');
    setShowConfirm(true);
  };

  const handleConfirmPay = async () => {
    const payAmt = Number(customAmount);
    if (!customAmount.trim() || isNaN(payAmt) || payAmt <= 0) {
      toast.error(isGu ? 'માન્ય રકમ દાખલ કરો' : 'Enter a valid payment amount');
      return;
    }

    setIsLoading(true);
    try {
      // Always update the Bill directly (never create a separate PAY entry)
      const res = await clearBillDirectly(billId, payAmt);

      if (res.success) {
        if (payAmt >= effectiveTotalPayable) {
          setCleared(true);
        }
        toast.success(
          isGu
            ? `₹${payAmt.toLocaleString('en-IN')} ની ચુકવણી બિલમાં નોંધાઈ ગઈ`
            : `Updated bill with ₹${payAmt.toLocaleString('en-IN')} payment`
        );
        if (onPaymentSuccess) {
          await onPaymentSuccess();
        }
        router.refresh();
        setShowConfirm(false);
        setIsLoading(false);
      } else {
        toast.error(res.error || 'Failed to record payment');
        setIsLoading(false);
      }
    } catch (err: any) {
      toast.error(err.message || 'Error recording payment');
      setIsLoading(false);
    }
  };

  if (cleared) {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 text-xs font-bold animate-in zoom-in-90 duration-200">
        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
        Cleared!
      </span>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={openModal}
        title={`Pay / Settle ${billNumber} (Total Payable ₹${effectiveTotalPayable.toLocaleString('en-IN')})`}
        className={`inline-flex items-center justify-center gap-1 font-bold transition-all cursor-pointer shrink-0 ${
          isCompact
            ? 'h-6.5 px-2 bg-emerald-600 hover:bg-emerald-700 text-white text-[10.5px] rounded-lg shadow-2xs hover:shadow-xs active:scale-95 whitespace-nowrap'
            : 'px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs rounded-lg shadow-xs hover:shadow-sm'
        }`}
      >
        <Check className="h-3 w-3 stroke-[3]" />
        <span>
          {isCompact
            ? isGu ? 'ચૂકવો' : 'Pay'
            : isGu ? 'ચુકવણી / ચૂકવેલ' : 'Pay / Settle'}
        </span>
      </button>

      {/* Smart Pay / Settle Modal */}
      {showConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150 text-left">
          <div className="relative w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 bg-emerald-100 text-emerald-800 rounded-xl shrink-0">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div>
                <h4 className="text-base font-bold text-slate-900 leading-tight">
                  {isGu ? 'ચુકવણી / ચૂકવેલ કરો' : 'Record Payment / Settle'}
                </h4>
                <p className="text-xs text-slate-500 mt-1">
                  {customerName ? `${customerName} • ` : ''}<span className="font-mono">{billNumber}</span>
                </p>
              </div>
            </div>

            <div className="p-3 bg-emerald-50/70 rounded-xl border border-emerald-200 text-xs space-y-1.5">
              <div className="flex justify-between text-slate-700">
                <span>{isGu ? 'આ બિલનું બાકી:' : 'This Bill Due:'}</span>
                <span className="font-bold font-mono text-slate-900">₹{settleAmount.toLocaleString('en-IN')}</span>
              </div>
              {effectiveTotalPayable !== settleAmount && (
                <div className="flex justify-between text-rose-700 font-bold">
                  <span>{isGu ? 'કુલ ચૂકવવાપાત્ર (અગાઉ સહિત):' : 'Final Payable (incl. Prev):'}</span>
                  <span className="font-mono">₹{effectiveTotalPayable.toLocaleString('en-IN')}</span>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700">
                {isGu ? 'ચૂકવેલ રકમ (₹):' : 'Amount Paid (₹):'}
              </label>
              <input
                type="number"
                step="0.01"
                min="1"
                placeholder={isGu ? 'રકમ દાખલ કરો' : 'Enter amount'}
                value={customAmount}
                onChange={(e) => setCustomAmount(e.target.value)}
                disabled={isLoading}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 focus:bg-white px-3 py-2 text-sm font-mono font-black text-slate-900 placeholder:font-sans placeholder:font-medium placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none disabled:opacity-60"
              />
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => setCustomAmount(String(effectiveTotalPayable))}
                  className="px-2.5 py-1 rounded-lg bg-emerald-100 hover:bg-emerald-200 text-emerald-900 text-[11px] font-bold cursor-pointer"
                >
                  {isGu ? `કુલ ₹${effectiveTotalPayable.toLocaleString('en-IN')}` : `Full Payable ₹${effectiveTotalPayable.toLocaleString('en-IN')}`}
                </button>
                {effectiveTotalPayable !== settleAmount && settleAmount > 0 && (
                  <button
                    type="button"
                    onClick={() => setCustomAmount(String(settleAmount))}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold cursor-pointer"
                  >
                    {isGu ? `માત્ર બિલ ₹${settleAmount.toLocaleString('en-IN')}` : `Bill Only ₹${settleAmount.toLocaleString('en-IN')}`}
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowConfirm(false)}
                disabled={isLoading}
                className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                {isGu ? 'રદ કરો' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={handleConfirmPay}
                disabled={isLoading}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition-all disabled:opacity-50 cursor-pointer"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    {isGu ? 'નોંધાય છે...' : 'Saving...'}
                  </>
                ) : (
                  <>
                    <Check className="h-3.5 w-3.5 stroke-[3]" />
                    {isGu
                      ? `₹${Number(customAmount || 0).toLocaleString('en-IN')} ચૂકવો`
                      : `Pay ₹${Number(customAmount || 0).toLocaleString('en-IN')}`}
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
