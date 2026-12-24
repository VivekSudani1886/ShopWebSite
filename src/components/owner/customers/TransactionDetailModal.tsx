'use client';

import { useState } from 'react';
import { 
  X, 
  Calendar, 
  Hash, 
  FileText, 
  IndianRupee, 
  CheckCircle2, 
  AlertCircle, 
  Clock, 
  Edit2, 
  Trash2, 
  Copy, 
  Check, 
  User, 
  CreditCard,
  ArrowUpRight,
  ArrowDownLeft,
  Loader2,
  Download,
  Columns2
} from 'lucide-react';
import { StatementRow, BillItem, PaymentItem } from './CustomerLedgerView';
import DirectTickButton from './DirectTickButton';
import { buildInvoicePayload } from '@/lib/invoicePayloadBuilder';
import InvoiceDownloadModal from '@/components/common/InvoiceDownloadModal';

interface TransactionDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  row: StatementRow | null;
  customerName: string;
  customer?: {
    name: string;
    nameGu?: string | null;
    phone?: string | null;
    address?: string | null;
    addressGu?: string | null;
  };
  onEditBill: (bill: BillItem) => void;
  onEditPayment: (payment: PaymentItem) => void;
  onDeleteBill: (billId: string, billNumber: string) => void;
  onDeletePayment: (paymentId: string) => void;
}

