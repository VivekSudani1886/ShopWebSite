'use client';

import { useState } from 'react';
import { X, UserPlus, Phone, MapPin, FileText, IndianRupee, Loader2, CheckCircle2, Sparkles, Building2 } from 'lucide-react';
import { createCustomer } from '@/lib/customerActions';
import { autoTranslateToGujarati, autoTranslateToEnglish } from '@/lib/translateActions';
import { generateAutoBillNumber } from '@/lib/utils';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';

interface AddCustomerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCustomerCreated?: (customerId: string) => void;
  onFullCustomerCreated?: (customer: {
    id: string;
    name: string;
    nameGu?: string | null;
    phone: string;
    address?: string | null;
    addressGu?: string | null;
    gstNumber?: string | null;
    currentBalance: number;
    currentDue: number;
    currentCredit: number;
    totalBillsCount: number;
  }) => void;
}

export default function AddCustomerModal({
  isOpen,
  onClose,
  onCustomerCreated,
  onFullCustomerCreated,
}: AddCustomerModalProps) {
  const router = useRouter();
  const [name, setName] = useState('');
  const [nameGu, setNameGu] = useState('');
  const [phone, setPhone] = useState('');
  const [gstNumber, setGstNumber] = useState('');
  const [address, setAddress] = useState('');
  const [addressGu, setAddressGu] = useState('');
  const [notes, setNotes] = useState('');
  const [hasInitialDue, setHasInitialDue] = useState(false);
  const [initialDue, setInitialDue] = useState('');
  const [initialBillNumber, setInitialBillNumber] = useState(() => generateAutoBillNumber());

  const [isTranslatingNameGu, setIsTranslatingNameGu] = useState(false);
  const [isTranslatingNameEn, setIsTranslatingNameEn] = useState(false);
  const [isTranslatingAddrGu, setIsTranslatingAddrGu] = useState(false);
  const [isTranslatingAddrEn, setIsTranslatingAddrEn] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleAutoTranslateNameToGu = async () => {
    const clean = name.trim();
    if (!clean) {
      toast.error('Please enter customer name in English first.');
      return;
    }
    setIsTranslatingNameGu(true);
    try {
      const res = await autoTranslateToGujarati(clean, 'customer');
      if (res.success && res.translated) {
        setNameGu(res.translated);
        toast.success(`Gujarati name filled: ${res.translated}`);
      } else {
        toast.error(res.error || 'Could not auto-translate name.');
      }
    } catch {
      toast.error('Failed to auto-translate name.');
    } finally {
      setIsTranslatingNameGu(false);
    }
  };

  const handleAutoTranslateNameToEn = async () => {
    const clean = nameGu.trim();
    if (!clean) {
      toast.error('Please enter customer name in Gujarati first.');
      return;
    }
    setIsTranslatingNameEn(true);
    try {
      const res = await autoTranslateToEnglish(clean);
      if (res.success && res.translated) {
        setName(res.translated);
        toast.success(`English name filled: ${res.translated}`);
      } else {
        toast.error(res.error || 'Could not auto-translate name.');
      }
    } catch {
      toast.error('Failed to auto-translate name.');
    } finally {
      setIsTranslatingNameEn(false);
    }
  };

  const handleAutoTranslateAddressToGu = async () => {
    const clean = address.trim();
    if (!clean) {
      toast.error('Please enter address in English first.');
      return;
    }
    setIsTranslatingAddrGu(true);
    try {
      const res = await autoTranslateToGujarati(clean, 'address');
      if (res.success && res.translated) {
        setAddressGu(res.translated);
        toast.success(`Gujarati address filled: ${res.translated}`);
      } else {
        toast.error(res.error || 'Could not auto-translate address.');
      }
    } catch {
      toast.error('Failed to auto-translate address.');
    } finally {
      setIsTranslatingAddrGu(false);
    }
  };

  const handleAutoTranslateAddressToEn = async () => {
    const clean = addressGu.trim();
    if (!clean) {
      toast.error('Please enter address in Gujarati first.');
      return;
    }
    setIsTranslatingAddrEn(true);
    try {
      const res = await autoTranslateToEnglish(clean);
      if (res.success && res.translated) {
        setAddress(res.translated);
        toast.success(`English address filled: ${res.translated}`);
      } else {
        toast.error(res.error || 'Could not auto-translate address.');
      }
    } catch {
      toast.error('Failed to auto-translate address.');
    } finally {
      setIsTranslatingAddrEn(false);
    }
  };

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim() && !nameGu.trim()) {
      setError('Please enter customer name in English or Gujarati.');
      return;
    }

    const cleanPhone = phone.replace(/\D/g, '').trim();
    if (!/^\d{10}$/.test(cleanPhone)) {
      setError('Please enter a valid 10-digit phone number.');
      return;
    }

    setIsSubmitting(true);

    try {
      let resolvedName = name.trim();
      const resolvedNameGu = nameGu.trim();
      if (!resolvedName && resolvedNameGu) {
        try {
          const tRes = await autoTranslateToEnglish(resolvedNameGu);
          resolvedName = (tRes.success && tRes.translated?.trim()) ? tRes.translated.trim() : resolvedNameGu;
        } catch {
          resolvedName = resolvedNameGu;
        }
      }

      const cleanGst = gstNumber.trim().toUpperCase();

      const res = await createCustomer({
        name: resolvedName,
        nameGu: resolvedNameGu || undefined,
        phone: phone.trim(),
        address: address.trim() || undefined,
        addressGu: addressGu.trim() || undefined,
        gstNumber: cleanGst || undefined,
        notes: notes.trim() || undefined,
        initialDue: hasInitialDue && initialDue ? parseFloat(initialDue) : undefined,
        initialBillNumber: hasInitialDue && initialBillNumber.trim() ? initialBillNumber.trim() : undefined,
      });

      if (!res.success) {
        setError(res.error || 'Failed to create customer');
        setIsSubmitting(false);
        return;
      }

      // Reset form
      setName('');
      setNameGu('');
      setPhone('');
      setGstNumber('');
      setAddress('');
      setAddressGu('');
      setNotes('');
      setHasInitialDue(false);
      setInitialDue('');
      setInitialBillNumber(generateAutoBillNumber());
      setIsSubmitting(false);
      onClose();

      if (onFullCustomerCreated && res.customerId) {
        onFullCustomerCreated({
          id: res.customerId,
          name: resolvedName,
          nameGu: resolvedNameGu || null,
          phone: phone.trim(),
          address: address.trim() || null,
          addressGu: addressGu.trim() || null,
          gstNumber: cleanGst || null,
          currentBalance: hasInitialDue && initialDue ? parseFloat(initialDue) : 0,
          currentDue: hasInitialDue && initialDue ? parseFloat(initialDue) : 0,
          currentCredit: 0,
          totalBillsCount: hasInitialDue ? 1 : 0,
        });
      } else if (onCustomerCreated && res.customerId) {
        onCustomerCreated(res.customerId);
      } else if (res.customerId) {
        router.push(`/owner/customers/${res.customerId}`);
      } else {
        router.refresh();
      }
    } catch (err: any) {
      setError(err.message || 'An unexpected error occurred');
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="relative w-full max-w-2xl max-h-[92vh] rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden flex flex-col">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-5 py-3 border-b border-slate-100 bg-slate-50/80 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 bg-blue-50 text-blue-700 rounded-xl border border-blue-100">
              <UserPlus className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 leading-tight">Add New Customer</h3>
              <p className="text-[11px] text-slate-500">Create a customer profile for bills &amp; ledger</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Modal Body */}
        <form onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-3 overflow-y-auto flex-1">
          {error && (
            <div className="rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700 border border-red-200 font-medium">
              {error}
            </div>
          )}

          {/* Row 1: Customer Name (English & Gujarati — at least one required) */}
          <div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                    Name (English) <span className="text-red-500">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={handleAutoTranslateNameToEn}
                    disabled={isTranslatingNameEn || !nameGu.trim()}
                    className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  >
                    {isTranslatingNameEn ? <Loader2 className="w-2.5 h-2.5 animate-spin" /> : <Sparkles className="w-2.5 h-2.5" />}
                    <span>{isTranslatingNameEn ? '...' : 'From Guj'}</span>
                  </button>
                </div>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Ramesh Bhai / Shreeji Store"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs sm:text-sm text-slate-900 focus:bg-white focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100 transition-all font-medium"
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                    Name (ગુજરાતી) <span className="text-red-500">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={handleAutoTranslateNameToGu}
                    disabled={isTranslatingNameGu || !name.trim()}
                    className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  >
                    {isTranslatingNameGu ? <Loader2 className="w-2.5 h-2.5 animate-spin" /> : <Sparkles className="w-2.5 h-2.5" />}
                    <span>{isTranslatingNameGu ? '...' : 'Auto Translate'}</span>
                  </button>
                </div>
                <input
                  type="text"
                  value={nameGu}
                  onChange={(e) => setNameGu(e.target.value)}
                  placeholder="દા.ત. રમેશ ભાઈ / શ્રીજી સ્ટોર"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs sm:text-sm text-slate-900 focus:bg-white focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100 transition-all font-medium"
                />
              </div>
            </div>
            <p className="text-[10px] text-slate-500 mt-1">
              * Enter customer name in either English or Gujarati (at least one is required).
            </p>
          </div>

          {/* Row 2: Phone Number (Required) & Customer GSTIN (Optional) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                Phone Number <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  placeholder="e.g. 9876543210"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 pl-9 pr-3 py-2 text-xs sm:text-sm text-slate-900 focus:bg-white focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100 transition-all font-medium"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                Customer GSTIN (Optional)
              </label>
              <div className="relative">
                <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={gstNumber}
                  onChange={(e) => setGstNumber(e.target.value.toUpperCase())}
                  placeholder="e.g. 24XXXXX1234X1Z5"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 pl-9 pr-3 py-2 text-xs sm:text-sm text-slate-900 uppercase font-mono placeholder:font-sans placeholder:normal-case focus:bg-white focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100 transition-all font-semibold"
                />
              </div>
            </div>
          </div>

          {/* Row 3: Address (English & Gujarati side-by-side) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                  Address / Village (English)
                </label>
                <button
                  type="button"
                  onClick={handleAutoTranslateAddressToEn}
                  disabled={isTranslatingAddrEn || !addressGu.trim()}
                  className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  {isTranslatingAddrEn ? <Loader2 className="w-2.5 h-2.5 animate-spin" /> : <Sparkles className="w-2.5 h-2.5" />}
                  <span>{isTranslatingAddrEn ? '...' : 'From Guj'}</span>
                </button>
              </div>
              <div className="relative">
                <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="e.g. Main Bazar, Gondal"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 pl-9 pr-3 py-2 text-xs sm:text-sm text-slate-900 focus:bg-white focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100 transition-all"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                  Address (ગુજરાતી)
                </label>
                <button
                  type="button"
                  onClick={handleAutoTranslateAddressToGu}
                  disabled={isTranslatingAddrGu || !address.trim()}
                  className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  {isTranslatingAddrGu ? <Loader2 className="w-2.5 h-2.5 animate-spin" /> : <Sparkles className="w-2.5 h-2.5" />}
                  <span>{isTranslatingAddrGu ? '...' : 'Auto Translate'}</span>
                </button>
              </div>
              <div className="relative">
                <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={addressGu}
                  onChange={(e) => setAddressGu(e.target.value)}
                  placeholder="દા.ત. મેઇન બજાર, ગોંડલ"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 pl-9 pr-3 py-2 text-xs sm:text-sm text-slate-900 focus:bg-white focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100 transition-all"
                />
              </div>
            </div>
          </div>

          {/* Row 4: Notes / Reference (Optional) */}
          <div>
            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
              Notes / Reference (Optional)
            </label>
            <div className="relative">
              <FileText className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. wholesale merchant, contact preference"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 pl-9 pr-3 py-2 text-xs sm:text-sm text-slate-900 focus:bg-white focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100 transition-all"
              />
            </div>
          </div>

          {/* Row 5: Opening Due Balance Section */}
          <div className="pt-2 border-t border-slate-100">
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={hasInitialDue}
                onChange={(e) => setHasInitialDue(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
              />
              <span className="text-xs sm:text-sm font-semibold text-slate-800">
                Customer has existing pending due / opening balance
              </span>
            </label>

            {hasInitialDue && (
              <div className="mt-2.5 p-3 bg-red-50/70 rounded-xl border border-red-200/80 grid grid-cols-1 sm:grid-cols-2 gap-3 animate-in fade-in-50 duration-150">
                <div>
                  <label className="block text-[11px] font-semibold text-red-800 uppercase tracking-wider mb-1">
                    Opening Due Amount (₹) <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <IndianRupee className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-red-600" />
                    <input
                      type="number"
                      min="1"
                      step="0.01"
                      required={hasInitialDue}
                      value={initialDue}
                      onChange={(e) => setInitialDue(e.target.value)}
                      placeholder="e.g. 19000"
                      className="w-full rounded-xl border border-red-300 bg-white pl-9 pr-3 py-1.5 text-xs sm:text-sm font-bold text-slate-900 focus:border-red-600 focus:outline-none focus:ring-2 focus:ring-red-100 font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-red-800 uppercase tracking-wider mb-1">
                    Bill / Voucher Number (Optional)
                  </label>
                  <input
                    type="text"
                    value={initialBillNumber}
                    onChange={(e) => setInitialBillNumber(e.target.value)}
                    placeholder="e.g. BILL-101 or OPENING-DUE"
                    className="w-full rounded-xl border border-red-200 bg-white px-3 py-1.5 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100 font-mono"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Modal Actions */}
          <div className="pt-3 flex items-center justify-end gap-2.5 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors shadow-2xs cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex items-center gap-1.5 px-5 py-2 rounded-xl bg-blue-600 text-xs sm:text-sm font-semibold text-white hover:bg-blue-700 shadow-sm transition-all active:scale-98 disabled:opacity-50 cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  Create Customer
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
