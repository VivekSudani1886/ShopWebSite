export interface LedgerBillLike {
  id: string;
  totalAmount: unknown;
  settledAmount?: unknown;
  status: string;
  isActive?: boolean;
  notes?: string | null;
}

export interface LedgerPaymentLike {
  id?: string;
  billId?: string | null;
  amount: unknown;
  isActive?: boolean;
  notes?: string | null;
}

export function extractExplicitBillSettledAmount(bill: {
  totalAmount: unknown;
  settledAmount?: unknown;
  notes?: string | null;
}): number | null {
  if (bill.settledAmount !== undefined && bill.settledAmount !== null) {
    const num = Number(bill.settledAmount);
    if (!Number.isNaN(num)) return num;
  }

  if (bill.notes) {
    const tagMatch = bill.notes.match(/\[SETTLED:([\d.]+)(?::([^\]]+))?\]/);
    if (tagMatch) {
      const parsed = parseFloat(tagMatch[1]);
      if (!Number.isNaN(parsed)) return parsed;
    }

    const legacyMatch = bill.notes.match(/Bill settled(?: \(₹([\d,]+)\)|: ₹([\d,]+))?/);
    if (legacyMatch) {
      const raw = legacyMatch[1] || legacyMatch[2];
      if (raw) {
        const parsed = parseFloat(raw.replace(/,/g, ''));
        if (!Number.isNaN(parsed)) return parsed;
      } else {
        return Number(bill.totalAmount);
      }
    }
  }

  return null;
}

/**
 * Determines whether a Payment row is a redundant duplicate of settlement data
 * already stored directly on the associated Bill (`settledAmount` / legacy clear tag).
 */
export function isRedundantSettlementPayment(
  payment: LedgerPaymentLike,
  billMap?: Map<string, { directSettled: number | null; status?: string }>
): boolean {
  const notes = (payment.notes || '').trim();

  if (notes.startsWith('Cleared bill:')) {
    return true;
  }

  if (notes.startsWith('Paid at billing')) {
    if (!payment.billId || !billMap) {
      return true;
    }
    const billInfo = billMap.get(payment.billId);
    if (!billInfo) return true;
    if ((billInfo.directSettled !== null && billInfo.directSettled > 0) || billInfo.status === 'PAID') {
      return true;
    }
  }

  return false;
}

/**
 * Computes consistent customer financial metrics (billed, paid, due, credit)
 * without double-counting payments stored on bills vs standalone Payment rows.
 */
export function computeCustomerLedgerTotals(
  bills: LedgerBillLike[],
  payments: LedgerPaymentLike[]
) {
  const activeBills = bills.filter((b) => b.isActive !== false);
  const billInfoMap = new Map<string, { directSettled: number | null; status: string }>();

  for (const bill of activeBills) {
    const explicit = extractExplicitBillSettledAmount(bill);
    billInfoMap.set(bill.id, {
      directSettled: explicit,
      status: bill.status,
    });
  }

  const validPayments = payments.filter(
    (p) =>
      p.isActive !== false &&
      Number(p.amount) > 0 &&
      !isRedundantSettlementPayment(p, billInfoMap)
  );

  const paymentsByBillId = new Map<string, number>();
  for (const p of validPayments) {
    if (p.billId) {
      paymentsByBillId.set(p.billId, (paymentsByBillId.get(p.billId) || 0) + Number(p.amount));
    }
  }

  let totalBilled = 0;
  let totalDirectSettled = 0;
  let pendingBillsCount = 0;
  let totalPendingDue = 0;

  for (const bill of activeBills) {
    const amount = Number(bill.totalAmount);
    totalBilled += amount;

    const info = billInfoMap.get(bill.id)!;
    const directLinkedPayments = paymentsByBillId.get(bill.id) || 0;

    let directSettled = info.directSettled;
    // Legacy PAID bills without explicit settledAmount only count as direct-settled
    // when they aren't already backed by standalone Payment rows for this bill.
    if (directSettled === null && bill.status === 'PAID' && directLinkedPayments === 0) {
      directSettled = amount;
    }

    if (directSettled !== null && directSettled > 0) {
      totalDirectSettled += directSettled;
    }

    const paidTowardsBill = (directSettled ?? 0) + directLinkedPayments;
    const remainingDue = Math.max(0, amount - paidTowardsBill);
    if (amount > 0 && remainingDue > 0 && bill.status !== 'PAID') {
      pendingBillsCount++;
      totalPendingDue += remainingDue;
    }
  }

  const totalCustomerPayments = validPayments.reduce((sum, p) => sum + Number(p.amount), 0);
  const totalPaid = totalDirectSettled + totalCustomerPayments;
  const rawNetBalance = totalBilled - totalPaid;

  return {
    totalBilled,
    totalDirectSettled,
    totalCustomerPayments,
    totalPaid,
    rawNetBalance,
    totalDue: Math.max(0, rawNetBalance),
    totalCredit: Math.max(0, -rawNetBalance),
    pendingBillsCount,
    totalPendingDue,
    validPayments,
  };
}

