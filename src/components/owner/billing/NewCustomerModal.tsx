'use client';

import React, { useState, useMemo } from 'react';
import { X, UserPlus, Phone, Loader2, CheckCircle2, Sparkles, Building2, UserCheck, IndianRupee } from 'lucide-react';
import { createCustomer } from '@/lib/customerActions';
import { BillingCustomerItem } from '@/lib/billingActions';
import { autoTranslateToGujarati, autoTranslateToEnglish } from '@/lib/translateActions';
import { toast } from 'sonner';

export interface NewCreatedCustomerPayload {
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
}

interface NewCustomerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCustomerCreated: (customer: NewCreatedCustomerPayload) => void;
  existingCustomers?: BillingCustomerItem[];
  onSelectExistingCustomer?: (customer: BillingCustomerItem) => void;
}

/**
 * Compact 3-field Quick Customer Modal for Billing counter:
 * - Name (English) + From Guj button
 * - Name (ગુજરાતી) + Auto Translate button
 * - Phone Number (10 digits required)
 * - Optional GSTIN toggle checkbox
 */
export default function NewCustomerModal({
  isOpen,
  onClose,
  onCustomerCreated,
  existingCustomers = [],
  onSelectExistingCustomer,
}: NewCustomerModalProps) {
  const [name, setName] = useState('');
  const [nameGu, setNameGu] = useState('');
  const [phone, setPhone] = useState('');
  const [hasGst, setHasGst] = useState(false);
  const [gstNumber, setGstNumber] = useState('');
  const [hasOpeningDue, setHasOpeningDue] = useState(false);
  const [openingDueAmount, setOpeningDueAmount] = useState('');

  const [isTranslatingToGu, setIsTranslatingToGu] = useState(false);
  const [isTranslatingToEn, setIsTranslatingToEn] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const matchedExisting = useMemo(() => {
    const cleanPhone = phone.replace(/\D/g, '');
    if (cleanPhone.length !== 10) return null;
    return (
      existingCustomers.find(
        (c) => c.phone.replace(/\D/g, '').slice(-10) === cleanPhone
      ) || null
    );
  }, [phone, existingCustomers]);

  if (!isOpen) return null;

  const handleTranslateToGu = async () => {
    const clean = name.trim();
    if (!clean) {
      toast.error('Please enter customer name in English first.');
      return;
    }
    setIsTranslatingToGu(true);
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
      setIsTranslatingToGu(false);
    }
  };

  const handleTranslateToEn = async () => {
    const clean = nameGu.trim();
    if (!clean) {
      toast.error('Please enter customer name in Gujarati first.');
      return;
    }
    setIsTranslatingToEn(true);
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
      setIsTranslatingToEn(false);
    }
  };

  const handlePickExisting = () => {
    if (!matchedExisting || !onSelectExistingCustomer) return;
    onSelectExistingCustomer(matchedExisting);
    setName('');
    setNameGu('');
    setPhone('');
    setHasGst(false);
    setGstNumber('');
    setHasOpeningDue(false);
    setOpeningDueAmount('');
    setError(null);
    onClose();
    toast.success(`Selected existing customer: ${matchedExisting.name}`);
  };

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

    if (matchedExisting && onSelectExistingCustomer) {
      handlePickExisting();
      return;
    }

    const parsedOpeningDue = hasOpeningDue ? Number(openingDueAmount) : 0;
    if (hasOpeningDue && (!openingDueAmount.trim() || !Number.isFinite(parsedOpeningDue) || parsedOpeningDue <= 0)) {
      setError('Please enter a valid pending due amount greater than ₹0.');
      return;
    }

    setIsSubmitting(true);
    try {
      // Strictly never call translation API on submit: save exactly what owner entered
      const resolvedName = name.trim() || nameGu.trim();
      const resolvedNameGu = nameGu.trim() || undefined;
      const cleanGst = hasGst ? gstNumber.trim().toUpperCase() : '';

      const res = await createCustomer({
        name: resolvedName,
        nameGu: resolvedNameGu,
        phone: cleanPhone,
        gstNumber: cleanGst || undefined,
        initialDue: parsedOpeningDue > 0 ? parsedOpeningDue : undefined,
      });

      if (!res.success || !res.customerId) {
        setError(res.error || 'Failed to create customer.');
        setIsSubmitting(false);
        return;
      }

      const payload: NewCreatedCustomerPayload = {
        id: res.customerId,
        name: resolvedName,
        nameGu: resolvedNameGu || null,
        phone: cleanPhone,
        address: null,
        addressGu: null,
        gstNumber: cleanGst || null,
        currentBalance: parsedOpeningDue,
        currentDue: parsedOpeningDue,
        currentCredit: 0,
        totalBillsCount: parsedOpeningDue > 0 ? 1 : 0,
      };

      setName('');
      setNameGu('');
      setPhone('');
      setHasGst(false);
      setGstNumber('');
      setHasOpeningDue(false);
      setOpeningDueAmount('');
      setIsSubmitting(false);
      onClose();
      onCustomerCreated(payload);
      toast.success(
        parsedOpeningDue > 0
          ? `Customer added with ₹${parsedOpeningDue.toLocaleString('en-IN')} pending due!`
          : 'Customer added & selected!'
      );
    } catch (err: any) {
      setError(err?.message || 'An unexpected error occurred.');
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="fixed inset-0" onClick={onClose} />
      <div className="relative z-10 w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl bg-white shadow-2xl border border-slate-200">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 bg-slate-50/80">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 bg-blue-50 text-blue-700 rounded-xl border border-blue-100">
              <UserPlus className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900 leading-tight">
                Quick Add Customer
              </h3>
              <p className="text-[11px] text-slate-500">
                Enter English or Gujarati name &amp; 10-digit mobile
              </p>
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

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-4 space-y-3">
          {error && (
            <div className="rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700 border border-red-200 font-medium">
              {error}
            </div>
          )}

          {/* 1. Name (English) */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                Name (English) <span className="text-red-500">*</span>
              </label>
              <button
                type="button"
                onClick={handleTranslateToEn}
                disabled={isTranslatingToEn || !nameGu.trim()}
                className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                {isTranslatingToEn ? <Loader2 className="w-2.5 h-2.5 animate-spin" /> : <Sparkles className="w-2.5 h-2.5" />}
                <span>{isTranslatingToEn ? 'Translating...' : 'Translate Eng'}</span>
              </button>
            </div>
            <input
              type="text"
              autoComplete="off"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Ramesh Bhai / Shreeji Store"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs sm:text-sm text-slate-900 focus:bg-white focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100 transition-all font-medium"
            />
          </div>

          {/* 2. Name (Gujarati) */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                Name (ગુજરાતી) <span className="text-red-500">*</span>
              </label>
              <button
                type="button"
                onClick={handleTranslateToGu}
                disabled={isTranslatingToGu || !name.trim()}
                className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                {isTranslatingToGu ? <Loader2 className="w-2.5 h-2.5 animate-spin" /> : <Sparkles className="w-2.5 h-2.5" />}
                <span>{isTranslatingToGu ? 'Translating...' : 'Translate Guj'}</span>
              </button>
            </div>
            <input
              type="text"
              autoComplete="off"
              value={nameGu}
              onChange={(e) => setNameGu(e.target.value)}
              placeholder="દા.ત. રમેશ ભાઈ / શ્રીજી સ્ટોર"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs sm:text-sm text-slate-900 focus:bg-white focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100 transition-all font-medium"
            />
            <p className="text-[10px] text-slate-500 mt-1">
              * Any one name (English or Gujarati) is required.
            </p>
          </div>

          {/* 3. Phone Number */}
          <div>
            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
              Phone Number <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="tel"
                inputMode="numeric"
                autoComplete="off"
                maxLength={10}
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                placeholder="10-digit mobile number"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 pl-9 pr-3 py-2 text-xs sm:text-sm text-slate-900 focus:bg-white focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100 transition-all font-medium"
              />
            </div>

            {/* 1-Click Quick-Select if phone already exists */}
            {matchedExisting && onSelectExistingCustomer && (
              <div className="mt-2 p-2.5 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] font-extrabold text-amber-900 truncate">
                    Already exists: {matchedExisting.name}
                  </p>
                  <p className="text-[10px] text-amber-700 font-mono">{matchedExisting.phone}</p>
                </div>
                <button
                  type="button"
                  onClick={handlePickExisting}
                  className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <UserCheck className="w-3 h-3" />
                  <span>Select</span>
                </button>
              </div>
            )}
          </div>

          {/* 4. Optional GSTIN Checkbox */}
          <div className="pt-1 border-t border-slate-100 space-y-2">
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={hasGst}
                onChange={(e) => setHasGst(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
              />
              <span className="text-xs font-semibold text-slate-700">
                Add Customer GST Number (Optional)
              </span>
            </label>

            {hasGst && (
              <div className="relative animate-in fade-in-50 duration-150">
                <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={gstNumber}
                  onChange={(e) => setGstNumber(e.target.value.toUpperCase())}
                  placeholder="e.g. 24XXXXX1234X1Z5"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 pl-9 pr-3 py-2 text-xs sm:text-sm text-slate-900 uppercase font-mono placeholder:font-sans placeholder:normal-case focus:bg-white focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100 transition-all font-semibold"
                />
              </div>
            )}
          </div>

          {/* 5. Optional Previous Pending Due Checkbox */}
          <div className="pt-1 border-t border-slate-100 space-y-2">
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={hasOpeningDue}
                onChange={(e) => {
                  setHasOpeningDue(e.target.checked);
                  if (!e.target.checked) setOpeningDueAmount('');
                }}
                className="h-4 w-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500 cursor-pointer"
              />
              <span className="text-xs font-semibold text-slate-700">
                Has Previous Pending Due? (Optional)
              </span>
            </label>

            {hasOpeningDue && (
              <div className="space-y-1 animate-in fade-in-50 duration-150">
                <div className="relative">
                  <IndianRupee className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-rose-500" />
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0.01"
                    step="0.01"
                    value={openingDueAmount}
                    onChange={(e) => setOpeningDueAmount(e.target.value)}
                    placeholder="Enter pending due amount (e.g. 1500)"
                    className="w-full rounded-xl border border-rose-200 bg-rose-50/40 pl-9 pr-3 py-2 text-base sm:text-sm text-slate-900 focus:bg-white focus:border-rose-500 focus:outline-none focus:ring-2 focus:ring-rose-100 transition-all font-bold"
                  />
                </div>
                <p className="text-[10.5px] text-rose-700 font-medium">
                  This amount will be saved as opening due and added to the current bill&apos;s Previous Balance.
                </p>
              </div>
            )}
          </div>

          {/* Footer Actions */}
          <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 text-xs font-semibold text-white hover:bg-blue-700 shadow-sm transition-all active:scale-98 disabled:opacity-50 cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Create &amp; Select</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
