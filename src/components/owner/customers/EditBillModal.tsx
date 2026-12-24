'use client';

import { useState, useRef } from 'react';
import { X, Edit2, IndianRupee, FileText, Loader2, CheckCircle2, Clock, Camera, Upload, Trash2 } from 'lucide-react';
import { updateBill } from '@/lib/customerActions';
import { generateAutoBillNumber } from '@/lib/utils';
import { parseBillSettlement, cleanSettlementFromNotes } from '@/lib/ledgerUtils';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import { compressImageFileToDataUrl } from '@/lib/imageCompress';
import { toast } from 'sonner';

const CameraCaptureModal = dynamic(() => import('@/components/owner/CameraCaptureModal'), {
  ssr: false,
});

interface EditBillModalProps {
  isOpen: boolean;
  onClose: () => void;
  bill: {
    id: string;
    billNumber: string;
    totalAmount: number;
    settledAmount?: number | null;
    settledAt?: string | Date | null;
    billDate: string | Date;
    notes: string | null;
    attachmentUrl?: string | null;
    status?: 'PENDING' | 'PARTIAL' | 'PAID' | 'OVERPAID';
    paidAmount?: number;
    remainingDue?: number;
  };
  customerName?: string;
}

export default function EditBillModal({
  isOpen,
  onClose,
  bill,
  customerName,
}: EditBillModalProps) {
  const router = useRouter();

  const d = new Date(bill.billDate);
  const defaultDateTime = !isNaN(d.getTime())
    ? new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
    : '';

  // Extract initial settled amount if bill was settled or partially settled using centralized parser
  const parsedSettlement = parseBillSettlement(bill.notes, bill.totalAmount, bill.status || 'PENDING', bill.billDate);
  let initialSettledAmount = bill.totalAmount;

  if (bill.settledAmount !== undefined && bill.settledAmount !== null && bill.settledAmount > 0) {
    initialSettledAmount = bill.settledAmount;
  } else if (bill.paidAmount !== undefined && bill.paidAmount > 0) {
    initialSettledAmount = bill.paidAmount;
  } else if (parsedSettlement.settledAmount !== null && parsedSettlement.settledAmount > 0) {
    initialSettledAmount = parsedSettlement.settledAmount;
  }

  const cleanUserNotes = cleanSettlementFromNotes(bill.notes);

  const isInitiallySettled =
    bill.status === 'PAID' ||
    (bill.settledAmount !== undefined && bill.settledAmount !== null && bill.settledAmount > 0) ||
    Boolean(bill.notes && bill.notes.includes('Bill settled')) ||
    Boolean(bill.notes && bill.notes.includes('[SETTLED:')) ||
    (bill.paidAmount !== undefined && bill.paidAmount > 0);

  const [billNumber, setBillNumber] = useState(bill.billNumber);
  const [totalAmount, setTotalAmount] = useState(bill.totalAmount.toString());
  const [isSettled, setIsSettled] = useState<boolean>(Boolean(isInitiallySettled));
  const [settledAmount, setSettledAmount] = useState<string>(
    isInitiallySettled ? initialSettledAmount.toString() : bill.totalAmount.toString()
  );
  const [billDateTime, setBillDateTime] = useState(defaultDateTime);
  const [notes, setNotes] = useState(cleanUserNotes);
  const [attachmentDataUrl, setAttachmentDataUrl] = useState<string>('');
  const [existingAttachmentUrl, setExistingAttachmentUrl] = useState<string>(bill.attachmentUrl || '');
  const [removeAttachment, setRemoveAttachment] = useState(false);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const parsedTotalAmount = parseFloat(totalAmount) || 0;
  const parsedSettledAmount = parseFloat(settledAmount) || 0;

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!parsedTotalAmount || parsedTotalAmount <= 0) {
      setError('Please enter a valid bill amount greater than 0');
      return;
    }

    if (isSettled && parsedSettledAmount < 0) {
      setError('Settled amount cannot be negative');
      return;
    }

    setIsSubmitting(true);

    try {
      const res = await updateBill({
        billId: bill.id,
        billNumber: billNumber.trim() || undefined,
        totalAmount: parsedTotalAmount,
        settledAmount: isSettled ? parsedSettledAmount : undefined,
        billDate: billDateTime ? new Date(billDateTime).toISOString() : undefined,
        notes: notes.trim(),
        attachmentDataUrl: attachmentDataUrl || undefined,
        removeAttachment: removeAttachment || undefined,
      });

      if (!res.success) {
        setError(res.error || 'Failed to update bill');
        setIsSubmitting(false);
        return;
      }

      setIsSubmitting(false);
      onClose();
      router.refresh();
    } catch (err: any) {
      setError(err.message || 'An unexpected error occurred');
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="relative w-full max-w-lg rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/80">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-50 text-blue-700 rounded-xl border border-blue-100">
              <Edit2 className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900 leading-tight">Edit Bill Details</h3>
              <p className="text-xs text-slate-500">
                {isInitiallySettled ? 'Edit settled bill amount and settled credit amount' : 'Modify invoice amount, date, or notes'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleUpdate} className="flex-1 overflow-y-auto p-6 space-y-4">
          {error && (
            <div className="rounded-xl bg-red-50 p-3.5 text-xs text-red-700 border border-red-200 font-medium">
              {error}
            </div>
          )}

          {/* Dual Amount Edit Section for Settled Bill */}
          {isInitiallySettled ? (
            <div className="space-y-3 p-4 rounded-2xl bg-slate-50 border border-slate-200">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Settled Bill Amounts
                </span>
                <span className="text-[10px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full border border-emerald-200">
                  Settled Invoice
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* 1. Bill Amount (Debit) */}
                <div>
                  <label className="block text-xs font-bold text-red-700 uppercase tracking-wider mb-1.5">
                    1. Bill Amount (Debit ₹) <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <IndianRupee className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-red-600" />
                    <input
                      type="number"
                      min="1"
                      step="0.01"
                      required
                      value={totalAmount}
                      onChange={(e) => setTotalAmount(e.target.value)}
                      className="w-full rounded-xl border border-red-200 bg-white pl-9 pr-3 py-2 text-base font-bold text-red-600 focus:bg-white focus:border-red-600 focus:outline-none focus:ring-2 focus:ring-red-100 transition-all font-mono shadow-2xs"
                    />
                  </div>
                </div>

                {/* 2. Settled Amount (Credit) */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-bold text-emerald-800 uppercase tracking-wider">
                      2. Settled (Credit ₹) <span className="text-emerald-600">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setSettledAmount(totalAmount)}
                      className="text-[10px] font-bold text-emerald-700 hover:underline cursor-pointer"
                    >
                      Match Bill
                    </button>
                  </div>
                  <div className="relative">
                    <IndianRupee className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-emerald-700" />
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      required
                      value={settledAmount}
                      onChange={(e) => setSettledAmount(e.target.value)}
                      className="w-full rounded-xl border border-emerald-300 bg-white pl-9 pr-3 py-2 text-base font-bold text-emerald-800 focus:bg-white focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100 transition-all font-mono shadow-2xs"
                    />
                  </div>
                </div>
              </div>

              {/* Dynamic Status Preview Banner */}
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-white border border-slate-200 text-xs">
                <span className="font-semibold text-slate-500">Resulting Balance:</span>
                <span className={`font-mono font-bold px-2.5 py-0.5 rounded-md text-xs ${
                  parsedSettledAmount > parsedTotalAmount && parsedTotalAmount > 0
                    ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                    : parsedSettledAmount === parsedTotalAmount && parsedTotalAmount > 0
                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                    : parsedSettledAmount > 0
                    ? 'bg-blue-100 text-blue-800 border border-blue-200'
                    : 'bg-red-100 text-red-700 border border-red-200'
                }`}>
                  {parsedSettledAmount > parsedTotalAmount && parsedTotalAmount > 0
                    ? `✓ Overpaid (+₹${(parsedSettledAmount - parsedTotalAmount).toLocaleString('en-IN')} Surplus Credit)`
                    : parsedSettledAmount === parsedTotalAmount && parsedTotalAmount > 0
                    ? '✓ Fully Settled (₹0 Due)'
                    : parsedSettledAmount > 0
                    ? `Partially Paid (Remaining Due: ₹${(parsedTotalAmount - parsedSettledAmount).toLocaleString('en-IN')})`
                    : `Unsettled (Due: ₹${parsedTotalAmount.toLocaleString('en-IN')})`}
                </span>
              </div>
            </div>
          ) : (
            /* Single Amount for Pending Bill */
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                Bill Total Amount (₹) <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <IndianRupee className="absolute left-3.5 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-500" />
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  required
                  value={totalAmount}
                  onChange={(e) => setTotalAmount(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 pl-11 pr-4 py-2.5 text-lg font-bold text-slate-900 focus:bg-white focus:border-blue-600 focus:outline-none focus:ring-3 focus:ring-blue-100 transition-all"
                />
              </div>
            </div>
          )}

          {/* Date & Time Picker */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
              Bill Date & Time <span className="text-red-500">*</span>
            </label>
            <input
              type="datetime-local"
              required
              value={billDateTime}
              onChange={(e) => setBillDateTime(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-base sm:text-sm font-medium text-slate-900 focus:bg-white focus:border-blue-600 focus:outline-none focus:ring-3 focus:ring-blue-100 transition-all"
            />
          </div>

          {/* Bill Name / Number */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
                Bill Name / Number
              </label>
              <button
                type="button"
                onClick={() => {
                  setBillNumber(generateAutoBillNumber(billDateTime ? new Date(billDateTime) : new Date()));
                }}
                className="text-[11px] font-semibold text-blue-700 hover:underline cursor-pointer"
              >
                Auto-generate
              </button>
            </div>
            <input
              type="text"
              required
              value={billNumber}
              onChange={(e) => setBillNumber(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-base sm:text-sm text-slate-900 focus:bg-white focus:border-blue-600 focus:outline-none focus:ring-3 focus:ring-blue-100 transition-all font-medium font-mono"
            />
          </div>

          {/* Notes / Particulars */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
              Particulars / Notes
            </label>
            <div className="relative">
              <FileText className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. 5 Bags Sopari, 2 Boxes Pan Masala"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 pl-10 pr-3.5 py-2 text-base sm:text-sm text-slate-900 focus:bg-white focus:border-blue-600 focus:outline-none focus:ring-3 focus:ring-blue-100 transition-all"
              />
            </div>
          </div>

          {/* Bill Photo / Attachment */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
              Bill Photo <span className="text-slate-400 font-normal">(Optional)</span>
            </label>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                try {
                  const dataUrl = await compressImageFileToDataUrl(file);
                  setAttachmentDataUrl(dataUrl);
                  setRemoveAttachment(false);
                } catch {
                  toast.error('Failed to read image');
                }
                e.target.value = '';
              }}
            />
            {attachmentDataUrl || (!removeAttachment && existingAttachmentUrl) ? (
              <div className="flex items-center gap-3 p-2.5 rounded-xl border border-slate-200 bg-slate-50">
                <img
                  src={attachmentDataUrl || existingAttachmentUrl}
                  alt="Bill attachment"
                  className="h-14 w-14 rounded-lg object-cover border border-slate-200 bg-white shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-bold text-slate-800 truncate">
                    {attachmentDataUrl ? 'New photo ready to upload' : 'Current bill photo'}
                  </p>
                  <div className="flex items-center gap-2 mt-1.5">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="text-[11px] font-semibold text-blue-700 hover:underline cursor-pointer"
                    >
                      Replace
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAttachmentDataUrl('');
                        setRemoveAttachment(true);
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-600 hover:underline cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                      Remove
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsCameraOpen(true)}
                  className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer transition-colors"
                >
                  <Camera className="h-3.5 w-3.5 text-slate-500" />
                  Take Photo
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer transition-colors"
                >
                  <Upload className="h-3.5 w-3.5 text-slate-500" />
                  Upload Photo
                </button>
              </div>
            )}
          </div>

          {/* Modal Actions */}
          <div className="pt-4 flex items-center justify-end gap-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || parsedTotalAmount <= 0}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-700 text-sm font-semibold text-white hover:bg-blue-800 shadow-sm transition-all disabled:opacity-50 cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  Save Changes
                </>
              )}
            </button>
          </div>
        </form>
      </div>
      {isCameraOpen && (
        <CameraCaptureModal
          isOpen={isCameraOpen}
          onClose={() => setIsCameraOpen(false)}
          onCapture={(dataUrl) => {
            setAttachmentDataUrl(dataUrl);
            setRemoveAttachment(false);
            setIsCameraOpen(false);
          }}
        />
      )}
    </div>
  );
}