export interface ParsedSettlement {
  settledAmount: number | null;
  settledAt: Date | null;
  cleanNote: string | null;
}

export function cleanSettlementFromNotes(notes: string | null | undefined): string {
  if (!notes) return '';
  return notes
    .replace(/\[SETTLED:[\d.]+(?::[^\]]+)?\]/g, '')
    .split('|')
    .map((s) => s.trim())
    .filter((s) => !s.startsWith('Bill settled') && !s.includes('[SETTLED:') && !s.startsWith('Partially settled') && !s.startsWith('Cleared bill:'))
    .join(' | ')
    .trim();
}

export function parseBillSettlement(
  notes: string | null | undefined,
  totalAmount: number,
  status: string,
  fallbackDate?: Date | string | null
): ParsedSettlement {
  let settledAmount: number | null = null;
  let settledAt: Date | null = null;
  let cleanNote = notes || '';

  if (notes) {
    const tagMatch = notes.match(/\[SETTLED:([\d.]+)(?::([^\]]+))?\]/);
    if (tagMatch) {
      settledAmount = parseFloat(tagMatch[1]);
      if (tagMatch[2]) {
        const d = new Date(tagMatch[2]);
        if (!isNaN(d.getTime())) settledAt = d;
      }
      cleanNote = cleanNote.replace(/\[SETTLED:[\d.]+(?::[^\]]+)?\]/g, '').trim();
    } else {
      const match = notes.match(/Bill settled(?: \(₹([\d,]+)\)|: ₹([\d,]+))?(?: on (.+?)(?: \| |$))?/);
      if (match) {
        if (match[1] || match[2]) {
          const raw = match[1] || match[2];
          const parsed = parseFloat(raw.replace(/,/g, ''));
          if (!isNaN(parsed)) settledAmount = parsed;
        }
        if (match[3]) {
          const d = new Date(match[3]);
          if (!isNaN(d.getTime())) settledAt = d;
        }
      }
      cleanNote = cleanNote.trim();
    }
  }

  if (cleanNote) {
    cleanNote = cleanNote
      .replace(/\[SETTLED:[\d.]+(?::[^\]]+)?\]/g, '')
      .split('|')
      .map((s) => s.trim())
      .filter((s) => {
        if (!s) return false;
        if (s.startsWith('Bill settled') || s.includes('Bill settled')) return false;
        if (s.startsWith('Partially settled') || s.includes('Partially settled')) return false;
        if (s.startsWith('Cleared bill:') || s.includes('Cleared bill:')) return false;
        return true;
      })
      .join(' | ')
      .trim();
  }

  if (settledAmount === null) {
    if (status === 'PAID') settledAmount = totalAmount;
  }

  if ((settledAmount !== null && settledAmount > 0) || status === 'PAID') {
    if (!settledAt && fallbackDate) {
      const d = new Date(fallbackDate);
      if (!isNaN(d.getTime())) settledAt = d;
    }
  }

  return {
    settledAmount,
    settledAt,
    cleanNote: cleanNote.trim() || null,
  };
}

