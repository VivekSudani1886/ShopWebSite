'use client';

import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  Receipt,
  User,
  Search,
  Plus,
  CheckCircle2,
  Download,
  ChevronDown,
  Filter,
  Loader2,
  X,
  SlidersHorizontal,
  Columns2,
  FileText,
  ImageIcon,
  Bluetooth,
  Printer
} from 'lucide-react';
import {
  BillingCustomerItem,
  CustomerBillingProfile,
  BillingProductOption,
  BillItemInput,
  CustomerPendingChallanDTO,
  getCustomerBillingProfile,
  createBillingInvoice,
  getCustomerPendingChallans,
  savePendingChallan,
  deletePendingChallan
} from '@/lib/billingActions';
import NewCustomerModal from './NewCustomerModal';
import AddAdHocProductModal, { AdHocProductCreatedResult } from './AddAdHocProductModal';
import BillConfirmationModal from './BillConfirmationModal';
import BillingProductCard from './BillingProductCard';
import BillingLiveBillPanel, { InternalBillItem } from './BillingLiveBillPanel';
import {
  downloadInvoicePdf,
  downloadInvoiceImage,
  copyPhoneToClipboardSync,
  prewarmInvoiceImage,
  formatKolkataDateTime,
  BillLanguage,
  InvoiceLayoutMode,
  OWNER_PRINT_LAYOUT_STORAGE_KEY,
  ensureEnglishDigits,
  formatVariantForLanguage,
  extractBaseVariantName,
  extractMrpNumber,
  cleanCorruptedVariantPcs,
} from '@/lib/invoicePdfGenerator';
import { filterAndSortProducts } from '@/lib/productFiltering';
import {
  OWNER_LIVE_BILL_STORAGE_KEY,
  OWNER_BILL_OPEN_EVENT,
  notifyOwnerLiveBillChange,
} from '@/lib/ownerBillDraft';
import { useLanguage } from '@/components/LanguageProvider';
import { getCustomerDisplayName, getCustomerDisplayAddress } from '@/lib/customerDisplay';
import { getCategoryName } from '@/lib/catalogTranslations';
import { useGridColumns } from '@/components/common/useGridColumns';
import { computeRowCardLayout } from '@/lib/variantDisplay';
import FloatingBillBar from '@/components/common/FloatingBillBar';
import { createBill } from '@/lib/customerActions';
import { formatDateTimeWithDay } from '@/lib/utils';
import { printViaBluetoothThermal, openThermalPrintWindow } from '@/lib/bluetoothThermalPrint';
import { saveFullEditedBillAction, type FullEditBillDTO } from '@/lib/billEditActions';
import { toast } from 'sonner';

function enrichBillItems(
  cartMap: Map<string, InternalBillItem>,
  productNameGuMap: Record<string, string>,
  variantNameGuMap: Record<string, string>
): InternalBillItem[] {
  return Array.from(cartMap.values()).map((item) => {
    const rawProd = item.rawProductName || item.productName;
    const rawVar = item.rawVariantName || item.variantName;
    const cleanVar = extractBaseVariantName(rawVar);

    const resolvedProdGu =
      (item.productId ? productNameGuMap[item.productId] : null) ??
      productNameGuMap[rawProd] ??
      productNameGuMap[rawProd.toLowerCase().trim()] ??
      item.productNameGu ??
      null;

    const resolvedVarGu =
      (item.productId && cleanVar ? variantNameGuMap[`${item.productId}:::${cleanVar.toLowerCase().trim()}`] : null) ??
      (cleanVar ? variantNameGuMap[`${rawProd.toLowerCase().trim()}:::${cleanVar.toLowerCase().trim()}`] : null) ??
      (cleanVar ? (variantNameGuMap[cleanVar] ?? variantNameGuMap[cleanVar.toLowerCase().trim()]) : null) ??
      variantNameGuMap[`${rawProd}:::${rawVar}`] ??
      variantNameGuMap[rawVar] ??
      item.variantNameGu ??
      null;

    return {
      ...item,
      productNameGu: resolvedProdGu,
      variantNameGu: resolvedVarGu,
    };
  });
}

interface BillingDashboardClientProps {
  initialCustomers: BillingCustomerItem[];
  products: BillingProductOption[];
  categories: string[];
  categoryGuMap?: Record<string, string>;
  filterGroupMap?: Record<string, string>;
  filterGroupGuMap?: Record<string, string>;
  initialEditBill?: FullEditBillDTO | null;
}

interface SavedOwnerBillDraft {
  selectedCustomerId?: string;
  billItems?: [string, InternalBillItem][];
  paymentReceived?: string;
  paymentMethod?: 'CASH' | 'UPI' | 'BANK_TRANSFER' | 'OTHER' | 'PENDING';
  billNotes?: string;
}

