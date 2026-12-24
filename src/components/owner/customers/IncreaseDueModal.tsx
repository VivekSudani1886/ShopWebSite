'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import { X, PlusCircle, IndianRupee, FileText, Loader2, Calendar, Clock, Hash, Check, Camera, Upload, Trash2 } from 'lucide-react';
import { createBill, updateBill } from '@/lib/customerActions';
import { cleanSettlementFromNotes } from '@/lib/ledgerUtils';
import { formatDateTime } from '@/lib/dateFormat';
import { generateAutoInvoiceNumber } from '@/lib/utils';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import dynamic from 'next/dynamic';
import { compressImageFileToDataUrl } from '@/lib/imageCompress';

const CameraCaptureModal = dynamic(() => import('@/components/owner/CameraCaptureModal'), {
  ssr: false,
});

interface IncreaseDueModalProps {
  isOpen: boolean;
  onClose: () => void;
  customerId: string;
  customerName: string;
  currentTotalDue: number;
  editBill?: {
    id: string;
    billNumber: string;
    totalAmount: number;
    billDate: string | Date;
    notes: string | null;
    attachmentUrl?: string | null;
  } | null;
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

export default function IncreaseDueModal({
  isOpen,
  onClose,
  customerId,
  customerName,
  currentTotalDue,
  editBill = null,
}: IncreaseDueModalProps) {
  const router = useRouter();
  const isEditMode = Boolean(editBill);

  const [dateMode, setDateMode] = useState<'current' | 'custom'>('current');
  const [currentTimestamp, setCurrentTimestamp] = useState<Date>(() => new Date());
  const [customDateTime, setCustomDateTime] = useState<string>(() => toLocalDatetimeInput());

  const [totalAmount, setTotalAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [attachmentDataUrl, setAttachmentDataUrl] = useState<string>('');
  const [existingAttachmentUrl, setExistingAttachmentUrl] = useState<string>('');
  const [removeAttachment, setRemoveAttachment] = useState(false);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const isSubmittingRef = useRef(false);
  const [error, setError] = useState<string | null>(null);

  // Initialize fields whenever modal opens (Add vs Edit mode)
  useEffect(() => {
    if (isOpen) {
      if (editBill) {
        const billDt = new Date(editBill.billDate);
        const validDt = !isNaN(billDt.getTime()) ? billDt : new Date();
        setCurrentTimestamp(validDt);
        setDateMode('custom');
        setCustomDateTime(toLocalDatetimeInput(validDt));
        setTotalAmount(String(editBill.totalAmount));
        setNotes(cleanSettlementFromNotes(editBill.notes));
        setAttachmentDataUrl('');
        setExistingAttachmentUrl(editBill.attachmentUrl || '');
        setRemoveAttachment(false);
        setError(null);
      } else {
        const now = new Date();
        setCurrentTimestamp(now);
        setDateMode('current');
        setCustomDateTime(toLocalDatetimeInput(now));
        setTotalAmount('');
        setNotes('');
        setAttachmentDataUrl('');
        setExistingAttachmentUrl('');
        setRemoveAttachment(false);
        setError(null);
      }
    }
  }, [isOpen, editBill]);

  // Compute active effective date based on selected mode
  const effectiveDate = useMemo(() => {
    if (dateMode === 'custom' && customDateTime) {
      const parsed = new Date(customDateTime);
      if (!isNaN(parsed.getTime())) return parsed;
    }
    return currentTimestamp;
  }, [dateMode, customDateTime, currentTimestamp]);

  const billNumber = isEditMode && editBill ? editBill.billNumber : generateAutoInvoiceNumber(effectiveDate);
  const formattedDateTime = formatDateTime(effectiveDate);

  const parsedAmount = parseFloat(totalAmount) || 0;

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingRef.current) return;
    setError(null);

    if (!parsedAmount || parsedAmount <= 0) {
      setError('Please enter a valid amount greater than 0');
      return;
    }

    const submitDate = dateMode === 'current'
      ? new Date()
      : (customDateTime ? new Date(customDateTime) : new Date());

    if (isNaN(submitDate.getTime())) {
      setError('Please enter a valid date and time');
      return;
    }

    isSubmittingRef.current = true;
    setIsSubmitting(true);

    try {
      if (isEditMode && editBill) {
        const res = await updateBill({
          billId: editBill.id,
          billNumber: editBill.billNumber,
          totalAmount: parsedAmount,
          billDate: submitDate.toISOString(),
          notes: notes.trim(),
          attachmentDataUrl: attachmentDataUrl || undefined,
          removeAttachment: removeAttachment || undefined,
        });

        if (!res.success) {
          setError(res.error || 'Failed to update bill');
          isSubmittingRef.current = false;
          setIsSubmitting(false);
          return;
        }

        toast.success(`Bill updated to ₹${parsedAmount.toLocaleString('en-IN')}`);
        router.refresh();
        window.location.reload();
        return;
      }

      const finalBillNumber = generateAutoInvoiceNumber(submitDate);

      const res = await createBill({
        customerId,
        billNumber: finalBillNumber,
        totalAmount: parsedAmount,
        billDate: submitDate.toISOString(),
        notes: notes.trim() || undefined,
        attachmentDataUrl: attachmentDataUrl || undefined,
        entryKind: 'INVOICE',
      });

      if (!res.success) {
        setError(res.error || 'Failed to add bill');
        isSubmittingRef.current = false;
        setIsSubmitting(false);
        return;
      }

      setTotalAmount('');
      setNotes('');
      toast.success(`Bill of ₹${parsedAmount.toLocaleString('en-IN')} added successfully`);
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
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-slate-100 bg-red-50/60">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-red-100 text-red-700 rounded-xl border border-red-200">
              <PlusCircle className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-slate-900 leading-tight">
                {isEditMode ? 'Edit Bill / Invoice' : 'Add Bill / Invoice'}
              </h3>
              <p className="text-xs text-red-700 font-medium">
                {isEditMode ? `Editing bill for ${customerName}` : `Adding due for ${customerName}`}
              </p>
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
                Bill Date & Time Option
              </label>
              <span className="text-[11px] font-bold text-red-600 bg-red-50 px-2 py-0.5 rounded-md border border-red-100">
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
                    ? 'bg-white text-red-700 shadow-xs border border-slate-200/80'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Clock className="h-3.5 w-3.5 text-red-600" />
                <span>Current Date & Time</span>
              </button>
              <button
                type="button"
                onClick={() => setDateMode('custom')}
                className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  dateMode === 'custom'
                    ? 'bg-white text-red-700 shadow-xs border border-slate-200/80'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Calendar className="h-3.5 w-3.5 text-red-600" />
                <span>Custom Date</span>
              </button>
            </div>

            {/* Custom Date Input (Shown when custom is selected) */}
            {dateMode === 'custom' ? (
              <div className="p-3 rounded-xl bg-red-50/40 border border-red-200 space-y-1.5 animate-in fade-in duration-150">
                <div className="flex items-center justify-between text-xs text-red-900 font-semibold">
                  <span className="flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-red-600" />
                    <span>Select Custom Bill Date & Time</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setCustomDateTime(toLocalDatetimeInput(new Date()))}
                    className="text-[11px] text-red-700 underline font-semibold hover:text-red-900 cursor-pointer"
                  >
                    Reset to now
                  </button>
                </div>
                <input
                  type="datetime-local"
                  required
                  value={customDateTime}
                  onChange={(e) => setCustomDateTime(e.target.value)}
                  className="w-full rounded-lg border border-red-300 bg-white px-3 py-2 text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-400 font-mono shadow-2xs"
                />
              </div>
            ) : null}

            {/* Date & Time and Generated Bill Number Card */}
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-500 flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-slate-400" />
                  <span>Effective Bill Date & Time:</span>
                </span>
                <span className="font-bold text-slate-800 font-mono">
                  {formattedDateTime}
                </span>
              </div>

              <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-200/70">
                <span className="font-semibold text-slate-500 flex items-center gap-1.5">
                  <Hash className="h-3.5 w-3.5 text-slate-400" />
                  <span>Bill Number:</span>
                </span>
                <span className="font-bold text-blue-700 font-mono text-[11px] truncate max-w-[200px]" title={billNumber}>
                  {billNumber}
                </span>
              </div>
            </div>
          </div>

          {/* Amount to add */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
              Enter Amount (₹) <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <IndianRupee className="absolute left-3.5 top-1/2 -translate-y-1/2 h-5 w-5 text-red-600" />
              <input
                type="number"
                min="1"
                step="0.01"
                required
                value={totalAmount}
                onChange={(e) => setTotalAmount(e.target.value)}
                placeholder="e.g. 5000"
                className="w-full rounded-xl border-2 border-red-200 bg-red-50/20 pl-11 pr-4 py-3 text-2xl font-extrabold text-slate-900 focus:bg-white focus:border-red-600 focus:outline-none focus:ring-2 focus:ring-red-100 transition-all font-mono"
              />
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
                placeholder="e.g. 5 Bags Sopari, 2 Box Masala"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 pl-10 pr-3.5 py-2.5 text-xs sm:text-sm text-slate-900 focus:bg-white focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100 transition-all"
              />
            </div>
          </div>

          {/* Bill / Invoice Photo (Optional) */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
              Bill Photo <span className="text-slate-400 text-[11px] font-normal">(Optional)</span>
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
                  const compressed = await compressImageFileToDataUrl(file);
                  setAttachmentDataUrl(compressed);
                  setRemoveAttachment(false);
                } catch {
                  toast.error('Failed to process image');
                }
                if (fileInputRef.current) fileInputRef.current.value = '';
              }}
            />

