import type { ProductRecord } from '@/lib/products';
import type { GoogleSheetRecord } from '@/lib/googleSheetActions';
import { DEFAULT_SHOP_SETTINGS, type ShopSettingsData } from '@/lib/shopSettings';
import type { SerializedOwnerRow } from '@/lib/passwordPolicy';

export function isDummyMode(): boolean {
  return (
    process.env.NODE_ENV !== 'production' &&
    !process.env.DATABASE_URL?.trim()
  );
}

export interface DummyCustomer {
  id: string;
  name: string;
  nameGu: string | null;
  phone: string;
  address: string | null;
  addressGu: string | null;
  gstNumber: string | null;
  notes: string | null;
  createdAt: string;
  totalDue: number;
  totalJama: number;
  totalBilled: number;
  totalPaid: number;
  totalBillsCount: number;
  pendingBillsCount: number;
  recentBillDate: string | null;
  recentBillAmount: number | null;
  portalEnabled: boolean;
  portalPinPlain: string | null;
  portalShareToken: string | null;
}

export interface DummyBillItem {
  id: string;
  productId: string | null;
  productName: string;
  productNameGu: string | null;
  variantName: string | null;
  variantNameGu: string | null;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  isPreviousPurchase: boolean;
  sourceDate: string | null;
}

export interface DummyBillEntry {
  entryType: 'BILL';
  id: string;
  billNumber: string;
  billDate: string;
  isInvoice: boolean;
  customer: {
    id: string;
    name: string;
    nameGu: string | null;
    phone: string;
    address: string | null;
    addressGu: string | null;
    gstNumber: string | null;
  };
  isActive: boolean;
  totalAmount: number;
  subtotal: number;
  previousBalance: number;
  paymentReceived: number;
  finalBalance: number;
  runningBalance: number;
  settledAmount: number;
  paymentMethod: string;
  status: 'PAID' | 'PARTIAL' | 'PENDING';
  settledAt: string | null;
  notes: string | null;
  attachmentUrl: string | null;
  itemCount: number;
  items: DummyBillItem[];
}

export interface DevDummyStore {
  shopSettings: ShopSettingsData;
  products: ProductRecord[];
  productCostPrices: Record<string, { costPrice: number | null; variants: Array<{ costPrice: number | null }> }>;
  categoryGuMap: Record<string, string>;
  customers: DummyCustomer[];
  bills: DummyBillEntry[];
  sheets: GoogleSheetRecord[];
  owners: SerializedOwnerRow[];
}

const nowIso = () => new Date().toISOString();
const daysAgoIso = (days: number) => new Date(Date.now() - days * 86400_000).toISOString();