export default function TransactionDetailModal({
  isOpen,
  onClose,
  row,
  customerName,
  customer,
  onEditBill,
  onEditPayment,
  onDeleteBill,
  onDeletePayment,
}: TransactionDetailModalProps) {
  const [copied, setCopied] = useState(false);
  const [showDownloadMenu, setShowDownloadMenu] = useState(false);

  if (!isOpen || !row) return null;

  const isBill = row.type === 'BILL';

  // Format Bill Date and Transaction Date strictly in Indian Standard Time (Asia/Kolkata +05:30)
  const formattedBillDateTime = new Date(row.date).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });

  const formattedTxnDateTime = new Date(row.transactionDate).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });

  const formattedSettledDateTime = row.settledAtDate
    ? new Date(row.settledAtDate).toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        weekday: 'short',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      })
    : null;

  const formattedUpdatedDateTime = row.updatedAtDate
    ? new Date(row.updatedAtDate).toLocaleString('en-IN', {
        weekday: 'short',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      })
    : null;

  const hasCustomDate = Math.abs(new Date(row.date).getTime() - new Date(row.transactionDate).getTime()) > 60000;

  const handleCopyRef = () => {
    navigator.clipboard.writeText(row.refNumber);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const invoiceData =
    row && row.billObj
      ? buildInvoicePayload(row.billObj, customer || { name: customerName }, {
          settledAt: row.settledAtDate,
          notes: row.notes,
        })
      : null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="relative w-full max-w-lg rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh] animate-in slide-in-from-bottom-4 sm:slide-in-from-bottom-0 duration-200">
        {/* Modal Header */}
        <div className={`flex items-center justify-between px-5 sm:px-6 py-4 border-b ${
          isBill ? 'bg-red-50/70 border-red-100' : 'bg-emerald-50/70 border-emerald-100'
        }`}>
          <div className="flex items-center gap-2.5">
            <div className={`p-2 rounded-xl border ${
              isBill ? 'bg-red-100 text-red-700 border-red-200' : 'bg-emerald-100 text-emerald-800 border-emerald-200'
            }`}>
              {isBill ? <ArrowUpRight className="h-5 w-5" /> : <ArrowDownLeft className="h-5 w-5" />}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className={`text-xs font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-md ${
                  isBill ? 'bg-red-600 text-white' : 'bg-emerald-700 text-white'
                }`}>
                  {isBill ? 'BILL DETAILS' : 'PAYMENT RECEIPT'}
                </span>
                {isBill ? (
                  row.billStatus === 'OVERPAID' ? (
                    <span className="text-[11px] font-bold text-emerald-900 bg-emerald-100 px-2 py-0.5 rounded-md border border-emerald-300">
                      PAID (+₹{(row.credit - row.debit).toLocaleString('en-IN')} Cr)
                    </span>
                  ) : row.billStatus === 'PAID' || row.remainingDue === 0 ? (
                    <span className="text-[11px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-md">
                      PAID
                    </span>
                  ) : row.billStatus === 'PARTIAL' ? (
                    <span className="text-[11px] font-bold text-blue-800 bg-blue-100 px-2 py-0.5 rounded-md">
                      PARTIAL (₹{(row.remainingDue || 0).toLocaleString('en-IN')} Due)
                    </span>
                  ) : (
                    <span className="text-[11px] font-bold text-red-700 bg-red-100 px-2 py-0.5 rounded-md">
                      PENDING DUE
                    </span>
                  )
                ) : (
                  <span className="text-[11px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-md">
                    RECORDED
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 font-medium mt-0.5">Customer: <span className="text-slate-900 font-bold">{customerName}</span></p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="rounded-xl p-2 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
          {/* Main Hero Amount Card */}
          <div className={`p-4 rounded-2xl border text-center space-y-1 ${
            isBill ? 'bg-red-50/50 border-red-200' : 'bg-emerald-50/50 border-emerald-200'
          }`}>
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
              {isBill ? 'Total Bill / Invoice Amount' : 'Payment Amount Received'}
            </p>
            <p className={`text-3xl sm:text-4xl font-extrabold font-mono ${
              isBill ? 'text-red-600' : 'text-emerald-700'
            }`}>
              {isBill ? `+ ₹${row.debit.toLocaleString('en-IN')}` : `− ₹${row.credit.toLocaleString('en-IN')}`}
            </p>
            <div className="pt-2 flex items-center justify-center gap-1.5 text-xs text-slate-600 font-medium">
              <span>Customer Balance after this:</span>
              <span className={`font-bold font-mono px-2 py-0.5 rounded-md ${
                row.runningBalance > 0
                  ? 'text-red-700 bg-red-100/70'
                  : row.runningBalance < 0
                  ? 'text-emerald-800 bg-emerald-100/70'
                  : 'text-slate-700 bg-slate-100'
              }`}>
                {row.runningBalance > 0
                  ? `₹${row.runningBalance.toLocaleString('en-IN')} Due`
                  : row.runningBalance < 0
                  ? `₹${Math.abs(row.runningBalance).toLocaleString('en-IN')} Credit`
                  : '₹0 Settled'}
              </span>
            </div>
          </div>

          {/* Details Specification Grid */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 space-y-3">
            {/* Bill / Reference Number */}
            <div className="flex items-center justify-between gap-2 text-xs border-b border-slate-200/70 pb-2.5">
              <span className="font-semibold text-slate-500 flex items-center gap-1.5">
                <Hash className="h-3.5 w-3.5 text-slate-400" />
                <span>{isBill ? 'Bill Number' : 'Reference Number'}</span>
              </span>
              <div className="flex items-center gap-1.5">
                <span className="font-mono font-bold text-slate-900 text-xs sm:text-sm break-all">
                  {row.refNumber}
                </span>
                <button
                  type="button"
                  onClick={handleCopyRef}
                  title="Copy Reference Number"
                  className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-200 transition-colors cursor-pointer"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>

            {/* Bill / Invoice Date & Time */}
            <div className="flex items-center justify-between gap-2 text-xs border-b border-slate-200/70 pb-2.5">
              <span className="font-semibold text-slate-500 flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-slate-400" />
                <span>{isBill ? 'Bill Date & Time' : 'Payment Date & Time'}</span>
              </span>
              <span className="font-bold text-slate-900 text-right font-mono">
                {formattedBillDateTime}
              </span>
            </div>

            {/* Transaction Date & Time (System Entry) */}
            <div className="flex items-center justify-between gap-2 text-xs border-b border-slate-200/70 pb-2.5">
              <span className="font-semibold text-slate-500 flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-slate-400" />
                <span>Transaction Date & Time (System Entry)</span>
              </span>
              <span className="font-semibold text-slate-700 text-right font-mono">
                {formattedTxnDateTime}
              </span>
            </div>

            {/* Settled / Partial Settled On */}
            <div className="flex items-center justify-between gap-2 text-xs border-b border-slate-200/70 pb-2.5">
              <span className="font-semibold text-emerald-800 flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                <span>Settled / Partial Settled On</span>
              </span>
              <span className={`text-right font-mono ${formattedSettledDateTime ? 'font-bold text-emerald-800' : 'text-slate-400 font-bold'}`}>
                {formattedSettledDateTime || '-'}
              </span>
            </div>

            {/* Updated On (Last Modified) */}
            <div className="flex items-center justify-between gap-2 text-xs border-b border-slate-200/70 pb-2.5">
              <span className="font-semibold text-slate-500 flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-slate-400" />
                <span>Updated On (Last Modified)</span>
              </span>
              <span className={`text-right font-mono ${formattedUpdatedDateTime ? 'font-semibold text-slate-700' : 'text-slate-400 font-bold'}`}>
                {formattedUpdatedDateTime || '-'}
              </span>
            </div>

            {/* Custom Date Alert if differed */}
            {hasCustomDate && (
              <div className="p-2 rounded-lg bg-blue-50 border border-blue-200 text-[11px] text-blue-800 flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                <span>Custom date applied for this {isBill ? 'bill' : 'payment'} (differs from system recording time).</span>
              </div>
            )}

            {/* Status Breakdown (For Bill) */}
            {isBill && (
              <>
                <div className="flex items-center justify-between gap-2 text-xs border-b border-slate-200/70 pb-2.5">
                  <span className="font-semibold text-slate-500 flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 text-slate-400" />
                    <span>Amount Paid Against Bill</span>
                  </span>
                  <span className="font-mono font-bold text-emerald-700">
                    ₹{(row.paidAmount || 0).toLocaleString('en-IN')}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 text-xs border-b border-slate-200/70 pb-2.5">
                  <span className="font-semibold text-slate-500 flex items-center gap-1.5">
                    <AlertCircle className="h-3.5 w-3.5 text-slate-400" />
                    <span>Remaining Due for this Bill</span>
                  </span>
                  <span className={`font-mono font-extrabold ${
                    (row.remainingDue || 0) > 0
                      ? 'text-red-600'
                      : row.credit > row.debit
                      ? 'text-emerald-800'
                      : 'text-emerald-700'
                  }`}>
                    {(row.remainingDue || 0) > 0
                      ? `₹${(row.remainingDue || 0).toLocaleString('en-IN')}`
                      : row.credit > row.debit
                      ? `₹0 (+₹${(row.credit - row.debit).toLocaleString('en-IN')} Surplus Credit)`
                      : '₹0 (Fully Paid)'}
                  </span>
                </div>
              </>
            )}

            {/* Note */}
            <div className="space-y-1 pt-0.5">
              <span className="font-semibold text-slate-500 text-xs flex items-center gap-1.5">
                <FileText className="h-3.5 w-3.5 text-slate-400" />
                <span>Note</span>
              </span>
              <div className="bg-white rounded-xl border border-slate-200 p-3 text-xs sm:text-sm text-slate-800 font-medium break-words">
                {row.notes ? row.notes : <span className="text-slate-400 italic">No notes provided</span>}
              </div>
            </div>
          </div>

          {/* If Bill has partial payments history, list them */}
          {isBill && (row.billObj?.payments && row.billObj.payments.length > 0) && (
            <div className="rounded-2xl border border-slate-200 p-3.5 bg-white space-y-2">
              <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Payment History for this Bill ({row.billObj.payments.length})
              </h4>
              <div className="divide-y divide-slate-100">
                {row.billObj.payments.map((p, idx) => (
                  <div key={p.id || idx} className="py-2 flex items-center justify-between text-xs">
                    <div className="text-slate-600">
                      <span className="font-semibold text-slate-900 font-mono">₹{p.amount.toLocaleString('en-IN')}</span>
                      <span className="text-[11px] text-slate-400 ml-2">
                        {new Date(p.paymentDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                      </span>
                    </div>
                    {p.notes && <span className="text-slate-500 truncate max-w-[140px]">{p.notes}</span>}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Modal Bottom Actions */}
        <div className="p-4 sm:p-5 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-2.5">
          <div className="flex-1">
            {isBill && row.remainingDue && row.remainingDue > 0 ? (
              <DirectTickButton
                billId={row.billId!}
                billNumber={row.refNumber}
                actualAmount={row.remainingDue}
                remainingDue={row.remainingDue}
                customerName={customerName}
                isCompact={false}
              />
            ) : (
              <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-xl inline-flex items-center gap-1">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Settled Transaction</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isBill && row.billObj && (
              <button
                type="button"
                onClick={() => setShowDownloadMenu(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-bold shadow-2xs hover:shadow-sm transition-all active:scale-95 cursor-pointer"
                title="Download & Print Invoice PDF"
              >
                <Download className="h-4 w-4 shrink-0" />
                <span>Download PDF</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                onClose();
                if (isBill && row.billObj) {
                  onEditBill(row.billObj);
                } else if (!isBill && row.paymentObj) {
                  onEditPayment(row.paymentObj);
                }
              }}
              className="inline-flex items-center gap-1 px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-100 transition-colors shadow-2xs cursor-pointer"
            >
              <Edit2 className="h-4 w-4 text-slate-500" />
              <span>Edit</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                if (isBill) {
                  onDeleteBill(row.billId!, row.refNumber);
                } else {
                  onDeletePayment(row.paymentId!);
                }
              }}
              className="p-2.5 rounded-xl border border-slate-300 bg-white text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors shadow-2xs cursor-pointer"
              title="Delete"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Reusable Download Variations Modal */}
        <InvoiceDownloadModal
          isOpen={showDownloadMenu && isBill && Boolean(row.billObj)}
          onClose={() => setShowDownloadMenu(false)}
          invoiceData={invoiceData}
          billNumber={row.refNumber}
          customerName={customer?.name || customerName}
        />
      </div>
    </div>
  );
}