export default function BillingDashboardClient({
  initialCustomers,
  products,
  categories,
  categoryGuMap = {},
  filterGroupMap = {},
  filterGroupGuMap = {},
  initialEditBill = null,
}: BillingDashboardClientProps) {
  const { lang, t } = useLanguage();
  const [editingBillMeta, setEditingBillMeta] = useState<{
    id: string;
    billNumber: string;
    billDate: string;
  } | null>(
    initialEditBill
      ? {
        id: initialEditBill.id,
        billNumber: initialEditBill.billNumber,
        billDate: initialEditBill.billDate,
      }
      : null
  );

  // Customer selection state
  const [customers, setCustomers] = useState<BillingCustomerItem[]>(initialCustomers);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [customerSearch, setCustomerSearch] = useState('');
  const [isCustomerDropdownOpen, setIsCustomerDropdownOpen] = useState(false);
  const [isNewCustomerModalOpen, setIsNewCustomerModalOpen] = useState(false);
  const [isNewProductModalOpen, setIsNewProductModalOpen] = useState(false);
  const [adHocPresetProduct, setAdHocPresetProduct] = useState<{
    name: string;
    nameGu?: string | null;
    category?: string | null;
  } | null>(null);
  const [showInactiveOnly, setShowInactiveOnly] = useState(false);
  const [showTransactions, setShowTransactions] = useState(false);

  // Billing Products State (Allows ad-hoc inactive items added on-the-fly to appear immediately)
  const [billingProducts, setBillingProducts] = useState<BillingProductOption[]>(products);

  useEffect(() => {
    setBillingProducts(products);
  }, [products]);

  // Active customer profile data
  const [activeProfile, setActiveProfile] = useState<CustomerBillingProfile | null>(null);
  const [isLoadingProfile, setIsLoadingProfile] = useState(false);

  // Bill items state: Map of key -> InternalBillItem
  const [billItemsMap, setBillItemsMap] = useState<Map<string, InternalBillItem>>(new Map());
  // Dedicated Slip Mode cart so owner can add items to a slip even when already selected in Current bill
  const [isSlipMode, setIsSlipMode] = useState(false);
  const [slipItemsMap, setSlipItemsMap] = useState<Map<string, InternalBillItem>>(new Map());

  useEffect(() => {
    setIsSlipMode(false);
    setSlipItemsMap(new Map());
  }, [selectedCustomerId]);

  // Pending Challans (afternoon / unbilled slips stored in PostgreSQL)
  const [pendingChallans, setPendingChallans] = useState<CustomerPendingChallanDTO[]>([]);
  const [isLoadingChallans, setIsLoadingChallans] = useState(false);
  const [isSavingChallan, setIsSavingChallan] = useState(false);
  const [loadedChallanIds, setLoadedChallanIds] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    if (!selectedCustomerId) {
      setPendingChallans([]);
      setLoadedChallanIds([]);
      return;
    }
    setIsLoadingChallans(true);
    setLoadedChallanIds([]);
    getCustomerPendingChallans(selectedCustomerId)
      .then((list) => {
        if (cancelled) return;
        const challans = list || [];
        setPendingChallans(challans);
        if (challans.length > 0 && !initialEditBill?.id) {
          setBillItemsMap((prev) => {
            const next = new Map(prev);
            for (const ch of challans) {
              for (const it of ch.items) {
                const key = `prev-challan-${ch.id}-${it.id}`;
                if (!next.has(key)) {
                  next.set(key, {
                    key,
                    productId: it.productId || undefined,
                    productName: it.productName,
                    productNameGu: it.productNameGu,
                    rawProductName: it.productName,
                    variantName: it.variantName || '',
                    variantNameGu: it.variantNameGu,
                    rawVariantName: it.variantName || '',
                    pcs: it.pcs,
                    mrp: it.mrp,
                    quantity: it.quantity,
                    unitPrice: it.unitPrice,
                    isUnavailable: it.isPriceExcluded,
                    includeUnavailablePrice: !it.isPriceExcluded,
                    isPreviousPurchase: true,
                    sourceDate: ch.createdAt,
                  });
                }
              }
            }
            return next;
          });
          setLoadedChallanIds(challans.map((c) => c.id));
        }
      })
      .catch(() => {
        if (!cancelled) setPendingChallans([]);
      })
      .finally(() => {
        if (!cancelled) setIsLoadingChallans(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedCustomerId]);

  // Catalog search & category filter state (Same as home page!)
  const [activeCategory, setActiveCategory] = useState<string>('');
  const [activeSearch, setActiveSearch] = useState<string>('');

  // Bill Language State
  const [billLang, setBillLang] = useState<BillLanguage>(lang === 'gu' ? 'gu' : 'en');

  // Sync bill language when site language changes
  React.useEffect(() => {
    setBillLang(lang === 'gu' ? 'gu' : 'en');
  }, [lang]);

  // Payment section state (Default to PENDING when paid amount is 0)
  const [paymentReceived, setPaymentReceived] = useState<string>('0');
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'UPI' | 'BANK_TRANSFER' | 'OTHER' | 'PENDING'>('PENDING');
  const [billNotes, setBillNotes] = useState('');

  // Draft hydration flag & scroll refs
  const hasRestoredDraftRef = useRef(false);
  const profileCacheRef = useRef<Map<string, CustomerBillingProfile>>(new Map());
  const initialCustomersRef = useRef(initialCustomers);
  const liveBillAsideRef = useRef<HTMLElement>(null);
  const billingCatalogTopRef = useRef<HTMLDivElement>(null);
  const billingSearchInputRef = useRef<HTMLInputElement>(null);
  const [billingInputWidth, setBillingInputWidth] = useState<number>(0);

  useEffect(() => {
    const el = billingSearchInputRef.current;
    if (!el) return;
    setBillingInputWidth(el.clientWidth);

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver((entries) => {
        for (const entry of entries) {
          setBillingInputWidth(entry.contentRect.width);
        }
      });
      ro.observe(el);
      return () => ro.disconnect();
    }
  }, []);

  // Wide placeholder in both English and Gujarati (never truncates to short version)
  const billingSearchPlaceholder =
    lang === 'gu'
      ? 'નામ, હોલસેલ ભાવ દ્વારા શોધો...'
      : 'Search by name, wholesale rate...';

  // Keep initialCustomersRef fresh without triggering re-render effects
  useEffect(() => {
    initialCustomersRef.current = initialCustomers;
  }, [initialCustomers]);

  // Mobile Bill Drawer state
  const [isMobileBillDrawerOpen, setIsMobileBillDrawerOpen] = useState(false);

  const scrollToFirstBillingProduct = () => {
    if (typeof window === 'undefined') return;
    setTimeout(() => {
      const el = billingCatalogTopRef.current;
      if (!el) return;
      const headerOffset = window.innerWidth >= 1024 ? 64 : 56; // Sticky owner topbar (56px mobile / 64px desktop)
      const rect = el.getBoundingClientRect();
      const targetY =
        rect.top + (window.pageYOffset || document.documentElement.scrollTop) - headerOffset;
      window.scrollTo({
        top: Math.max(0, targetY),
        behavior: 'smooth',
      });
    }, 60);
  };

  useEffect(() => {
    // Strictly run once on initial component mount to restore draft
    if (hasRestoredDraftRef.current) return;
    hasRestoredDraftRef.current = true;

    try {
      const raw = localStorage.getItem(OWNER_LIVE_BILL_STORAGE_KEY);
      if (raw) {
        const draft: SavedOwnerBillDraft = JSON.parse(raw);
        if (Array.isArray(draft.billItems) && draft.billItems.length > 0) {
          setBillItemsMap(new Map(draft.billItems));
        }
        const draftPaidNum = parseFloat(draft.paymentReceived || '0') || 0;
        if (typeof draft.paymentReceived === 'string') {
          setPaymentReceived(draft.paymentReceived);
        }
        if (draftPaidNum <= 0) {
          setPaymentMethod('PENDING');
        } else if (draft.paymentMethod) {
          setPaymentMethod(draft.paymentMethod);
        }
        if (typeof draft.billNotes === 'string') {
          setBillNotes(draft.billNotes);
        }
        const hasActiveBillItems = Array.isArray(draft.billItems) && draft.billItems.length > 0;
        // If saved draft has both customer and items, restore customer profile
        if (draft.selectedCustomerId && hasActiveBillItems) {
          const matched = initialCustomersRef.current.find((c) => c.id === draft.selectedCustomerId);
          if (matched) {
            setSelectedCustomerId(matched.id);
            setIsLoadingProfile(true);
            getCustomerBillingProfile(matched.id)
              .then((profile) => {
                if (profile) {
                  profileCacheRef.current.set(matched.id, profile);
                  setActiveProfile(profile);
                }
              })
              .catch(() => { })
              .finally(() => setIsLoadingProfile(false));
          }
        }
      }
    } catch {
      // Ignore malformed storage entries
    }
  }, []);

  useEffect(() => {
    if (!hasRestoredDraftRef.current) return;
    const variantCount = Array.from(billItemsMap.values()).filter(
      (item) => item.quantity > 0
    ).length;

    try {
      const hasDraftItems = billItemsMap.size > 0;
      const hasDraftContent =
        hasDraftItems ||
        (paymentReceived && paymentReceived !== '0') ||
        Boolean(billNotes.trim());

      if (!hasDraftContent) {
        localStorage.removeItem(OWNER_LIVE_BILL_STORAGE_KEY);
      } else {
        const payload: SavedOwnerBillDraft = {
          selectedCustomerId: hasDraftItems && selectedCustomerId ? selectedCustomerId : undefined,
          billItems: Array.from(billItemsMap.entries()),
          paymentReceived,
          paymentMethod,
          billNotes,
        };
        localStorage.setItem(OWNER_LIVE_BILL_STORAGE_KEY, JSON.stringify(payload));
      }
    } catch {
      // Ignore storage quota errors
    } finally {
      notifyOwnerLiveBillChange(variantCount);
    }
  }, [selectedCustomerId, billItemsMap, paymentReceived, paymentMethod, billNotes]);

  useEffect(() => {
    const focusLiveBill = () => {
      setTimeout(() => {
        if (typeof window === 'undefined') return;
        if (window.innerWidth < 1024) {
          setIsMobileBillDrawerOpen(true);
        } else if (liveBillAsideRef.current) {
          liveBillAsideRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      }, 60);
    };

    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('openBill') === '1') {
        focusLiveBill();
        window.history.replaceState(null, '', window.location.pathname);
      }
    }

    window.addEventListener(OWNER_BILL_OPEN_EVENT, focusLiveBill);
    return () => window.removeEventListener(OWNER_BILL_OPEN_EVENT, focusLiveBill);
  }, []);

  // Automatically scroll billing product grid to the first product when owner types a search query
  const prevBillingSearchRef = useRef('');
  useEffect(() => {
    const trimmed = activeSearch.trim();
    if (trimmed && trimmed !== prevBillingSearchRef.current) {
      const timer = setTimeout(() => {
        scrollToFirstBillingProduct();
      }, 220);
      prevBillingSearchRef.current = trimmed;
      return () => clearTimeout(timer);
    }
    prevBillingSearchRef.current = trimmed;
  }, [activeSearch]);

  // Confirmation & Generation state
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
  const [isSubmittingBill, setIsSubmittingBill] = useState(false);
  const [completedInvoice, setCompletedInvoice] = useState<any | null>(null);
  const [isPrintingBluetooth, setIsPrintingBluetooth] = useState(false);
  const [thermalPaperWidth, setThermalPaperWidth] = useState<58 | 80>(58);
  const [downloadingImageLang, setDownloadingImageLang] = useState<BillLanguage | null>(null);
  const [downloadedImageLang, setDownloadedImageLang] = useState<BillLanguage | null>(null);

  useEffect(() => {
    if (!completedInvoice) return;
    const mode: InvoiceLayoutMode = (completedInvoice.items?.length || 0) > 10 ? 'double' : 'single';
    prewarmInvoiceImage({ ...completedInvoice, language: 'en', layoutMode: mode });
    prewarmInvoiceImage({ ...completedInvoice, language: 'gu', layoutMode: mode });
  }, [completedInvoice]);
  const [completedLayoutMode, setCompletedLayoutMode] = useState<InvoiceLayoutMode>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem(OWNER_PRINT_LAYOUT_STORAGE_KEY);
        if (saved === 'double' || saved === 'single') return saved;
      } catch { }
    }
    return 'single';
  });

  // Sync desktop Live Wholesale Bill height cleanly from its top edge to the bottom of the viewport
  useEffect(() => {
    let rafId: number | null = null;

    const updateOwnerBillHeight = () => {
      const el = liveBillAsideRef.current;
      if (!el) return;
      if (window.innerWidth < 1024) {
        el.style.removeProperty('--owner-bill-height');
        return;
      }

      const rectTop = el.getBoundingClientRect().top;
      const cardTop = Math.max(74, rectTop);
      const available = Math.max(460, Math.floor(window.innerHeight - cardTop - 16));
      el.style.setProperty('--owner-bill-height', `${available}px`);
    };

    const scheduleUpdate = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        updateOwnerBillHeight();
      });
    };

    updateOwnerBillHeight();
    window.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('resize', scheduleUpdate, { passive: true });
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', scheduleUpdate);
      window.removeEventListener('resize', scheduleUpdate);
    };
  }, [completedInvoice]);

  // Handle customer selection with in-memory caching (zero duplicate network calls)
  const handleSelectCustomer = async (cust: BillingCustomerItem) => {
    setSelectedCustomerId(cust.id);
    setIsCustomerDropdownOpen(false);
    setCustomerSearch('');

    // Instantaneous 0ms load if profile is already cached in memory
    const cached = profileCacheRef.current.get(cust.id);
    if (cached) {
      if (cust.nameGu && !cached.customer.nameGu) {
        cached.customer.nameGu = cust.nameGu;
      }
      if (cust.addressGu && !cached.customer.addressGu) {
        cached.customer.addressGu = cust.addressGu;
      }
      setActiveProfile(cached);
      setIsLoadingProfile(false);
      return;
    }

    setIsLoadingProfile(true);
    try {
      const profile = await getCustomerBillingProfile(cust.id);
      if (profile) {
        if (!profile.customer.nameGu && cust.nameGu) {
          profile.customer.nameGu = cust.nameGu;
        }
        if (!profile.customer.addressGu && cust.addressGu) {
          profile.customer.addressGu = cust.addressGu;
        }
        profileCacheRef.current.set(cust.id, profile);
        setActiveProfile(profile);
      }
    } catch (err) {
      toast.error('Failed to load customer profile details.');
    } finally {
      setIsLoadingProfile(false);
    }
  };

  // Preload bill into main Billing screen when ?editBillId=... is opened
  useEffect(() => {
    if (!initialEditBill) return;

    const map = new Map<string, InternalBillItem>();
    initialEditBill.items.forEach((it, idx) => {
      const matchedProd = it.productId
        ? billingProducts.find((p) => p.id === it.productId)
        : billingProducts.find(
          (p) => p.name.toLowerCase().trim() === it.productName.toLowerCase().trim()
        );

      let key = `edit-item-${idx}`;
      let variantIdx = -1;
      let matchedVariant: any = null;

      if (matchedProd && matchedProd.variants && matchedProd.variants.length > 0 && it.variantName) {
        const targetVar = it.variantName.toLowerCase().trim();
        const baseTarget = targetVar.split('(')[0].trim();
        const itemPrice = Number(it.unitPrice);

        // 1. Prefer exact name + price match (handles products with multiple variants sharing base name like "1 Pack")
        variantIdx = matchedProd.variants.findIndex((v) => {
          const vn = String(v?.name || '').toLowerCase().trim();
          const vp = Number(v?.price ?? 0);
          return (vn === targetVar || vn === baseTarget) && Math.abs(vp - itemPrice) < 0.01;
        });

        // 2. Fallback: match by pieces/mrp mentioned in variantName
        if (variantIdx < 0) {
          variantIdx = matchedProd.variants.findIndex((v) => {
            const vn = String(v?.name || '').toLowerCase().trim();
            const pcs = String(v?.pieces || '').toLowerCase().trim();
            return (vn === targetVar || vn === baseTarget) && pcs && targetVar.includes(pcs);
          });
        }

        // 3. Fallback: name-only match
        if (variantIdx < 0) {
          variantIdx = matchedProd.variants.findIndex((v) => {
            const vn = String(v?.name || '').toLowerCase().trim();
            return vn === targetVar || vn === baseTarget;
          });
        }

        if (variantIdx >= 0) {
          matchedVariant = matchedProd.variants[variantIdx];
          key = `${matchedProd.id}__v${variantIdx}`;
        }
      } else if (matchedProd && (!matchedProd.variants || matchedProd.variants.length === 0)) {
        key = `${matchedProd.id}__single`;
      }

      // Never overwrite an already-loaded item (e.g. slip item + new item, or multiple rows of same variant)
      if (it.isPreviousPurchase) {
        key = `prev__${key}__${idx}`;
      } else if (map.has(key)) {
        key = `${key}__edit_${idx}`;
      }

      map.set(key, {
        key,
        productId: matchedProd?.id || it.productId || undefined,
        productName: matchedProd?.name || it.productName,
        productNameGu: matchedProd?.nameGu || null,
        rawProductName: matchedProd?.name || it.productName,
        variantName: matchedVariant?.name || it.variantName || '',
        variantNameGu: matchedVariant?.nameGu || null,
        rawVariantName: matchedVariant?.name || it.variantName || '',
        pcs: matchedVariant?.pieces ?? null,
        mrp: matchedVariant?.mrp ?? null,
        quantity: it.quantity,
        unitPrice: it.unitPrice,
        isPreviousPurchase: Boolean(it.isPreviousPurchase),
      });
    });

    setBillItemsMap(map);
    const editPaid = Number(initialEditBill.paymentReceived || 0);
    setPaymentReceived(String(editPaid));
    const methodUpper = (initialEditBill.paymentMethod || 'CASH').toUpperCase();
    if (editPaid <= 0) {
      setPaymentMethod('PENDING');
    } else if (
      methodUpper === 'CASH' ||
      methodUpper === 'UPI' ||
      methodUpper === 'BANK_TRANSFER' ||
      methodUpper === 'PENDING' ||
      methodUpper === 'OTHER'
    ) {
      setPaymentMethod(methodUpper as any);
    } else {
      setPaymentMethod('CASH');
    }
    setBillNotes(initialEditBill.notes || '');

    if (initialEditBill.customerId) {
      const foundCust = initialCustomers.find((c) => c.id === initialEditBill.customerId);
      if (foundCust) {
        void handleSelectCustomer(foundCust);
      } else {
        setSelectedCustomerId(initialEditBill.customerId);
        getCustomerBillingProfile(initialEditBill.customerId).then((prof) => {
          if (prof) {
            profileCacheRef.current.set(initialEditBill.customerId!, prof);
            setActiveProfile(prof);
          }
        });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialEditBill?.id]);

  // Filtered customer options for searchable dropdown
  const filteredCustomers = useMemo(() => {
    if (!customerSearch.trim()) return customers;
    const q = customerSearch.toLowerCase().trim();
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.nameGu ? c.nameGu.toLowerCase().includes(q) : false) ||
        c.phone.includes(q)
    );
  }, [customers, customerSearch]);

  // Clear selected customer back to unselected clean state
  const handleClearCustomer = () => {
    setSelectedCustomerId('');
    setActiveProfile(null);
    setPendingChallans([]);
    setLoadedChallanIds([]);
    setIsCustomerDropdownOpen(false);
    setCustomerSearch('');
  };

  // Manually add/increase Previous Balance (Due) directly from the live bill panel (never allows reducing existing debt)
  const handleEditPreviousDue = async (newPreviousDue: number): Promise<boolean> => {
    if (!activeProfile) {
      toast.error('Please select a customer first.');
      return false;
    }

    const diff = Number((newPreviousDue - activeProfile.currentBalance).toFixed(2));
    if (diff < 0) {
      toast.error(
        `Cannot reduce existing due below ₹${activeProfile.currentBalance.toLocaleString('en-IN')}. Use Payment Received or Customer Ledger to settle dues.`
      );
      return false;
    }
    if (diff === 0) return true;

    try {
      const res = await createBill({
        customerId: activeProfile.customer.id,
        totalAmount: diff,
        billNumber: `Opening/Adj (${formatDateTimeWithDay(new Date())})`,
        notes: 'Previous due added during billing',
      });

      if (!res.success) {
        toast.error(res.error || 'Failed to update previous due.');
        return false;
      }

      const refreshed = await getCustomerBillingProfile(activeProfile.customer.id);
      if (refreshed) {
        if (!refreshed.customer.nameGu && activeProfile.customer.nameGu) {
          refreshed.customer.nameGu = activeProfile.customer.nameGu;
        }
        if (!refreshed.customer.addressGu && activeProfile.customer.addressGu) {
          refreshed.customer.addressGu = activeProfile.customer.addressGu;
        }
        profileCacheRef.current.set(activeProfile.customer.id, refreshed);
        setActiveProfile(refreshed);
        setCustomers((prev) =>
          prev.map((c) =>
            c.id === activeProfile.customer.id
              ? {
                ...c,
                currentBalance: refreshed.currentBalance,
                currentDue: refreshed.currentDue,
                currentCredit: refreshed.currentCredit,
                totalBillsCount: diff > 0 ? c.totalBillsCount + 1 : c.totalBillsCount,
              }
              : c
          )
        );
      }

      toast.success(`Previous due updated to ₹${newPreviousDue.toLocaleString('en-IN')}`);
      return true;
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update previous due.');
      return false;
    }
  };

  const handleToggleSlipMode = () => {
    if (!activeProfile) return;
    if (isSlipMode) {
      setIsSlipMode(false);
      setSlipItemsMap(new Map());
    } else {
      setSlipItemsMap(new Map());
      setIsSlipMode(true);
      toast.info(
        billLang === 'gu'
          ? 'ચલણ મોડ ચાલુ — હવે કેટલોગમાંથી આઇટમ ચલણમાં ઉમેરો (ચાલુ બિલ સુરક્ષિત છે).'
          : 'Slip Mode active — add items for the slip (your current bill items stay safe).'
      );
    }
  };

  // Save current live cart items (or Slip Mode cart) to PostgreSQL AND immediately keep them in the current live bill as "Earlier"
  const handleSavePendingChallan = async () => {
    if (!activeProfile) return;
    const sourceItems = isSlipMode
      ? Array.from(slipItemsMap.values())
      : billItems.filter((i) => !i.isPreviousPurchase);
    if (sourceItems.length === 0) {
      toast.error(
        billLang === 'gu'
          ? 'અગાઉની ખરીદી તરીકે સાચવવા નવી આઇટમ ઉમેરો.'
          : 'Add new items first to save as earlier purchase.'
      );
      return;
    }

    setIsSavingChallan(true);
    try {
      const res = await savePendingChallan({
        customerId: activeProfile.customer.id,
        items: sourceItems.map((i) => ({
          productId: i.productId || null,
          productName: (i.rawProductName || i.productName).trim(),
          productNameGu: i.productNameGu || null,
          variantName: cleanCorruptedVariantPcs(
            formatVariantForLanguage(
              i.rawVariantName || i.variantName,
              i.pcs,
              'en',
              null,
              i.mrp
            )
          ),
          variantNameGu: i.variantNameGu || null,
          pcs: i.pcs ? String(i.pcs) : null,
          mrp: i.mrp ? String(i.mrp) : null,
          quantity: i.quantity,
          unitPrice: i.unitPrice,
          isPriceExcluded: Boolean(i.isUnavailable && i.includeUnavailablePrice === false),
        })),
        notes: billNotes.trim() || undefined,
      });

      if (res.success && res.challan) {
        const savedChallan = res.challan;
        setPendingChallans((prev) => [...prev, savedChallan]);
        setLoadedChallanIds((prev) =>
          prev.includes(savedChallan.id) ? prev : [...prev, savedChallan.id]
        );
        setBillItemsMap((prev) => {
          const next = new Map<string, InternalBillItem>();
          // In Slip Mode, preserve BOTH existing Earlier items AND existing Current bill items!
          // In Normal Mode, keep existing Earlier items and convert just-saved Current items to Earlier.
          for (const [k, v] of prev.entries()) {
            if (isSlipMode || v.isPreviousPurchase) {
              next.set(k, v);
            }
          }
          for (const it of savedChallan.items) {
            const key = `prev-challan-${savedChallan.id}-${it.id}`;
            next.set(key, {
              key,
              productId: it.productId || undefined,
              productName: it.productName,
              productNameGu: it.productNameGu,
              rawProductName: it.productName,
              variantName: it.variantName || '',
              variantNameGu: it.variantNameGu,
              rawVariantName: it.variantName || '',
              pcs: it.pcs,
              mrp: it.mrp,
              quantity: it.quantity,
              unitPrice: it.unitPrice,
              isUnavailable: it.isPriceExcluded,
              includeUnavailablePrice: !it.isPriceExcluded,
              isPreviousPurchase: true,
              sourceDate: savedChallan.createdAt,
            });
          }
          return next;
        });
        if (isSlipMode) {
          setSlipItemsMap(new Map());
          setIsSlipMode(false);
        }
        toast.success(
          billLang === 'gu'
            ? 'અગાઉની ખરીદી તરીકે સાચવાયું અને ચાલુ બિલમાં ઉમેરાયું!'
            : 'Saved & added to current bill as Earlier Purchase!'
        );
      } else {
        toast.error(res.error || 'Failed to save earlier purchase.');
      }
    } catch {
      toast.error('Failed to save earlier purchase.');
    } finally {
      setIsSavingChallan(false);
    }
  };

  // Load a Pending Challan into the live bill under the "Previous Purchase" section
  const handleLoadPendingChallan = (challan: CustomerPendingChallanDTO) => {
    if (loadedChallanIds.includes(challan.id)) return;
    setBillItemsMap((prev) => {
      const next = new Map(prev);
      challan.items.forEach((it) => {
        const key = `prev-challan-${challan.id}-${it.id}`;
        next.set(key, {
          key,
          productId: it.productId || undefined,
          productName: it.productName,
          productNameGu: it.productNameGu,
          rawProductName: it.productName,
          variantName: it.variantName || '',
          variantNameGu: it.variantNameGu,
          rawVariantName: it.variantName || '',
          pcs: it.pcs,
          mrp: it.mrp,
          quantity: it.quantity,
          unitPrice: it.unitPrice,
          isUnavailable: it.isPriceExcluded,
          includeUnavailablePrice: !it.isPriceExcluded,
          isPreviousPurchase: true,
          sourceDate: challan.createdAt,
        });
      });
      return next;
    });
    setLoadedChallanIds((prev) => [...prev, challan.id]);
    toast.success(
      billLang === 'gu'
        ? 'અગાઉનું ચલણ બિલમાં ઉમેરાયું!'
        : 'Previous challan items added to bill!'
    );
  };

  // Delete an open Pending Challan
  const handleDeletePendingChallan = async (challanId: string) => {
    const res = await deletePendingChallan(challanId, activeProfile?.customer.id);
    if (res.success) {
      setPendingChallans((prev) => prev.filter((c) => c.id !== challanId));
      setLoadedChallanIds((prev) => prev.filter((id) => id !== challanId));
      setBillItemsMap((prev) => {
        const next = new Map(prev);
        for (const key of next.keys()) {
          if (key.startsWith(`prev-challan-${challanId}-`)) {
            next.delete(key);
          }
        }
        return next;
      });
      toast.success(billLang === 'gu' ? 'બાકી ચલણ દૂર કરાયું.' : 'Pending challan deleted.');
    } else {
      toast.error(res.error || 'Failed to delete pending challan.');
    }
  };

  // Category order map for consistent sorting
  const categoryOrderMap = useMemo(() => {
    return new Map(categories.map((cat, idx) => [cat, idx]));
  }, [categories]);

  // Instantaneous 0ms Client-Side Product Filtering
  const filteredProducts = useMemo(() => {
    return filterAndSortProducts<BillingProductOption>(billingProducts, {
      search: activeSearch,
      category: activeCategory,
      categoryOrderMap,
      filterGroupMap,
      status: showInactiveOnly ? 'INACTIVE' : 'ALL',
    });
  }, [billingProducts, activeSearch, activeCategory, categoryOrderMap, filterGroupMap, showInactiveOnly]);

  const { gridRef, cols: gridCols } = useGridColumns(2);
  const [expandedRows, setExpandedRows] = useState<Record<string, boolean>>({});
  const rowLayoutMap = useMemo(
    () =>
      computeRowCardLayout(
        filteredProducts,
        gridCols,
        false,
        lang === 'gu' ? 'gu' : 'en'
      ),
    [filteredProducts, gridCols, lang]
  );

  const productNameGuMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const p of billingProducts) {
      if (p.nameGu) {
        if (p.id) map[p.id] = p.nameGu;
        if (p.name) {
          map[p.name] = p.nameGu;
          map[p.name.toLowerCase().trim()] = p.nameGu;
          map[p.name.replace(/\s+/g, '').toLowerCase()] = p.nameGu;
        }
      }
    }
    return map;
  }, [billingProducts]);

  const variantNameGuMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const p of billingProducts) {
      for (const v of p.variants || []) {
        if (v.name && v.nameGu) {
          if (p.id) {
            map[`${p.id}:::${v.name}`] = v.nameGu;
            map[`${p.id}:::${v.name.toLowerCase().trim()}`] = v.nameGu;
          }
          if (p.name) {
            map[`${p.name}:::${v.name}`] = v.nameGu;
            map[`${p.name.toLowerCase().trim()}:::${v.name.toLowerCase().trim()}`] = v.nameGu;
          }
          map[v.name] = v.nameGu;
          map[v.name.toLowerCase().trim()] = v.nameGu;
        }
      }
    }
    return map;
  }, [billingProducts]);

  const activeCartMap = isSlipMode ? slipItemsMap : billItemsMap;
  const setActiveCartMap = isSlipMode ? setSlipItemsMap : setBillItemsMap;

  // Bill items enriched with live DB product & variant Gujarati names
  const regularBillItems = useMemo(
    () => enrichBillItems(billItemsMap, productNameGuMap, variantNameGuMap),
    [billItemsMap, productNameGuMap, variantNameGuMap]
  );
  const slipBillItems = useMemo(
    () => enrichBillItems(slipItemsMap, productNameGuMap, variantNameGuMap),
    [slipItemsMap, productNameGuMap, variantNameGuMap]
  );
  const billItems = isSlipMode ? slipBillItems : regularBillItems;

  // Total quantity in bill
  const totalQuantity = useMemo(() => {
    return billItems.reduce((sum, item) => sum + item.quantity, 0);
  }, [billItems]);

  // Total amount in bill (excluding price of unavailable items if marked excluded)
  const subtotal = useMemo(() => {
    return billItems.reduce((sum, item) => {
      if (item.isUnavailable && item.includeUnavailablePrice === false) {
        return sum;
      }
      return sum + item.quantity * item.unitPrice;
    }, 0);
  }, [billItems]);

  const currentBillAmount = subtotal;
  const previousBalance = activeProfile ? activeProfile.currentBalance : 0;
  const numPaid = parseFloat(paymentReceived) || 0;
  const finalBalance = previousBalance + currentBillAmount - numPaid;

  // Quantity lookup for product cards
  const getItemQuantity = (key: string): number => {
    const direct = activeCartMap.get(key);
    if (direct) return direct.quantity;
    for (const [k, item] of activeCartMap.entries()) {
      if (k === key || item.key === key) return item.quantity;
    }
    return 0;
  };

  // Add item from Product Card
  const handleAddItem = (item: {
    key: string;
    productId: string;
    productName: string;
    productNameGu?: string | null;
    rawProductName?: string;
    variantName: string;
    variantNameGu?: string | null;
    rawVariantName?: string;
    pcs?: string | number | null;
    mrp?: string | number | null;
    unitPrice: number;
  }) => {
    const resolvedVariantGu =
      item.variantNameGu ??
      variantNameGuMap[`${item.rawProductName || item.productName}:::${item.rawVariantName || item.variantName}`] ??
      variantNameGuMap[item.rawVariantName || item.variantName] ??
      null;

    setActiveCartMap((prev) => {
      const next = new Map(prev);
      const existing = next.get(item.key);
      if (existing) {
        next.set(item.key, { ...existing, quantity: existing.quantity + 1 });
      } else {
        next.set(item.key, {
          key: item.key,
          productId: item.productId,
          productName: item.productName,
          productNameGu: item.productNameGu ?? productNameGuMap[item.productName] ?? null,
          rawProductName: item.rawProductName || item.productName,
          variantName: item.variantName,
          variantNameGu: resolvedVariantGu,
          rawVariantName: item.rawVariantName || item.variantName,
          pcs: item.pcs,
          mrp: item.mrp,
          quantity: 1,
          unitPrice: item.unitPrice,
        });
      }
      return next;
    });
    toast.success(
      isSlipMode
        ? `Added ${item.productName} to slip`
        : `Added ${item.productName} to bill`
    );
  };

  // Add ad-hoc / other product created directly from billing modal
  const handleAddAdHocProduct = (created: AdHocProductCreatedResult, addToBill: boolean = true) => {
    if (addToBill) {
      const existingProd = billingProducts.find((p) => p.id === created.id);
      const vIdx = existingProd
        ? existingProd.variants.filter((v) => v.name !== created.variant.name).length
        : 0;
      const key = `${created.id}__v${vIdx}`;
      const qty = created.quantity || 1;

      setActiveCartMap((prev) => {
        const next = new Map(prev);
        const existing = next.get(key);
        if (existing) {
          next.set(key, { ...existing, quantity: existing.quantity + qty, unitPrice: created.variant.price });
        } else {
          next.set(key, {
            key,
            productId: created.id,
            productName: created.name,
            productNameGu: created.nameGu || null,
            rawProductName: created.name,
            variantName: created.variant.name,
            variantNameGu: created.variant.nameGu || null,
            rawVariantName: created.variant.name,
            pcs: created.variant.pcs || null,
            mrp: created.variant.mrp || null,
            quantity: qty,
            unitPrice: created.variant.price,
          });
        }
        return next;
      });
    }

    setBillingProducts((prev) => {
      const exists = prev.find((p) => p.id === created.id);
      if (exists) {
        return prev.map((p) =>
          p.id === created.id
            ? {
              ...p,
              variants: [
                ...p.variants.filter((v) => v.name !== created.variant.name),
                created.variant,
              ],
            }
            : p
        );
      }
      return [
        {
          id: created.id,
          name: created.name,
          nameGu: created.nameGu || null,
          category: created.category,
          price: created.price,
          isActive: false,
          variants: [created.variant],
        },
        ...prev,
      ];
    });
  };

  // Update quantity from stepper or bill panel (Strictly isolated per variant key)
  const handleUpdateQuantity = (key: string, delta: number) => {
    setActiveCartMap((prev) => {
      const next = new Map(prev);
      let targetKey = key;
      let existing = next.get(targetKey);

      if (!existing) {
        for (const [k, item] of next.entries()) {
          if (k === key || item.key === key) {
            targetKey = k;
            existing = item;
            break;
          }
        }
      }

      if (!existing) return prev;

      const newQty = existing.quantity + delta;
      if (newQty <= 0) {
        next.delete(targetKey);
      } else {
        next.set(targetKey, { ...existing, quantity: newQty });
      }
      return next;
    });
  };

  // Set explicit quantity directly (supports large bulk numbers: 40, 50, 60, 80, 100, 200)
  const handleSetQuantity = (key: string, qty: number) => {
    setActiveCartMap((prev) => {
      const next = new Map(prev);
      let targetKey = key;
      let existing = next.get(targetKey);

      if (!existing) {
        for (const [k, item] of next.entries()) {
          if (k === key || item.key === key) {
            targetKey = k;
            existing = item;
            break;
          }
        }
      }

      if (!existing) return prev;

      if (qty <= 0) {
        next.delete(targetKey);
      } else {
        next.set(targetKey, { ...existing, quantity: Math.max(0.5, Number(qty)) });
      }
      return next;
    });
  };

  // Update unit price from bill panel (Editable price rule)
  const handleUpdatePrice = (key: string, newPrice: number) => {
    setActiveCartMap((prev) => {
      const next = new Map(prev);
      const existing = next.get(key);
      if (!existing) return prev;
      next.set(key, { ...existing, unitPrice: Math.max(0, newPrice) });
      return next;
    });
  };

  // Remove item
  const handleRemoveItem = (key: string) => {
    setActiveCartMap((prev) => {
      const next = new Map(prev);
      next.delete(key);
      return next;
    });
  };

  // Toggle currently unavailable state
  const handleToggleUnavailable = (key: string) => {
    setActiveCartMap((prev) => {
      const next = new Map(prev);
      let targetKey = key;
      let existing = next.get(targetKey);
      if (!existing) {
        for (const [k, item] of next.entries()) {
          if (k === key || item.key === key) {
            targetKey = k;
            existing = item;
            break;
          }
        }
      }
      if (!existing) return prev;
      const nextUnavailable = !existing.isUnavailable;
      next.set(targetKey, {
        ...existing,
        isUnavailable: nextUnavailable,
        includeUnavailablePrice: nextUnavailable ? (existing.includeUnavailablePrice ?? true) : undefined,
      });
      return next;
    });
  };

  // Toggle include price when unavailable
  const handleToggleIncludePrice = (key: string) => {
    setActiveCartMap((prev) => {
      const next = new Map(prev);
      let targetKey = key;
      let existing = next.get(targetKey);
      if (!existing) {
        for (const [k, item] of next.entries()) {
          if (k === key || item.key === key) {
            targetKey = k;
            existing = item;
            break;
          }
        }
      }
      if (!existing) return prev;
      next.set(targetKey, {
        ...existing,
        includeUnavailablePrice: existing.includeUnavailablePrice === false ? true : false,
      });
      return next;
    });
  };

  // Clear all items in bill & reset customer (or clear Slip Mode cart)
  const handleClearBill = () => {
    if (isSlipMode) {
      setSlipItemsMap(new Map());
      return;
    }
    setBillItemsMap(new Map());
    setSlipItemsMap(new Map());
    setIsSlipMode(false);
    setPaymentReceived('0');
    setPaymentMethod('PENDING');
    setBillNotes('');
    setSelectedCustomerId('');
    setActiveProfile(null);
    try {
      localStorage.removeItem(OWNER_LIVE_BILL_STORAGE_KEY);
    } catch { }
    notifyOwnerLiveBillChange(0);
  };

  // Open confirmation modal
  const handleReviewBill = () => {
    if (!activeProfile) {
      toast.error('Please select a customer first.');
      return;
    }

    if (billItems.length === 0) {
      toast.error('Please add at least one product to the bill.');
      return;
    }

    if (numPaid < 0) {
      toast.error('Payment received cannot be negative.');
      return;
    }

    setIsConfirmModalOpen(true);
  };

  // Finalize bill, commit to DB, update ledger, generate PNG
  const handleConfirmAndFinalizeBill = async () => {
    if (!activeProfile || billItems.length === 0) return;

    // Copy customer phone synchronously while still inside the click user-gesture
    copyPhoneToClipboardSync(activeProfile.customer.phone);

    setIsSubmittingBill(true);
    try {
      if (editingBillMeta) {
        const editRes = await saveFullEditedBillAction({
          billId: editingBillMeta.id,
          billNumber: editingBillMeta.billNumber,
          billDate: editingBillMeta.billDate,
          notes: billNotes.trim() || undefined,
          paymentReceived: numPaid,
          paymentMethod,
          items: billItems.map((i) => {
            const fullVariant = cleanCorruptedVariantPcs(
              formatVariantForLanguage(
                i.rawVariantName || i.variantName,
                i.pcs,
                'en',
                null,
                i.mrp
              )
            );
            return {
              productId: i.productId || null,
              productName: (i.rawProductName || i.productName).trim(),
              variantName: fullVariant || null,
              quantity: i.quantity,
              unitPrice: i.unitPrice,
              isPreviousPurchase: Boolean(i.isPreviousPurchase),
            };
          }),
        });

        if (!editRes.success) {
          toast.error(editRes.error || 'Failed to update bill.');
          return;
        }

        toast.success(`Bill ${editingBillMeta.billNumber} updated successfully!`);
        const richItems = billItems.map((b) => {
          const rawProd = b.rawProductName || b.productName;
          const rawVar = b.rawVariantName || b.variantName;
          return {
            productId: b.productId,
            productName: b.productName,
            productNameGu: b.productNameGu ?? null,
            rawProductName: rawProd,
            variantName: b.variantName,
            variantNameGu: b.variantNameGu ?? null,
            rawVariantName: rawVar,
            pcs: b.pcs,
            mrp: b.mrp || extractMrpNumber(null, rawVar) || null,
            quantity: b.quantity,
            unitPrice: b.unitPrice,
            totalPrice: b.quantity * b.unitPrice,
            isUnavailable: b.isUnavailable,
            includeUnavailablePrice: b.includeUnavailablePrice,
            isPreviousPurchase: Boolean(b.isPreviousPurchase),
            sourceDate: b.sourceDate || null,
          };
        });

        const preferredLayout: InvoiceLayoutMode = richItems.length > 10 ? 'double' : 'single';
        const invoicePayload = {
          billNumber: editingBillMeta.billNumber,
          billDate: editingBillMeta.billDate,
          customerName: activeProfile.customer.name,
          customerNameGu: activeProfile.customer.nameGu || null,
          customerPhone: activeProfile.customer.phone,
          customerAddress: activeProfile.customer.address || null,
          customerAddressGu: activeProfile.customer.addressGu || null,
          customerGstNumber: activeProfile.customer.gstNumber || null,
          items: richItems,
          subtotal,
          previousBalance,
          currentBillAmount,
          paymentReceived: numPaid,
          finalBalance,
          paymentMethod,
          settledAt: finalBalance <= 0 ? new Date().toISOString() : null,
          language: billLang,
          layoutMode: preferredLayout,
          notes: billNotes.trim() || undefined,
        };

        setCompletedInvoice(invoicePayload);
        setIsConfirmModalOpen(false);
        setIsMobileBillDrawerOpen(false);
        setEditingBillMeta(null);
        setBillItemsMap(new Map());
        setPaymentReceived('0');
        setPaymentMethod('PENDING');
        setBillNotes('');
        if (typeof window !== 'undefined') {
          window.history.replaceState({}, '', '/owner/billing');
        }
        profileCacheRef.current.delete(activeProfile.customer.id);
        const refreshed = await getCustomerBillingProfile(activeProfile.customer.id);
        if (refreshed) {
          profileCacheRef.current.set(activeProfile.customer.id, refreshed);
          setActiveProfile(refreshed);
        }
        return;
      }

      const res = await createBillingInvoice({
        customerId: activeProfile.customer.id,
        items: billItems.map((i) => {
          const fullVariant = cleanCorruptedVariantPcs(
            formatVariantForLanguage(
              i.rawVariantName || i.variantName,
              i.pcs,
              'en',
              null,
              i.mrp
            )
          );
          const isPriceExcluded = i.isUnavailable && i.includeUnavailablePrice === false;
          return {
            productId: i.productId,
            productName: (i.rawProductName || i.productName).trim(),
            variantName: fullVariant,
            quantity: i.quantity,
            unitPrice: i.unitPrice,
            isPriceExcluded: isPriceExcluded,
            isPreviousPurchase: Boolean(i.isPreviousPurchase),
            sourceDate: i.sourceDate || null,
          };
        }),
        paymentReceived: numPaid,
        paymentMethod,
        notes: billNotes.trim() || undefined,
        mergedChallanIds: loadedChallanIds.length > 0 ? loadedChallanIds : undefined,
      });

      if (res.success && res.invoice) {
        toast.success(`Bill ${res.invoice.billNumber} created successfully!`);

        const richItems = billItems.map((b) => {
          const rawProd = b.rawProductName || b.productName;
          const rawVar = b.rawVariantName || b.variantName;
          const cleanVar = extractBaseVariantName(rawVar);

          const resolvedProdGu =
            (b.productId ? productNameGuMap[b.productId] : null) ??
            productNameGuMap[rawProd] ??
            productNameGuMap[rawProd.toLowerCase().trim()] ??
            b.productNameGu ??
            null;

          const resolvedVarGu =
            (b.productId && cleanVar ? variantNameGuMap[`${b.productId}:::${cleanVar.toLowerCase().trim()}`] : null) ??
            (cleanVar ? variantNameGuMap[`${rawProd.toLowerCase().trim()}:::${cleanVar.toLowerCase().trim()}`] : null) ??
            (cleanVar ? (variantNameGuMap[cleanVar] ?? variantNameGuMap[cleanVar.toLowerCase().trim()]) : null) ??
            variantNameGuMap[`${rawProd}:::${rawVar}`] ??
            variantNameGuMap[rawVar] ??
            b.variantNameGu ??
            null;

          const isPriceExcluded = b.isUnavailable && b.includeUnavailablePrice === false;
          return {
            productId: b.productId,
            productName: b.productName,
            productNameGu: resolvedProdGu,
            rawProductName: rawProd,
            variantName: b.variantName,
            variantNameGu: resolvedVarGu,
            rawVariantName: rawVar,
            pcs: b.pcs,
            mrp: b.mrp || extractMrpNumber(null, rawVar) || null,
            quantity: b.quantity,
            unitPrice: b.unitPrice,
            totalPrice: b.quantity * b.unitPrice,
            isUnavailable: b.isUnavailable,
            includeUnavailablePrice: b.includeUnavailablePrice,
            isPreviousPurchase: Boolean(b.isPreviousPurchase),
            sourceDate: b.sourceDate || null,
          };
        });

        // Auto-download layout: If item count > 10 (with or without slip items), automatically use double column (compact 1-page)
        let preferredLayout: InvoiceLayoutMode = richItems.length > 10 ? 'double' : 'single';
        try {
          const savedL = localStorage.getItem(OWNER_PRINT_LAYOUT_STORAGE_KEY);
          if (savedL === 'double' || savedL === 'single') preferredLayout = savedL;
          if (richItems.length > 10) preferredLayout = 'double';
        } catch { }

        const resolvedCustNameGu =
          res.invoice.customerNameGu ||
          activeProfile.customer.nameGu ||
          customers.find((c) => c.id === activeProfile.customer.id)?.nameGu ||
          null;

        const resolvedCustAddressGu =
          res.invoice.customerAddressGu ||
          activeProfile.customer.addressGu ||
          customers.find((c) => c.id === activeProfile.customer.id)?.addressGu ||
          null;

        const resolvedCustGst =
          (res.invoice as any).customerGstNumber ||
          activeProfile.customer.gstNumber ||
          customers.find((c) => c.id === activeProfile.customer.id)?.gstNumber ||
          null;

        const invoicePayload = {
          ...res.invoice,
          customerName: res.invoice.customerName || activeProfile.customer.name,
          customerNameGu: resolvedCustNameGu,
          customerPhone: res.invoice.customerPhone || activeProfile.customer.phone,
          customerAddress: res.invoice.customerAddress || activeProfile.customer.address || null,
          customerAddressGu: resolvedCustAddressGu,
          customerGstNumber: resolvedCustGst,
          items: richItems,
          language: billLang,
          layoutMode: preferredLayout,
          notes: billNotes.trim() || undefined,
        };

        setCompletedInvoice(invoicePayload);
        setIsConfirmModalOpen(false);
        setIsMobileBillDrawerOpen(false);

        // Clear live draft items now that the invoice is saved cleanly in DB
        setBillItemsMap(new Map());
        setPaymentReceived('0');
        setPaymentMethod('PENDING');
        setBillNotes('');
        if (loadedChallanIds.length > 0) {
          setPendingChallans((prev) => prev.filter((c) => !loadedChallanIds.includes(c.id)));
          setLoadedChallanIds([]);
        }
        try {
          localStorage.removeItem(OWNER_LIVE_BILL_STORAGE_KEY);
        } catch { }

        // Automatically trigger PNG image download (and copy customer phone) in selected language
        void downloadInvoiceImage(invoicePayload).catch(() => { });

        // Refresh customer running balance & dropdown list entry
        const updatedProfile = await getCustomerBillingProfile(activeProfile.customer.id);
        if (updatedProfile) {
          profileCacheRef.current.set(activeProfile.customer.id, updatedProfile);
          setActiveProfile(updatedProfile);
        }
        if (updatedProfile) {
          setCustomers((prev) =>
            prev.map((c) =>
              c.id === updatedProfile.customer.id
                ? {
                  ...c,
                  currentBalance: updatedProfile.currentBalance,
                  currentDue: updatedProfile.currentDue,
                  currentCredit: updatedProfile.currentCredit,
                  totalBillsCount: c.totalBillsCount + 1,
                }
                : c
            )
          );
        }
      } else {
        toast.error(res.error || 'Failed to create bill.');
      }
    } catch (err: any) {
      console.error('Error committing bill:', err);
      toast.error(err?.message || 'Failed to create bill.');
    } finally {
      setIsSubmittingBill(false);
    }
  };

  // Start fresh bill
  const handleStartNewBill = () => {
    handleClearBill();
    setCompletedInvoice(null);
  };

  return (
    <div className={`space-y-4 font-sans ${completedInvoice ? 'pb-2 lg:pb-0' : 'pb-24 lg:pb-0'}`}>
      {/* CREATE NEW BILL */}
      {completedInvoice ? (
        /* BILL SUCCESS CARD — Centered & proportional, zero page scroll on mobile & web */
        <div className="min-h-[calc(100dvh-8.5rem)] lg:min-h-[calc(100vh-7rem)] flex items-center justify-center">
          <div className="bg-white p-3 sm:p-5 rounded-2xl border border-emerald-200 shadow-lg w-full max-w-4xl mx-auto space-y-3 animate-in zoom-in-95 duration-200">
          {/* Top Bar: Status + Bill # + Customer */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 border-b border-slate-100 pb-2 shrink-0">
            <div className="flex items-center justify-center sm:justify-start gap-2 flex-wrap">
              <div className="w-6 h-6 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-3.5 h-3.5" />
              </div>
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                Invoice Created
              </span>
              <h2 className="text-xs sm:text-sm font-black font-mono text-slate-900 break-all bg-slate-50 px-2 py-0.5 rounded-lg border border-slate-200">
                #{completedInvoice.billNumber.replace(/^#/, '')}
              </h2>
            </div>

            <p className="text-[11px] sm:text-xs text-slate-600 text-center sm:text-right truncate">
              Customer: <strong className="text-slate-900">{completedInvoice.customerName}</strong>
              {completedInvoice.customerPhone && (
                <span className="text-slate-500 font-mono ml-1">({ensureEnglishDigits(completedInvoice.customerPhone)})</span>
              )}
            </p>
          </div>

          {/* 4-Column Compact Financial Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-2 bg-slate-50 rounded-xl border border-slate-200 text-center shrink-0">
            <div className="min-w-0">
              <span className="block text-[9.5px] font-bold uppercase text-slate-500 truncate">Prev Due/Adv</span>
              <span className={`font-mono font-black text-xs sm:text-sm tabular-nums ${completedInvoice.previousBalance > 0 ? 'text-rose-600' : completedInvoice.previousBalance < 0 ? 'text-emerald-600' : 'text-slate-700'}`}>
                {completedInvoice.previousBalance > 0
                  ? `+₹${completedInvoice.previousBalance.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`
                  : completedInvoice.previousBalance < 0
                    ? `-₹${Math.abs(completedInvoice.previousBalance).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} Cr`
                    : '₹0'}
              </span>
            </div>
            <div className="min-w-0 sm:border-l border-slate-200 sm:px-1">
              <span className="block text-[9.5px] font-bold uppercase text-slate-500 truncate">Bill Total</span>
              <span className="font-mono font-black text-blue-700 text-xs sm:text-sm tabular-nums">
                ₹{completedInvoice.currentBillAmount.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
              </span>
            </div>
            <div className="min-w-0 sm:border-l border-slate-200 sm:px-1">
              <span className="block text-[9.5px] font-bold uppercase text-slate-500 truncate">
                Paid ({completedInvoice.paymentMethod})
              </span>
              <span className="font-mono font-black text-emerald-600 text-xs sm:text-sm tabular-nums">
                ₹{completedInvoice.paymentReceived.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
              </span>
            </div>
            <div className="min-w-0 sm:border-l border-slate-200 sm:px-1">
              <span className="block text-[9.5px] font-bold uppercase text-slate-500 truncate">Final Balance</span>
              <span className={`font-mono font-black text-xs sm:text-sm tabular-nums ${completedInvoice.finalBalance > 0 ? 'text-red-600' : completedInvoice.finalBalance < 0 ? 'text-emerald-600' : 'text-slate-900'}`}>
                {completedInvoice.finalBalance > 0
                  ? `₹${completedInvoice.finalBalance.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} Due`
                  : completedInvoice.finalBalance < 0
                    ? `₹${Math.abs(completedInvoice.finalBalance).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} Cr`
                    : '₹0 Settled'}
              </span>
            </div>
          </div>

          {/* Balanced 2-Column Actions Grid (Natural button heights, crisp on mobile & web) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-left">
            {/* Left Box: PDF & WhatsApp PNG */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-2.5 space-y-2">
              <p className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wider text-center">
                Download PDF &amp; Image (PNG)
              </p>

              <div className="grid grid-cols-2 gap-1.5">
                {/* 1. Single Column English */}
                <button
                  type="button"
                  onClick={() => {
                    const copiedPhone = downloadInvoicePdf({
                      ...completedInvoice,
                      language: 'en',
                      layoutMode: 'single',
                    });
                    if (copiedPhone) toast.success(`Copied ${copiedPhone} to clipboard!`);
                  }}
                  className="group px-2 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-900 hover:border-slate-900 hover:text-white transition-all active:scale-98 flex items-center gap-1.5 cursor-pointer text-left"
                  title="Standard 1-Column English Bill"
                >
                  <FileText className="w-3.5 h-3.5 text-slate-600 group-hover:text-white shrink-0" />
                  <span className="text-[11px] font-black text-slate-900 group-hover:text-white truncate">
                    1-Col EN PDF
                  </span>
                </button>

                {/* 2. Single Column Gujarati */}
                <button
                  type="button"
                  onClick={() => {
                    const copiedPhone = downloadInvoicePdf({
                      ...completedInvoice,
                      language: 'gu',
                      layoutMode: 'single',
                    });
                    if (copiedPhone) toast.success(`Copied ${copiedPhone} to clipboard!`);
                  }}
                  className="group px-2 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50/70 hover:bg-emerald-700 hover:border-emerald-700 hover:text-white transition-all active:scale-98 flex items-center gap-1.5 cursor-pointer text-left"
                  title="Standard 1-Column Gujarati Bill"
                >
                  <FileText className="w-3.5 h-3.5 text-emerald-700 group-hover:text-white shrink-0" />
                  <span className="text-[11px] font-black text-slate-900 group-hover:text-white truncate">
                    સિંગલ કૉલમ GU
                  </span>
                </button>

                {/* 3. Double Column English */}
                <button
                  type="button"
                  onClick={() => {
                    const copiedPhone = downloadInvoicePdf({
                      ...completedInvoice,
                      language: 'en',
                      layoutMode: 'double',
                    });
                    if (copiedPhone) toast.success(`Copied ${copiedPhone} to clipboard!`);
                  }}
                  className="group px-2 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50/70 hover:bg-indigo-700 hover:border-indigo-700 hover:text-white transition-all active:scale-98 flex items-center gap-1.5 cursor-pointer text-left"
                  title="Dense 2-Column English Bill to fit on 1 Page"
                >
                  <Columns2 className="w-3.5 h-3.5 text-indigo-700 group-hover:text-white shrink-0" />
                  <span className="text-[11px] font-black text-slate-900 group-hover:text-white truncate">
                    2-Col EN PDF
                  </span>
                </button>

                {/* 4. Double Column Gujarati */}
                <button
                  type="button"
                  onClick={() => {
                    const copiedPhone = downloadInvoicePdf({
                      ...completedInvoice,
                      language: 'gu',
                      layoutMode: 'double',
                    });
                    if (copiedPhone) toast.success(`Copied ${copiedPhone} to clipboard!`);
                  }}
                  className="group px-2 py-1.5 rounded-lg border border-teal-200 bg-teal-50/70 hover:bg-teal-700 hover:border-teal-700 hover:text-white transition-all active:scale-98 flex items-center gap-1.5 cursor-pointer text-left"
                  title="Dense 2-Column Gujarati Bill to fit on 1 Page"
                >
                  <Columns2 className="w-3.5 h-3.5 text-teal-700 group-hover:text-white shrink-0" />
                  <span className="text-[11px] font-black text-slate-900 group-hover:text-white truncate">
                    ડબલ કૉલમ GU
                  </span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  disabled={downloadingImageLang !== null}
                  onClick={async () => {
                    setDownloadingImageLang('en');
                    setDownloadedImageLang(null);
                    try {
                      const copiedPhone = await downloadInvoiceImage({
                        ...completedInvoice,
                        language: 'en',
                        layoutMode: (completedInvoice.items?.length || 0) > 10 ? 'double' : 'single',
                      });
                      setDownloadedImageLang('en');
                      setTimeout(() => setDownloadedImageLang(null), 1500);
                      toast.success(
                        copiedPhone
                          ? `Saved English Bill PNG & copied ${copiedPhone}!`
                          : 'Saved English Bill PNG Image!'
                      );
                    } catch {
                      toast.error('Failed to generate bill image.');
                    } finally {
                      setDownloadingImageLang(null);
                    }
                  }}
                  className={`py-1.5 px-2 rounded-lg border font-bold text-[11px] flex items-center justify-center gap-1 transition-all duration-200 cursor-pointer active:scale-95 ${downloadedImageLang === 'en'
                    ? 'border-emerald-400 bg-emerald-600 text-white shadow-sm animate-in zoom-in-95'
                    : downloadingImageLang === 'en'
                      ? 'border-amber-400 bg-amber-100 text-amber-900 animate-pulse'
                      : 'border-amber-200 bg-amber-50/70 hover:bg-amber-600 hover:border-amber-600 hover:text-white text-amber-900 disabled:opacity-50'
                    }`}
                >
                  {downloadedImageLang === 'en' ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 animate-in zoom-in-95" />
                      <span>Downloaded ✓</span>
                    </>
                  ) : downloadingImageLang === 'en' ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Generating...</span>
                    </>
                  ) : (
                    <>
                      <ImageIcon className="w-3.5 h-3.5" />
                      <span>Image (English)</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  disabled={downloadingImageLang !== null}
                  onClick={async () => {
                    setDownloadingImageLang('gu');
                    setDownloadedImageLang(null);
                    try {
                      const copiedPhone = await downloadInvoiceImage({
                        ...completedInvoice,
                        language: 'gu',
                        layoutMode: (completedInvoice.items?.length || 0) > 10 ? 'double' : 'single',
                      });
                      setDownloadedImageLang('gu');
                      setTimeout(() => setDownloadedImageLang(null), 1500);
                      toast.success(
                        copiedPhone
                          ? `Saved Gujarati Bill PNG & copied ${copiedPhone}!`
                          : 'Saved Gujarati Bill PNG Image!'
                      );
                    } catch {
                      toast.error('Failed to generate bill image.');
                    } finally {
                      setDownloadingImageLang(null);
                    }
                  }}
                  className={`py-1.5 px-2 rounded-lg border font-bold text-[11px] flex items-center justify-center gap-1 transition-all duration-200 cursor-pointer active:scale-95 ${downloadedImageLang === 'gu'
                    ? 'border-emerald-400 bg-emerald-600 text-white shadow-sm animate-in zoom-in-95'
                    : downloadingImageLang === 'gu'
                      ? 'border-amber-400 bg-amber-100 text-amber-900 animate-pulse'
                      : 'border-amber-200 bg-amber-50/70 hover:bg-amber-600 hover:border-amber-600 hover:text-white text-amber-900 disabled:opacity-50'
                    }`}
                >
                  {downloadedImageLang === 'gu' ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 animate-in zoom-in-95" />
                      <span>ડાઉનલોડ થયું ✓</span>
                    </>
                  ) : downloadingImageLang === 'gu' ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>બિલ બને છે...</span>
                    </>
                  ) : (
                    <>
                      <ImageIcon className="w-3.5 h-3.5" />
                      <span>ચિત્ર (ગુજરાતી PNG)</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Right Box: Bluetooth / Thermal Receipt Print */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-2.5 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                  Bluetooth / Thermal
                </p>
                <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[10px] font-extrabold">
                  <button
                    type="button"
                    onClick={() => setThermalPaperWidth(58)}
                    className={`px-2 py-0.5 rounded-md transition-colors cursor-pointer ${thermalPaperWidth === 58
                        ? 'bg-white text-slate-900 shadow-2xs'
                        : 'text-slate-500 hover:text-slate-800'
                      }`}
                  >
                    58mm
                  </button>
                  <button
                    type="button"
                    onClick={() => setThermalPaperWidth(80)}
                    className={`px-2 py-0.5 rounded-md transition-colors cursor-pointer ${thermalPaperWidth === 80
                        ? 'bg-white text-slate-900 shadow-2xs'
                        : 'text-slate-500 hover:text-slate-800'
                      }`}
                  >
                    80mm
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  disabled={isPrintingBluetooth}
                  onClick={async () => {
                    setIsPrintingBluetooth(true);
                    try {
                      const payload = { ...completedInvoice, language: 'en' as BillLanguage };
                      const res = await printViaBluetoothThermal(payload, thermalPaperWidth);
                      if (res.success) {
                        toast.success(`Printed English receipt (${thermalPaperWidth}mm) on Bluetooth printer!`);
                      } else if (res.fallbackNeeded) {
                        toast.info(res.error || `Opening ${thermalPaperWidth}mm thermal print view...`);
                        openThermalPrintWindow(payload, thermalPaperWidth);
                      } else if (res.error) {
                        toast.error(res.error);
                      }
                    } finally {
                      setIsPrintingBluetooth(false);
                    }
                  }}
                  className="py-1.5 px-2 rounded-xl border border-sky-200 bg-sky-50/80 hover:bg-sky-600 hover:border-sky-600 hover:text-white text-sky-900 font-bold text-[11px] flex items-center justify-center gap-1 transition-all cursor-pointer active:scale-95 disabled:opacity-50"
                >
                  {isPrintingBluetooth ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Bluetooth className="w-3.5 h-3.5" />
                  )}
                  <span>Bluetooth (EN)</span>
                </button>
                <button
                  type="button"
                  disabled={isPrintingBluetooth}
                  onClick={async () => {
                    setIsPrintingBluetooth(true);
                    try {
                      const payload = { ...completedInvoice, language: 'gu' as BillLanguage };
                      const res = await printViaBluetoothThermal(payload, thermalPaperWidth);
                      if (res.success) {
                        toast.success(`ગુજરાતી રસીદ (${thermalPaperWidth}mm) બ્લૂટૂથ પ્રિન્ટર પર પ્રિન્ટ થઈ!`);
                      } else if (res.fallbackNeeded) {
                        toast.info(res.error || `Opening Gujarati ${thermalPaperWidth}mm thermal print view...`);
                        openThermalPrintWindow(payload, thermalPaperWidth);
                      } else if (res.error) {
                        toast.error(res.error);
                      }
                    } finally {
                      setIsPrintingBluetooth(false);
                    }
                  }}
                  className="py-1.5 px-2 rounded-xl border border-emerald-200 bg-emerald-50/80 hover:bg-emerald-600 hover:border-emerald-600 hover:text-white text-emerald-900 font-bold text-[11px] flex items-center justify-center gap-1 transition-all cursor-pointer active:scale-95 disabled:opacity-50"
                >
                  {isPrintingBluetooth ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Bluetooth className="w-3.5 h-3.5" />
                  )}
                  <span>બ્લૂટૂથ (ગુજરાતી)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const ok = openThermalPrintWindow({ ...completedInvoice, language: 'en' }, thermalPaperWidth);
                    if (!ok) toast.error('Popup blocked. Allow popups to print thermal receipt.');
                  }}
                  className="py-1.5 px-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-800 hover:border-slate-800 hover:text-white text-slate-800 font-bold text-[11px] flex items-center justify-center gap-1 transition-all cursor-pointer active:scale-95"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Thermal (EN)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const ok = openThermalPrintWindow({ ...completedInvoice, language: 'gu' }, thermalPaperWidth);
                    if (!ok) toast.error('Popup blocked. Allow popups to print thermal receipt.');
                  }}
                  className="py-1.5 px-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-800 hover:border-slate-800 hover:text-white text-slate-800 font-bold text-[11px] flex items-center justify-center gap-1 transition-all cursor-pointer active:scale-95"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>થર્મલ (ગુજરાતી)</span>
                </button>
              </div>
            </div>
          </div>

          <div>
            <button
              type="button"
              onClick={handleStartNewBill}
              className="w-full py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-black text-xs flex items-center justify-center gap-1.5 shadow-md transition-all active:scale-98 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Create Another Bill</span>
            </button>
          </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* -------------------------------------------------------------
                2-COLUMN PARALLEL LAYOUT (Desktop: Left = Customer Dropdown + Search/Catalog, Right = Live Bill)
                Customer selector matches width of left catalog column so Live Bill spans full height beside it!
                ------------------------------------------------------------- */}
          <div className="flex flex-col lg:flex-row items-start gap-4 lg:h-[calc(100vh-7.5rem)] lg:overflow-hidden">
            {/* LEFT: CUSTOMER SELECTION + PRODUCTS CATALOG COLUMN */}
            <div className="flex-1 w-full min-w-0 space-y-3 lg:h-full lg:overflow-y-auto lg:pr-1">
              {/* SECTION 1: CUSTOMER SELECTION & PROFILE HEADER */}
              <div className={`relative ${isCustomerDropdownOpen ? 'z-50' : 'z-20'} bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200/90 shadow-2xs space-y-2.5`}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <User className="w-4 h-4 text-blue-600" />
                    <span className="font-extrabold text-xs sm:text-sm text-slate-800">
                      Step 1: Select Customer
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setIsNewCustomerModalOpen(true)}
                    className="text-xs font-bold text-blue-600 hover:text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 px-2.5 py-1 rounded-lg flex items-center gap-1 transition-all cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>New Customer</span>
                  </button>
                </div>

                {/* Searchable Dropdown Anchor */}
                <div className="relative">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setIsCustomerDropdownOpen(!isCustomerDropdownOpen)}
                      className="flex-1 min-w-0 text-left p-3 rounded-xl border border-slate-300 bg-slate-50/70 hover:bg-white focus:bg-white focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 flex items-center justify-between transition-all cursor-pointer"
                    >
                      {activeProfile ? (
                        <div className="min-w-0">
                          <p className="font-black text-sm text-slate-900 truncate">
                            {activeProfile.customer.name}
                            {activeProfile.customer.nameGu && (
                              <span className="text-xs font-semibold text-slate-500 ml-1.5 font-normal">
                                ({activeProfile.customer.nameGu})
                              </span>
                            )}
                          </p>
                          <p className="text-xs text-slate-500 font-mono">
                            {ensureEnglishDigits(activeProfile.customer.phone)} {activeProfile.customer.address ? `• ${activeProfile.customer.address}` : ''}
                            {activeProfile.customer.addressGu ? ` (${activeProfile.customer.addressGu})` : ''}
                          </p>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400 font-medium">
                          Search and select customer by name or phone...
                        </span>
                      )}
                      <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${isCustomerDropdownOpen ? 'rotate-180' : ''}`} />
                    </button>

                    {activeProfile && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleClearCustomer();
                        }}
                        className="h-11 px-3 rounded-xl border border-slate-200 bg-slate-100 hover:bg-red-50 hover:border-red-200 hover:text-red-600 text-slate-500 text-xs font-bold transition-all cursor-pointer flex items-center gap-1 shrink-0"
                        title="Clear selected customer"
                      >
                        <X className="w-4 h-4" />
                        <span className="hidden sm:inline">Clear</span>
                      </button>
                    )}
                  </div>

                  {/* Dropdown Menu */}
                  {isCustomerDropdownOpen && (
                    <div className="relative mt-2.5 bg-white border-2 border-blue-500 rounded-2xl shadow-xl z-50 overflow-hidden animate-in fade-in duration-100 max-h-80 flex flex-col">
                      <div className="p-2 border-b border-slate-100 bg-slate-50 flex items-center justify-between gap-2">
                        <div className="relative flex-1">
                          <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                          <input
                            type="text"
                            placeholder="Type customer or shop name / phone..."
                            value={customerSearch}
                            onChange={(e) => setCustomerSearch(e.target.value)}
                            className="w-full pl-8 pr-3 py-1.5 text-sm sm:text-xs rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-blue-500 font-medium placeholder:text-slate-500"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => setIsCustomerDropdownOpen(false)}
                          className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/80 transition-colors"
                          title="Close dropdown"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="overflow-y-auto divide-y divide-slate-100 flex-1">
                        {filteredCustomers.length === 0 ? (
                          <div className="p-4 text-center text-xs text-slate-400">
                            No matching customers found.
                          </div>
                        ) : (
                          filteredCustomers.map((c) => {
                            const isDue = c.currentBalance > 0;
                            const isCredit = c.currentBalance < 0;

                            return (
                              <button
                                key={c.id}
                                type="button"
                                onClick={() => handleSelectCustomer(c)}
                                className="w-full text-left p-2.5 hover:bg-blue-50/70 transition-colors flex items-center justify-between text-xs cursor-pointer"
                              >
                                <div>
                                  <p className="font-extrabold text-slate-900">
                                    {getCustomerDisplayName(c, lang === 'gu' ? 'gu' : 'en')}
                                  </p>
                                  <p className="text-[11px] text-slate-500 font-mono">
                                    {ensureEnglishDigits(c.phone)}
                                    {getCustomerDisplayAddress(c, lang === 'gu' ? 'gu' : 'en') && (
                                      <span className="text-slate-400 font-sans ml-1">
                                        • {getCustomerDisplayAddress(c, lang === 'gu' ? 'gu' : 'en')}
                                      </span>
                                    )}
                                  </p>
                                </div>
                                <div className="text-right">
                                  {isDue && (
                                    <span className="font-bold text-red-600 bg-red-50 border border-red-200 px-1.5 py-0.5 rounded text-[10px]">
                                      Due: ₹{c.currentDue.toLocaleString('en-IN')}
                                    </span>
                                  )}
                                  {isCredit && (
                                    <span className="font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded text-[10px]">
                                      Credit: ₹{c.currentCredit.toLocaleString('en-IN')}
                                    </span>
                                  )}
                                  {!isDue && !isCredit && (
                                    <span className="font-bold text-slate-400 text-[10px]">
                                      Settled (₹0)
                                    </span>
                                  )}
                                </div>
                              </button>
                            );
                          })
                        )}
                      </div>

                      <div className="p-2 border-t border-slate-100 bg-slate-50">
                        <button
                          type="button"
                          onClick={() => {
                            setIsCustomerDropdownOpen(false);
                            setIsNewCustomerModalOpen(true);
                          }}
                          className="w-full py-1.5 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>New Customer</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Customer Information Header */}
                {isLoadingProfile ? (
                  <div className="pt-2 border-t border-slate-100">
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/90 flex items-center justify-center gap-2.5 text-xs font-bold text-slate-600 animate-pulse">
                      <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                      <span>{lang === 'gu' ? 'ગ્રાહકનું ખાતું અને બેલેન્સ લોડ થઈ રહ્યું છે...' : 'Loading customer ledger & balance...'}</span>
                    </div>
                  </div>
                ) : activeProfile ? (
                  <div className="pt-2 border-t border-slate-100 space-y-3">
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/90 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="text-[10px] uppercase font-bold text-slate-400">Selected Customer</p>
                          <button
                            type="button"
                            onClick={handleClearCustomer}
                            className="text-[10px] font-bold text-slate-400 hover:text-red-600 transition-colors cursor-pointer"
                          >
                            (Deselect)
                          </button>
                        </div>
                        <h3 className="text-base font-black text-slate-900">
                          {getCustomerDisplayName(activeProfile.customer, lang === 'gu' ? 'gu' : 'en')}
                        </h3>
                        <p className="text-xs text-slate-600 font-medium mt-0.5 font-mono">
                          Phone: <strong>{ensureEnglishDigits(activeProfile.customer.phone)}</strong>
                          {getCustomerDisplayAddress(activeProfile.customer, lang === 'gu' ? 'gu' : 'en') &&
                            ` • ${getCustomerDisplayAddress(activeProfile.customer, lang === 'gu' ? 'gu' : 'en')}`}
                        </p>
                      </div>

                      <div className="text-left sm:text-right shrink-0">
                        <p className="text-[10px] uppercase font-bold text-slate-500">Current Account Balance</p>
                        {activeProfile.currentBalance > 0 ? (
                          <div className="mt-0.5">
                            <span className="text-lg font-black text-red-600 tabular-nums">
                              ₹{activeProfile.currentDue.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </span>
                            <span className="ml-1.5 text-[10px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-red-100 text-red-800 border border-red-200">
                              Outstanding Due
                            </span>
                          </div>
                        ) : activeProfile.currentBalance < 0 ? (
                          <div className="mt-0.5">
                            <span className="text-lg font-black text-emerald-600 tabular-nums">
                              ₹{activeProfile.currentCredit.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </span>
                            <span className="ml-1.5 text-[10px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-200">
                              Available Credit (Advance)
                            </span>
                          </div>
                        ) : (
                          <div className="mt-0.5">
                            <span className="text-lg font-black text-slate-700">₹0.00</span>
                            <span className="ml-1.5 text-[10px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-slate-200 text-slate-700">
                              Fully Settled
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Highlights Bar & Toggle Transactions */}
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2 flex-wrap text-xs">
                        <div className="px-2.5 py-1 rounded-lg bg-blue-50/70 border border-blue-100 font-bold text-slate-700">
                          Last Bill: {activeProfile.lastBillAmount !== null ? `₹${activeProfile.lastBillAmount.toLocaleString('en-IN')}` : 'None'}
                        </div>
                        <div className="px-2.5 py-1 rounded-lg bg-emerald-50/70 border border-emerald-100 font-bold text-slate-700">
                          Last Paid: {activeProfile.lastPaidAmount !== null ? `₹${activeProfile.lastPaidAmount.toLocaleString('en-IN')}` : 'None'}
                        </div>
                      </div>

                      {activeProfile.lastThreeTransactions.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setShowTransactions(!showTransactions)}
                          className="text-xs font-bold text-blue-600 hover:text-blue-700 flex items-center gap-1 cursor-pointer"
                        >
                          <span>{showTransactions ? 'Hide Recent History' : 'View Last 3 Transactions'}</span>
                          <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showTransactions ? 'rotate-180' : ''}`} />
                        </button>
                      )}
                    </div>

                    {/* Collapsible Last 3 Transactions */}
                    {showTransactions && activeProfile.lastThreeTransactions.length > 0 && (
                      <div className="border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100 text-xs animate-in fade-in duration-150">
                        {activeProfile.lastThreeTransactions.map((tx) => (
                          <div key={tx.id} className="p-2.5 bg-slate-50 flex items-center justify-between gap-2">
                            <div>
                              <span className="font-bold text-slate-900">{tx.refNumber}</span>
                              <span className={`ml-2 text-[10px] font-extrabold uppercase px-1.5 py-0.2 rounded border ${tx.type === 'BILL' ? 'bg-blue-50 text-blue-800 border-blue-200' : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                }`}>
                                {tx.type}
                              </span>
                              <p className="text-[10px] text-slate-400 mt-0.5">
                                {formatKolkataDateTime(tx.dateTime)}
                              </p>
                            </div>
                            <div className="text-right">
                              {tx.billAmount > 0 && (
                                <p className="font-black text-slate-900">
                                  Bill: ₹{tx.billAmount.toLocaleString('en-IN')}
                                </p>
                              )}
                              {tx.paidAmount > 0 && (
                                <p className="font-black text-emerald-600">
                                  Paid: ₹{tx.paidAmount.toLocaleString('en-IN')}
                                </p>
                              )}
                              <p className="text-[10px] text-slate-500 font-mono">
                                Bal: ₹{tx.newBalance.toLocaleString('en-IN')}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : null}
              </div>

              {/* Scroll anchor directly above sticky filter bar so search/category jumps straight to first product */}
              <div ref={billingCatalogTopRef} className="h-0 w-full" aria-hidden="true" />

              {/* Category Filter Pills & Search Bar (Docked flush below topbar on mobile & desktop, masked against bg-slate-50) */}
              <div className="sticky top-14 lg:top-0 z-30 bg-slate-50 pt-1.5 pb-1 -mx-3 px-3 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0">
                <div className="bg-white/98 backdrop-blur-md rounded-2xl border border-slate-200 shadow-xs p-2.5 sm:p-3 space-y-2">
                  {/* Sticky Selected Customer Strip */}
                  <div
                    className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl border text-xs ${activeProfile
                      ? 'bg-blue-50/80 border-blue-200/80 text-slate-900'
                      : 'bg-amber-50/70 border-amber-200/80 text-amber-900'
                      }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setIsCustomerDropdownOpen(true);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="flex items-center gap-1.5 min-w-0 flex-1 text-left cursor-pointer"
                      title={lang === 'gu' ? 'ગ્રાહક બદલવા ક્લિક કરો' : 'Click to select or change customer'}
                    >
                      <User
                        className={`w-3.5 h-3.5 shrink-0 ${activeProfile ? 'text-blue-600' : 'text-amber-600'
                          }`}
                      />
                      {activeProfile ? (
                        <div className="flex items-center gap-1.5 min-w-0 truncate">
                          <span className="font-extrabold text-slate-900 truncate">
                            {activeProfile.customer.name}
                          </span>
                          {activeProfile.customer.nameGu && (
                            <span className="hidden sm:inline text-[11px] font-medium text-slate-500 truncate">
                              ({activeProfile.customer.nameGu})
                            </span>
                          )}
                          <span className="text-[11px] font-mono text-slate-500 shrink-0">
                            • {ensureEnglishDigits(activeProfile.customer.phone)}
                          </span>
                        </div>
                      ) : (
                        <span className="font-semibold text-[11px] sm:text-xs truncate">
                          {lang === 'gu'
                            ? 'ગ્રાહક પસંદ કરેલ નથી — પસંદ કરવા ક્લિક કરો'
                            : 'No customer selected — Tap to select'}
                        </span>
                      )}
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setIsCustomerDropdownOpen(true);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="px-2 py-0.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-[10px] font-bold text-blue-700 cursor-pointer transition-colors"
                      >
                        {activeProfile
                          ? lang === 'gu'
                            ? 'બદલો'
                            : 'Change'
                          : lang === 'gu'
                            ? 'પસંદ કરો'
                            : 'Select'}
                      </button>
                      {activeProfile && (
                        <button
                          type="button"
                          onClick={handleClearCustomer}
                          className="p-0.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer transition-colors"
                          title={lang === 'gu' ? 'ગ્રાહક હટાવો' : 'Clear customer'}
                          aria-label="Clear customer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        scrollToFirstBillingProduct();
                      }}
                      className="relative flex-1"
                    >
                      <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        ref={billingSearchInputRef}
                        type="text"
                        placeholder={billingSearchPlaceholder}
                        title={billingSearchPlaceholder}
                        value={activeSearch}
                        onChange={(e) => setActiveSearch(e.target.value)}
                        className="w-full h-10 sm:h-9.5 box-border pl-9 pr-8 text-sm sm:text-sm rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 font-medium placeholder:text-slate-500"
                      />
                      {activeSearch && (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveSearch('');
                            scrollToFirstBillingProduct();
                          }}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs cursor-pointer"
                        >
                          ✕
                        </button>
                      )}
                    </form>

                    <button
                      type="button"
                      onClick={() => setIsNewProductModalOpen(true)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-2xs transition-all active:scale-95 cursor-pointer shrink-0"
                      title={lang === 'gu' ? 'નવી અથવા અન્ય પ્રોડક્ટ બિલમાં ઉમેરો' : 'Add custom/other product to bill'}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">{lang === 'gu' ? 'અન્ય / નવી પ્રોડક્ટ' : 'Other Product'}</span>
                      <span className="sm:hidden">{lang === 'gu' ? 'અન્ય' : 'New'}</span>
                    </button>

                    {(activeCategory || showInactiveOnly || activeSearch) && (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveCategory('');
                          setShowInactiveOnly(false);
                          setActiveSearch('');
                          scrollToFirstBillingProduct();
                        }}
                        className="px-2.5 py-1.5 text-xs font-bold text-red-600 bg-red-50 hover:bg-red-100 rounded-xl border border-red-200 shrink-0 cursor-pointer"
                        title={lang === 'gu' ? 'બધા ફિલ્ટર હટાવો' : 'Clear all filters'}
                      >
                        {lang === 'gu' ? 'ફિલ્ટર હટાવો' : 'Clear Filters'}
                      </button>
                    )}
                  </div>

                  {/* Horizontal Category Pills */}
                  <div className="flex items-center gap-1.5 overflow-x-auto py-1 text-xs no-scrollbar">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveCategory('');
                        setShowInactiveOnly(false);
                        setActiveSearch('');
                        scrollToFirstBillingProduct();
                      }}
                      className={`px-3.5 py-1.5 rounded-xl font-bold leading-[1.45] whitespace-nowrap transition-all cursor-pointer ${!activeCategory && !showInactiveOnly
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                    >
                      {lang === 'gu' ? 'બધી કેટેગરી' : 'All Categories'} ({billingProducts.length})
                    </button>

                    {/* Inactive Products Pill */}
                    <button
                      type="button"
                      onClick={() => {
                        setActiveCategory('');
                        setShowInactiveOnly((prev) => !prev);
                        setActiveSearch('');
                        scrollToFirstBillingProduct();
                      }}
                      className={`px-3 py-1.5 rounded-xl font-bold leading-[1.45] whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 ${showInactiveOnly
                        ? 'bg-amber-600 text-white shadow-xs font-black'
                        : 'bg-amber-50 text-amber-800 border border-amber-300 hover:bg-amber-100'
                        }`}
                    >
                      <span>{lang === 'gu' ? 'નિષ્ક્રિય' : 'Inactive'}</span>
                      <span className={`text-[10px] font-black px-1.5 py-0.5 rounded-full ${showInactiveOnly ? 'bg-white/30 text-white' : 'bg-amber-200 text-amber-900'}`}>
                        {billingProducts.filter((p) => !p.isActive).length}
                      </span>
                    </button>

                    {(() => {
                      const seen = new Set<string>();
                      const pills: Array<{ key: string; title: string; count: number }> = [];
                      for (const cat of categories) {
                        const groupName = filterGroupMap[cat]?.trim();
                        const key = groupName || cat;
                        if (seen.has(key)) continue;
                        seen.add(key);
                        const title = groupName
                          ? (lang === 'gu' ? (filterGroupGuMap[groupName] || groupName) : groupName)
                          : getCategoryName(cat, lang, categoryGuMap);
                        const count = billingProducts.filter((p) => {
                          if (!p.category) return false;
                          return groupName
                            ? (p.category === groupName || filterGroupMap[p.category] === groupName)
                            : p.category === cat;
                        }).length;
                        pills.push({ key, title, count });
                      }
                      return pills.map((pill) => {
                        const isSelected = activeCategory === pill.key;
                        return (
                          <button
                            key={pill.key}
                            type="button"
                            onClick={() => {
                              setActiveCategory(isSelected ? '' : pill.key);
                              setActiveSearch('');
                              scrollToFirstBillingProduct();
                            }}
                            className={`px-3.5 py-1.5 rounded-xl font-bold leading-[1.45] whitespace-nowrap transition-all cursor-pointer ${isSelected
                              ? 'bg-blue-600 text-white shadow-xs'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                              }`}
                          >
                            {pill.title} ({pill.count})
                          </button>
                        );
                      });
                    })()}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs font-bold text-slate-600 px-1">
                <span>
                  Showing {filteredProducts.length} of {billingProducts.length} products
                </span>
                {activeProfile && (
                  <span className="text-blue-700">
                    Billing for: <strong>{activeProfile.customer.name}</strong>
                  </span>
                )}
              </div>

              {filteredProducts.length === 0 ? (
                <div className="p-8 sm:p-12 text-center bg-white rounded-2xl border border-slate-200 space-y-3">
                  <p className="font-bold text-slate-700 text-sm">
                    {lang === 'gu' ? 'કોઈ પ્રોડક્ટ મળી નથી' : 'No products found'}
                  </p>
                  <p className="text-xs text-slate-400 max-w-sm mx-auto">
                    {activeSearch
                      ? (lang === 'gu'
                        ? `"${activeSearch}" કેટલોગમાં નથી મળ્યું? તમે તેને અન્ય/નવી આઇટમ તરીકે સીધું બિલમાં ઉમેરી શકો છો.`
                        : `"${activeSearch}" not found in catalog? You can add it directly to this bill.`)
                      : (lang === 'gu'
                        ? 'ફિલ્ટર ક્લીઅર કરો અથવા નવી પ્રોડક્ટ ઉમેરો.'
                        : 'Try clearing your search query or add a missing item.')}
                  </p>
                  <button
                    type="button"
                    onClick={() => setIsNewProductModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-md transition-all active:scale-95 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{lang === 'gu' ? 'અન્ય / નવી પ્રોડક્ટ ઉમેરો' : 'Add Other / New Product'}</span>
                  </button>
                </div>
              ) : (
                <div
                  ref={gridRef}
                  className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-2.5"
                >
                  {filteredProducts.map((product, idx) => {
                    const layout = rowLayoutMap[product.id];
                    const safeCols = Math.max(1, gridCols);
                    const rowKey = `${safeCols}:${Math.floor(idx / safeCols)}`;
                    return (
                      <div key={product.id} className="h-full">
                        <BillingProductCard
                          product={product}
                          categoryGuMap={categoryGuMap}
                          maxVisibleVariants={layout?.maxVisibleVariants}
                          reserveTwoLineTitle={layout?.reserveTwoLineTitle}
                          isRowExpanded={Boolean(expandedRows[rowKey])}
                          onToggleRowVariants={() =>
                            setExpandedRows((prev) => ({ ...prev, [rowKey]: !prev[rowKey] }))
                          }
                          getItemQuantity={getItemQuantity}
                          onAddItem={handleAddItem}
                          onUpdateQuantity={handleUpdateQuantity}
                          onSetQuantity={handleSetQuantity}
                          onAddCustomVariant={(prod) => {
                            setAdHocPresetProduct({
                              name: prod.name,
                              nameGu: prod.nameGu,
                              category: prod.category,
                            });
                            setIsNewProductModalOpen(true);
                          }}
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* RIGHT: PARALLEL LIVE BILL PANEL (Desktop >= lg: locked full height beside Customer + Catalog column) */}
            <aside ref={liveBillAsideRef} className="hidden lg:block w-[340px] xl:w-[385px] 2xl:w-[420px] shrink-0 lg:h-full z-20 self-stretch">
              <BillingLiveBillPanel
                items={billItems}
                activeProfile={activeProfile}
                customers={customers}
                onSelectCustomer={handleSelectCustomer}
                onClearCustomer={handleClearCustomer}
                onOpenNewCustomerModal={() => setIsNewCustomerModalOpen(true)}
                onOpenNewProductModal={() => setIsNewProductModalOpen(true)}
                isLoadingProfile={isLoadingProfile}
                billLang={billLang}
                setBillLang={setBillLang}
                paymentReceived={paymentReceived}
                setPaymentReceived={setPaymentReceived}
                paymentMethod={paymentMethod}
                setPaymentMethod={setPaymentMethod}
                billNotes={billNotes}
                setBillNotes={setBillNotes}
                onUpdateQuantity={handleUpdateQuantity}
                onSetQuantity={handleSetQuantity}
                onUpdatePrice={handleUpdatePrice}
                onRemoveItem={handleRemoveItem}
                onClearBill={handleClearBill}
                onReviewBill={handleReviewBill}
                onToggleUnavailable={handleToggleUnavailable}
                onToggleIncludePrice={handleToggleIncludePrice}
                pendingChallans={pendingChallans}
                isLoadingChallans={isLoadingChallans}
                isSavingChallan={isSavingChallan}
                loadedChallanIds={loadedChallanIds}
                isSlipMode={isSlipMode}
                onToggleSlipMode={handleToggleSlipMode}
                onSavePendingChallan={handleSavePendingChallan}
                onLoadPendingChallan={handleLoadPendingChallan}
                onDeletePendingChallan={handleDeletePendingChallan}
                onEditPreviousDue={handleEditPreviousDue}
                isEditingBill={Boolean(editingBillMeta)}
                onCancelEditBill={() => {
                  setEditingBillMeta(null);
                  setBillItemsMap(new Map());
                  setPaymentReceived('0');
                  setBillNotes('');
                  if (typeof window !== 'undefined') {
                    window.history.replaceState({}, '', '/owner/billing');
                  }
                }}
                maxHeightPx="100%"
              />
            </aside>
          </div>

          {/* -------------------------------------------------------------
                MOBILE FLOATING SUMMARY BAR & DRAWER (< lg)
                Positioned comfortably above Owner Bottom Navbar!
                ------------------------------------------------------------- */}
          {totalQuantity > 0 && (
            <FloatingBillBar
              title={
                activeProfile
                  ? getCustomerDisplayName(activeProfile.customer, lang === 'gu' ? 'gu' : 'en')
                  : lang === 'gu'
                    ? 'હોલસેલ બિલ'
                    : 'Wholesale Bill'
              }
              subtitle={`${totalQuantity} ${lang === 'gu' ? 'નંગ' : 'units'} • ₹${subtotal.toLocaleString('en-IN')}`}
              actionLabel={lang === 'gu' ? 'બિલ જુઓ' : 'View Bill'}
              onClick={() => setIsMobileBillDrawerOpen(true)}
              positionClassName="bottom-[calc(4.2rem+env(safe-area-inset-bottom,0px))] left-3 right-3"
            />
          )}

          {/* Mobile Slide-up Drawer for Live Bill */}
          {isMobileBillDrawerOpen && (
            <div className="lg:hidden fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end justify-center animate-in fade-in duration-200">
              <div
                className="fixed inset-0"
                onClick={() => setIsMobileBillDrawerOpen(false)}
              />
              <div className="relative w-full max-w-lg bg-white rounded-t-3xl shadow-2xl overflow-hidden z-10 max-h-[92vh] flex flex-col animate-in slide-in-from-bottom duration-200">
                <BillingLiveBillPanel
                  items={billItems}
                  activeProfile={activeProfile}
                  customers={customers}
                  onSelectCustomer={handleSelectCustomer}
                  onClearCustomer={handleClearCustomer}
                  onOpenNewCustomerModal={() => {
                    setIsMobileBillDrawerOpen(false);
                    setIsNewCustomerModalOpen(true);
                  }}
                  onOpenNewProductModal={() => {
                    setIsMobileBillDrawerOpen(false);
                    setIsNewProductModalOpen(true);
                  }}
                  isLoadingProfile={isLoadingProfile}
                  billLang={billLang}
                  setBillLang={setBillLang}
                  paymentReceived={paymentReceived}
                  setPaymentReceived={setPaymentReceived}
                  paymentMethod={paymentMethod}
                  setPaymentMethod={setPaymentMethod}
                  billNotes={billNotes}
                  setBillNotes={setBillNotes}
                  onUpdateQuantity={handleUpdateQuantity}
                  onSetQuantity={handleSetQuantity}
                  onUpdatePrice={handleUpdatePrice}
                  onRemoveItem={handleRemoveItem}
                  onClearBill={handleClearBill}
                  onReviewBill={handleReviewBill}
                  onToggleUnavailable={handleToggleUnavailable}
                  onToggleIncludePrice={handleToggleIncludePrice}
                  pendingChallans={pendingChallans}
                  isLoadingChallans={isLoadingChallans}
                  isSavingChallan={isSavingChallan}
                  loadedChallanIds={loadedChallanIds}
                  isSlipMode={isSlipMode}
                  onToggleSlipMode={handleToggleSlipMode}
                  onSavePendingChallan={handleSavePendingChallan}
                  onLoadPendingChallan={handleLoadPendingChallan}
                  onDeletePendingChallan={handleDeletePendingChallan}
                  isEditingBill={Boolean(editingBillMeta)}
                  onCancelEditBill={() => {
                    setEditingBillMeta(null);
                    setBillItemsMap(new Map());
                    setPaymentReceived('0');
                    setBillNotes('');
                    if (typeof window !== 'undefined') {
                      window.history.replaceState({}, '', '/owner/billing');
                    }
                  }}
                  onEditPreviousDue={handleEditPreviousDue}
                  isModal={true}
                  onCloseModal={() => setIsMobileBillDrawerOpen(false)}
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modals */}
      <NewCustomerModal
        isOpen={isNewCustomerModalOpen}
        onClose={() => setIsNewCustomerModalOpen(false)}
        existingCustomers={customers}
        onSelectExistingCustomer={(existingCust) => {
          handleSelectCustomer(existingCust);
        }}
        onCustomerCreated={(newCust) => {
          setCustomers([newCust, ...customers]);
          handleSelectCustomer(newCust);
        }}
      />

      <AddAdHocProductModal
        isOpen={isNewProductModalOpen}
        onClose={() => {
          setIsNewProductModalOpen(false);
          setAdHocPresetProduct(null);
        }}
        categories={categories}
        categoryGuMap={categoryGuMap}
        existingProducts={billingProducts}
        billLang={billLang}
        initialProduct={adHocPresetProduct}
        onProductCreated={handleAddAdHocProduct}
      />

      {activeProfile && (
        <BillConfirmationModal
          isOpen={isConfirmModalOpen}
          onClose={() => setIsConfirmModalOpen(false)}
          onConfirm={handleConfirmAndFinalizeBill}
          isConfirming={isSubmittingBill}
          customerName={getCustomerDisplayName(activeProfile.customer, billLang)}
          customerPhone={activeProfile.customer.phone}
          customerAddress={getCustomerDisplayAddress(activeProfile.customer, billLang)}
          items={billItems}
          subtotal={subtotal}
          previousBalance={previousBalance}
          currentBillAmount={currentBillAmount}
          paymentReceived={numPaid}
          finalBalance={finalBalance}
          paymentMethod={paymentMethod}
          billLang={billLang}
          setBillLang={setBillLang}
        />
      )}
    </div>
  );
}