function createInitialStore(): DevDummyStore {
  const products: ProductRecord[] = [
    {
      id: 'dummy-prod-1',
      name: 'Galaxy Pro 5G Smartphone',
      nameGu: 'ગેલેક્સી પ્રો 5G સ્માર્ટફોન',
      category: 'Mobiles',
      description: 'Flagship 5G smartphone with AMOLED display',
      price: 24999,
      imageUrl: '/demo/mobile.jpg',
      imagePublicId: null,
      variants: [
        { name: '128 GB / 8 GB RAM', nameGu: '128 GB / 8 GB રેમ', price: 24999, costPrice: 21500, isActive: true, order: 1 },
        { name: '256 GB / 12 GB RAM', nameGu: '256 GB / 12 GB રેમ', price: 28999, costPrice: 25200, isActive: true, order: 2 },
      ],
      isActive: true,
      createdAt: daysAgoIso(10),
      updatedAt: daysAgoIso(1),
    },
    {
      id: 'dummy-prod-2',
      name: 'Inverter Split Air Conditioner',
      nameGu: 'ઇન્વર્ટર સ્પ્લિટ AC',
      category: 'Air Conditioners',
      description: '5-Star dual inverter split AC with copper condenser',
      price: 34500,
      imageUrl: '/demo/ac.jpg',
      imagePublicId: null,
      variants: [
        { name: '1.5 Ton (3 Star)', nameGu: '1.5 ટન (3 સ્ટાર)', price: 34500, costPrice: 30200, isActive: true, order: 1 },
        { name: '1.5 Ton (5 Star)', nameGu: '1.5 ટન (5 સ્ટાર)', price: 39900, costPrice: 35000, isActive: true, order: 2 },
      ],
      isActive: true,
      createdAt: daysAgoIso(9),
      updatedAt: daysAgoIso(2),
    },
    {
      id: 'dummy-prod-3',
      name: '4K Ultra HD Smart LED TV',
      nameGu: '4K સ્માર્ટ LED ટીવી',
      category: 'Electronics',
      description: 'Bezel-less 4K HDR Google TV',
      price: 32990,
      imageUrl: '/demo/tv.jpg',
      imagePublicId: null,
      variants: [
        { name: '43 Inch 4K', nameGu: '43 ઇંચ 4K', price: 25990, costPrice: 22000, isActive: true, order: 1 },
        { name: '55 Inch 4K', nameGu: '55 ઇંચ 4K', price: 38990, costPrice: 33500, isActive: true, order: 2 },
      ],
      isActive: true,
      createdAt: daysAgoIso(8),
      updatedAt: daysAgoIso(2),
    },
    {
      id: 'dummy-prod-4',
      name: 'Wireless ANC Headphones',
      nameGu: 'વાયરલેસ હેડફોન',
      category: 'Electronics',
      description: 'Active noise cancelling Bluetooth over-ear headphones',
      price: 3499,
      imageUrl: '/demo/headphones.jpg',
      imagePublicId: null,
      variants: [
        { name: 'Matte Black', nameGu: 'મેટ બ્લેક', price: 3499, costPrice: 2650, isActive: true, order: 1 },
        { name: 'Silver Edition', nameGu: 'સિલ્વર એડિશન', price: 3799, costPrice: 2900, isActive: true, order: 2 },
      ],
      isActive: true,
      createdAt: daysAgoIso(7),
      updatedAt: daysAgoIso(3),
    },
    {
      id: 'dummy-prod-5',
      name: 'Front Load Washing Machine',
      nameGu: 'ફ્રન્ટ લોડ વોશિંગ મશીન',
      category: 'Home Appliances',
      description: 'Fully automatic steam wash inverter washing machine',
      price: 27490,
      imageUrl: '/demo/washing-machine.jpg',
      imagePublicId: null,
      variants: [
        { name: '7 Kg Silver', nameGu: '7 કિલો સિલ્વર', price: 27490, costPrice: 23800, isActive: true, order: 1 },
        { name: '8 Kg Silver', nameGu: '8 કિલો સિલ્વર', price: 31990, costPrice: 27500, isActive: true, order: 2 },
      ],
      isActive: true,
      createdAt: daysAgoIso(6),
      updatedAt: daysAgoIso(1),
    },
    {
      id: 'dummy-prod-6',
      name: 'Fast 20000mAh Power Bank (Old)',
      nameGu: 'ફાસ્ટ પાવર બેંક (જૂનું મોડલ)',
      category: 'Mobiles',
      description: 'Inactive sample item with variants',
      price: 1499,
      imageUrl: '/demo/mobile.jpg',
      imagePublicId: null,
      variants: [
        { name: '20000mAh Black', nameGu: '20000mAh બ્લેક', price: 1499, costPrice: 1100, isActive: true, order: 1 },
        { name: '10000mAh Slim', nameGu: '10000mAh સ્લિમ', price: 999, costPrice: 750, isActive: false, order: 2 },
      ],
      isActive: false,
      createdAt: daysAgoIso(15),
      updatedAt: daysAgoIso(5),
    },
  ];

  const customers: DummyCustomer[] = [
    {
      id: 'dummy-cust-1',
      name: 'Ramesh Patel',
      nameGu: 'રમેશ પટેલ',
      phone: '9876543210',
      address: 'Main Bazaar, Shop 12',
      addressGu: 'મેઈન બજાર, દુકાન ૧૨',
      gstNumber: null,
      notes: 'Regular customer (Demo)',
      createdAt: daysAgoIso(20),
      totalDue: 17998,
      totalJama: 0,
      totalBilled: 62998,
      totalPaid: 45000,
      totalBillsCount: 2,
      pendingBillsCount: 2,
      recentBillDate: daysAgoIso(1),
      recentBillAmount: 28498,
      portalEnabled: true,
      portalPinPlain: '1234',
      portalShareToken: 'demo-token-ramesh',
    },
    {
      id: 'dummy-cust-2',
      name: 'Mahesh Shah',
      nameGu: 'મહેશ શાહ',
      phone: '9898989898',
      address: 'Station Road',
      addressGu: 'સ્ટેશન રોડ',
      gstNumber: '24ABCDE1234F1Z5',
      notes: 'Always settles on time',
      createdAt: daysAgoIso(18),
      totalDue: 0,
      totalJama: 0,
      totalBilled: 25990,
      totalPaid: 25990,
      totalBillsCount: 1,
      pendingBillsCount: 0,
      recentBillDate: daysAgoIso(2),
      recentBillAmount: 25990,
      portalEnabled: false,
      portalPinPlain: null,
      portalShareToken: null,
    },
    {
      id: 'dummy-cust-3',
      name: 'Suresh Mehta',
      nameGu: 'સુરેશ મહેતા',
      phone: '9725012345',
      address: 'Ring Road',
      addressGu: 'રિંગ રોડ',
      gstNumber: null,
      notes: 'Advance deposit ₹510',
      createdAt: daysAgoIso(12),
      totalDue: 0,
      totalJama: 510,
      totalBilled: 27490,
      totalPaid: 28000,
      totalBillsCount: 1,
      pendingBillsCount: 0,
      recentBillDate: daysAgoIso(3),
      recentBillAmount: 27490,
      portalEnabled: false,
      portalPinPlain: null,
      portalShareToken: null,
    },
  ];

  const bills: DummyBillEntry[] = [
    {
      entryType: 'BILL',
      id: 'dummy-bill-1',
      billNumber: 'BILL_RameshPatel_23122026_113000',
      billDate: daysAgoIso(1),
      isInvoice: true,
      customer: {
        id: 'dummy-cust-1',
        name: 'Ramesh Patel',
        nameGu: 'રમેશ પટેલ',
        phone: '9876543210',
        address: 'Main Bazaar, Shop 12',
        addressGu: 'મેઈન બજાર, દુકાન ૧૨',
        gstNumber: null,
      },
      isActive: true,
      totalAmount: 28498,
      subtotal: 28498,
      previousBalance: 14500,
      paymentReceived: 25000,
      finalBalance: 17998,
      runningBalance: 17998,
      settledAmount: 25000,
      paymentMethod: 'UPI',
      status: 'PARTIAL',
      settledAt: daysAgoIso(1),
      notes: 'Partial UPI payment with slip attached',
      attachmentUrl: '/logo.svg',
      itemCount: 2,
      items: [
        {
          id: 'dummy-bi-1',
          productId: 'dummy-prod-1',
          productName: 'Galaxy Pro 5G Smartphone',
          productNameGu: 'ગેલેક્સી પ્રો 5G સ્માર્ટફોન',
          variantName: '128 GB / 8 GB RAM',
          variantNameGu: '128 GB / 8 GB રેમ',
          quantity: 1,
          unitPrice: 24999,
          totalPrice: 24999,
          isPreviousPurchase: false,
          sourceDate: null,
        },
        {
          id: 'dummy-bi-2',
          productId: 'dummy-prod-4',
          productName: 'Wireless ANC Headphones',
          productNameGu: 'વાયરલેસ હેડફોન',
          variantName: 'Matte Black',
          variantNameGu: 'મેટ બ્લેક',
          quantity: 1,
          unitPrice: 3499,
          totalPrice: 3499,
          isPreviousPurchase: false,
          sourceDate: null,
        },
      ],
    },
    {
      entryType: 'BILL',
      id: 'dummy-bill-2',
      billNumber: 'BILL_RameshPatel_20122026_101500',
      billDate: daysAgoIso(4),
      isInvoice: false,
      customer: {
        id: 'dummy-cust-1',
        name: 'Ramesh Patel',
        nameGu: 'રમેશ પટેલ',
        phone: '9876543210',
        address: 'Main Bazaar, Shop 12',
        addressGu: 'મેઈન બજાર, દુકાન ૧૨',
        gstNumber: null,
      },
      isActive: true,
      totalAmount: 34500,
      subtotal: 34500,
      previousBalance: 0,
      paymentReceived: 20000,
      finalBalance: 14500,
      runningBalance: 14500,
      settledAmount: 20000,
      paymentMethod: 'CASH',
      status: 'PENDING',
      settledAt: null,
      notes: 'Credit bill — balance due in 7 days',
      attachmentUrl: null,
      itemCount: 1,
      items: [
        {
          id: 'dummy-bi-3',
          productId: 'dummy-prod-2',
          productName: 'Inverter Split Air Conditioner',
          productNameGu: 'ઇન્વર્ટર સ્પ્લિટ AC',
          variantName: '1.5 Ton (3 Star)',
          variantNameGu: '1.5 ટન (3 સ્ટાર)',
          quantity: 1,
          unitPrice: 34500,
          totalPrice: 34500,
          isPreviousPurchase: false,
          sourceDate: null,
        },
      ],
    },
    {
      entryType: 'BILL',
      id: 'dummy-bill-3',
      billNumber: 'BILL_MaheshShah_22122026_154500',
      billDate: daysAgoIso(2),
      isInvoice: true,
      customer: {
        id: 'dummy-cust-2',
        name: 'Mahesh Shah',
        nameGu: 'મહેશ શાહ',
        phone: '9898989898',
        address: 'Station Road',
        addressGu: 'સ્ટેશન રોડ',
        gstNumber: '24ABCDE1234F1Z5',
      },
      isActive: true,
      totalAmount: 25990,
      subtotal: 25990,
      previousBalance: 0,
      paymentReceived: 25990,
      finalBalance: 0,
      runningBalance: 0,
      settledAmount: 25990,
      paymentMethod: 'CASH',
      status: 'PAID',
      settledAt: daysAgoIso(2),
      notes: 'Paid in full (Cash, no slip)',
      attachmentUrl: null,
      itemCount: 1,
      items: [
        {
          id: 'dummy-bi-4',
          productId: 'dummy-prod-3',
          productName: '4K Ultra HD Smart LED TV',
          productNameGu: '4K સ્માર્ટ LED ટીવી',
          variantName: '43 Inch 4K',
          variantNameGu: '43 ઇંચ 4K',
          quantity: 1,
          unitPrice: 25990,
          totalPrice: 25990,
          isPreviousPurchase: false,
          sourceDate: null,
        },
      ],
    },
    {
      entryType: 'BILL',
      id: 'dummy-bill-4',
      billNumber: 'BILL_SureshMehta_21122026_092000',
      billDate: daysAgoIso(3),
      isInvoice: true,
      customer: {
        id: 'dummy-cust-3',
        name: 'Suresh Mehta',
        nameGu: 'સુરેશ મહેતા',
        phone: '9725012345',
        address: 'Ring Road',
        addressGu: 'રિંગ રોડ',
        gstNumber: null,
      },
      isActive: true,
      totalAmount: 27490,
      subtotal: 27490,
      previousBalance: 0,
      paymentReceived: 28000,
      finalBalance: -510,
      runningBalance: -510,
      settledAmount: 27490,
      paymentMethod: 'BANK_TRANSFER',
      status: 'PAID',
      settledAt: daysAgoIso(3),
      notes: 'Paid with bank slip + ₹510 advance',
      attachmentUrl: '/logo.svg',
      itemCount: 1,
      items: [
        {
          id: 'dummy-bi-5',
          productId: 'dummy-prod-5',
          productName: 'Front Load Washing Machine',
          productNameGu: 'ફ્રન્ટ લોડ વોશિંગ મશીન',
          variantName: '7 Kg Silver',
          variantNameGu: '7 કિલો સિલ્વર',
          quantity: 1,
          unitPrice: 27490,
          totalPrice: 27490,
          isPreviousPurchase: false,
          sourceDate: null,
        },
      ],
    },
  ];

  const sheets: GoogleSheetRecord[] = [
    {
      id: 'dummy-sheet-1',
      name: 'Daily Price List (Demo)',
      url: 'https://docs.google.com/spreadsheets',
      notes: 'Sample sheet for preview mode',
      createdAt: daysAgoIso(5),
      updatedAt: nowIso(),
    },
    {
      id: 'dummy-sheet-2',
      name: 'Supplier Stock Register (Demo)',
      url: 'https://docs.google.com/spreadsheets',
      notes: 'Sample inventory sheet',
      createdAt: daysAgoIso(2),
      updatedAt: nowIso(),
    },
  ];

  return {
    shopSettings: { ...DEFAULT_SHOP_SETTINGS },
    products,
    productCostPrices: {
      'dummy-prod-1': { costPrice: 21500, variants: [{ costPrice: 21500 }, { costPrice: 25200 }] },
      'dummy-prod-2': { costPrice: 30200, variants: [{ costPrice: 30200 }, { costPrice: 35000 }] },
      'dummy-prod-3': { costPrice: 22000, variants: [{ costPrice: 22000 }, { costPrice: 33500 }] },
      'dummy-prod-4': { costPrice: 2650, variants: [{ costPrice: 2650 }, { costPrice: 2900 }] },
      'dummy-prod-5': { costPrice: 23800, variants: [{ costPrice: 23800 }, { costPrice: 27500 }] },
      'dummy-prod-6': { costPrice: 1100, variants: [] },
    },
    categoryGuMap: {
      Mobiles: 'મોબાઈલ્સ',
      'Air Conditioners': 'એર કન્ડીશનર (AC)',
      Electronics: 'ઇલેક્ટ્રોનિક્સ',
      'Home Appliances': 'હોમ એપ્લાયન્સિસ',
    },
    customers,
    bills,
    sheets,
    owners: [
      {
        id: 'dummy-owner-1',
        username: 'admin',
        email: 'admin@example.com',
        phone: '9876543210',
        image: null,
        isPrimary: true,
        isActive: true,
        createdAtFormatted: '01 Dec 2026, 10:00 AM',
        updatedAtFormatted: '24 Dec 2026, 10:00 AM',
        passwordUpdatedAtFormatted: '01 Dec 2026, 10:00 AM',
      },
      {
        id: 'dummy-owner-2',
        username: 'staff1',
        email: 'staff@example.com',
        phone: '9876500001',
        image: null,
        isPrimary: false,
        isActive: true,
        createdAtFormatted: '10 Dec 2026, 11:30 AM',
        updatedAtFormatted: '20 Dec 2026, 04:15 PM',
        passwordUpdatedAtFormatted: '10 Dec 2026, 11:30 AM',
      },
    ],
  };
}

const globalForDummy = globalThis as unknown as { __devDummyStore?: DevDummyStore };

export function getDummyStore(): DevDummyStore {
  if (!globalForDummy.__devDummyStore) {
    globalForDummy.__devDummyStore = createInitialStore();
  } else {
    const store = globalForDummy.__devDummyStore;
    if (!Array.isArray(store.owners) || store.owners.length === 0) {
      store.owners = createInitialStore().owners;
    }
    if (!store.productCostPrices) {
      store.productCostPrices = createInitialStore().productCostPrices;
    }
    if (!store.categoryGuMap) {
      store.categoryGuMap = createInitialStore().categoryGuMap;
    }
    if (!Array.isArray(store.sheets)) {
      store.sheets = createInitialStore().sheets;
    }
  }
  return globalForDummy.__devDummyStore;
}
