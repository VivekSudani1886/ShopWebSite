export const OWNER_LIVE_BILL_STORAGE_KEY = 'shop_owner_live_bill_draft_v1';
export const OWNER_BILL_CHANGE_EVENT = 'shop-owner-live-bill-change';
export const OWNER_BILL_OPEN_EVENT = 'shop-owner-open-live-bill';

export interface SavedOwnerDraftItemLike {
  quantity?: number;
}

export interface SavedOwnerDraftPayload {
  selectedCustomerId?: string;
  billItems?: [string, SavedOwnerDraftItemLike][];
  paymentReceived?: string;
  paymentMethod?: 'CASH' | 'UPI' | 'BANK_TRANSFER' | 'OTHER' | 'PENDING';
  billNotes?: string;
}

export function getOwnerLiveBillCount(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = localStorage.getItem(OWNER_LIVE_BILL_STORAGE_KEY);
    if (!raw) return 0;
    const parsed: SavedOwnerDraftPayload = JSON.parse(raw);
    if (!Array.isArray(parsed.billItems)) return 0;
    return parsed.billItems.reduce((count, entry) => {
      const qty = Number(entry?.[1]?.quantity || 0);
      return count + (Number.isFinite(qty) && qty > 0 ? 1 : 0);
    }, 0);
  } catch {
    return 0;
  }
}

export function notifyOwnerLiveBillChange(count: number): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(OWNER_BILL_CHANGE_EVENT, { detail: { count } }));
}