            {attachmentDataUrl || (!removeAttachment && existingAttachmentUrl) ? (
              <div className="flex items-center gap-3 p-2.5 rounded-xl border border-slate-200 bg-slate-50">
                <img
                  src={attachmentDataUrl || existingAttachmentUrl}
                  alt="Bill preview"
                  className="h-14 w-14 rounded-lg object-cover border border-slate-200 shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-bold text-slate-800">
                    {attachmentDataUrl ? 'New bill photo attached' : 'Bill photo attached'}
                  </p>
                  <p className="text-[11px] text-slate-500">Will be saved &amp; downloadable directly</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setAttachmentDataUrl('');
                    setRemoveAttachment(true);
                  }}
                  className="p-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100 cursor-pointer shrink-0"
                  title="Remove photo"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setIsCameraOpen(true)}
                  className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl border border-blue-200 bg-blue-50/70 hover:bg-blue-100 text-xs font-bold text-blue-700 cursor-pointer"
                >
                  <Camera className="h-3.5 w-3.5 shrink-0" />
                  <span>Take Photo</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5 shrink-0" />
                  <span>Upload Image</span>
                </button>
              </div>
            )}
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
              className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-red-600 text-xs sm:text-sm font-semibold text-white hover:bg-red-700 shadow-sm transition-all active:scale-98 disabled:opacity-50 cursor-pointer flex-1 sm:flex-none"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {isEditMode ? 'Saving...' : 'Adding Bill...'}
                </>
              ) : (
                <>
                  <PlusCircle className="h-4 w-4" />
                  {isEditMode ? 'Save Changes' : 'Add Bill'} {parsedAmount > 0 ? `(₹${parsedAmount.toLocaleString('en-IN')})` : ''}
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
          onCapture={(url) => {
            setAttachmentDataUrl(url);
            setRemoveAttachment(false);
            setIsCameraOpen(false);
          }}
        />
      )}
    </div>
  );
}

