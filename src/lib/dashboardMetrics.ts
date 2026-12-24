import prisma from '@/lib/prisma';
import { unstable_cache } from 'next/cache';
import { computeCustomerLedgerTotals, extractExplicitBillSettledAmount, isRedundantSettlementPayment } from '@/lib/ledgerUtils';
import { getDummyStore, isDummyMode } from '@/lib/devDummyStore';

export interface OwnerDashboardMetrics {
  totalProducts: number;
  activeProducts: number;
  inactiveProducts: number;
  totalCustomers: number;
  totalBillsCount: number;
  pendingBillsCount: number;
  totalOutstanding: number;
  totalAdvanceCredit: number;
  customersWithDueCount: number;
  todaySales: number;
  todayBillsCount: number;
  todayCashReceived: number;
  todayPaymentsCount: number;
  todayCashGiven: number;
  todayExpensesCount: number;
  todayNetCash: number;
  monthSales: number;
  monthBillsCount: number;
  monthCashReceived: number;
  monthCashGiven: number;
  yesterdaySales: number;
  yesterdayBillsCount: number;
  yesterdayCashReceived: number;
  yesterdayCashGiven: number;
  yesterdayOutstanding: number;
  yesterdayPendingBillsCount: number;
  prevMonthSales: number;
  prevMonthBillsCount: number;
  prevMonthCashReceived: number;
  prevMonthCashGiven: number;
  yearSales: number;
  yearBillsCount: number;
  yearCashReceived: number;
  yearCashGiven: number;
  prevYearSales: number;
  prevYearBillsCount: number;
  prevYearCashReceived: number;
  prevYearCashGiven: number;
}

function getISTDateKey(d: Date): string {
  const ist = new Date(d.getTime() + 5.5 * 60 * 60 * 1000);
  return `${ist.getUTCFullYear()}-${String(ist.getUTCMonth() + 1).padStart(2, '0')}-${String(
    ist.getUTCDate()
  ).padStart(2, '0')}`;
}

const EMPTY_OWNER_DASHBOARD_METRICS: OwnerDashboardMetrics = {
  totalProducts: 0,
  activeProducts: 0,
  inactiveProducts: 0,
  totalCustomers: 0,
  totalBillsCount: 0,
  pendingBillsCount: 0,
  totalOutstanding: 0,
  totalAdvanceCredit: 0,
  customersWithDueCount: 0,
  todaySales: 0,
  todayBillsCount: 0,
  todayCashReceived: 0,
  todayPaymentsCount: 0,
  todayCashGiven: 0,
  todayExpensesCount: 0,
  todayNetCash: 0,
  monthSales: 0,
  monthBillsCount: 0,
  monthCashReceived: 0,
  monthCashGiven: 0,
  yesterdaySales: 0,
  yesterdayBillsCount: 0,
  yesterdayCashReceived: 0,
  yesterdayCashGiven: 0,
  yesterdayOutstanding: 0,
  yesterdayPendingBillsCount: 0,
  prevMonthSales: 0,
  prevMonthBillsCount: 0,
  prevMonthCashReceived: 0,
  prevMonthCashGiven: 0,
  yearSales: 0,
  yearBillsCount: 0,
  yearCashReceived: 0,
  yearCashGiven: 0,
  prevYearSales: 0,
  prevYearBillsCount: 0,
  prevYearCashReceived: 0,
  prevYearCashGiven: 0,
};

async function fetchOwnerDashboardMetricsFromDb(): Promise<OwnerDashboardMetrics> {
  if (isDummyMode()) {
    const store = getDummyStore();
    const activeProducts = store.products.filter((p) => p.isActive).length;
    const totalSales = store.bills.reduce((s, b) => s + b.totalAmount, 0);
    const totalPaid = store.bills.reduce((s, b) => s + b.paymentReceived, 0);
    const totalOutstanding = store.customers.reduce((s, c) => s + c.totalDue, 0);
    const totalAdvanceCredit = store.customers.reduce((s, c) => s + c.totalJama, 0);
    const customersWithDueCount = store.customers.filter((c) => c.totalDue > 0).length;
    const pendingBillsCount = store.bills.filter((b) => b.status !== 'PAID').length;
    return {
      ...EMPTY_OWNER_DASHBOARD_METRICS,
      totalProducts: store.products.length,
      activeProducts,
      inactiveProducts: store.products.length - activeProducts,
      totalCustomers: store.customers.length,
      totalBillsCount: store.bills.length,
      pendingBillsCount,
      totalOutstanding,
      totalAdvanceCredit,
      customersWithDueCount,
      todaySales: totalSales,
      todayBillsCount: store.bills.length,
      todayCashReceived: totalPaid,
      todayPaymentsCount: store.bills.filter((b) => b.paymentReceived > 0).length,
      todayNetCash: totalPaid,
      monthSales: totalSales,
      monthBillsCount: store.bills.length,
      monthCashReceived: totalPaid,
      yearSales: totalSales,
      yearBillsCount: store.bills.length,
      yearCashReceived: totalPaid,
    };
  }
  if (!process.env.DATABASE_URL?.trim()) {
    return EMPTY_OWNER_DASHBOARD_METRICS;
  }
  try {
  const [totalProducts, activeProducts, inactiveProducts, totalCustomers, allBills, allPayments, cashbookTodayRows] =
    await Promise.all([
      prisma.product.count(),
      prisma.product.count({ where: { isActive: true } }),
      prisma.product.count({ where: { isActive: false } }),
      prisma.customer.count(),
      prisma.bill.findMany({
        where: { isActive: true },
        select: {
          id: true,
          customerId: true,
          billDate: true,
          settledAt: true,
          totalAmount: true,
          settledAmount: true,
          status: true,
          notes: true,
        },
      }),
      prisma.payment.findMany({
        where: { isActive: true },
        select: {
          id: true,
          customerId: true,
          billId: true,
          paymentDate: true,
          amount: true,
          isActive: true,
          notes: true,
        },
      }),
      prisma
        .$queryRawUnsafe<Array<{ entryType: string; amount: any; entryDate: Date }>>(
          `SELECT "entryType", "amount", "entryDate" FROM "CashbookEntry" WHERE "isActive" = true`
        )
        .catch(() => []),
    ]);

  const nowDate = new Date();
  const todayIST = getISTDateKey(nowDate);
  const yesterdayIST = getISTDateKey(new Date(nowDate.getTime() - 24 * 60 * 60 * 1000));
  const monthIST = todayIST.slice(0, 7);
  const yearIST = todayIST.slice(0, 4);
  const yNum = Number(yearIST);
  const mNum = Number(todayIST.slice(5, 7));
  const prevMonthIST = `${mNum === 1 ? yNum - 1 : yNum}-${String(mNum === 1 ? 12 : mNum - 1).padStart(2, '0')}`;
  const prevYearIST = String(yNum - 1);

  let todaySales = 0;
  let todayBillsCount = 0;
  let todayCashReceived = 0;
  let todayPaymentsCount = 0;
  let todayCashGiven = 0;
  let todayExpensesCount = 0;
  let monthSales = 0;
  let monthBillsCount = 0;
  let monthCashReceived = 0;
  let monthCashGiven = 0;
  let prevMonthSales = 0;
  let prevMonthBillsCount = 0;
  let prevMonthCashReceived = 0;
  let prevMonthCashGiven = 0;
  let yesterdaySales = 0;
  let yesterdayBillsCount = 0;
  let yesterdayCashReceived = 0;
  let yesterdayCashGiven = 0;
  let yearSales = 0;
  let yearBillsCount = 0;
  let yearCashReceived = 0;
  let yearCashGiven = 0;
  let prevYearSales = 0;
  let prevYearBillsCount = 0;
  let prevYearCashReceived = 0;
  let prevYearCashGiven = 0;

  const billInfoMap = new Map<string, { directSettled: number | null; status?: string }>();
  const billsByCustomer = new Map<string, typeof allBills>();
  for (const b of allBills) {
    const directSettled = extractExplicitBillSettledAmount(b);
    billInfoMap.set(b.id, { directSettled, status: b.status });

    const bKey = getISTDateKey(new Date(b.billDate));
    const bAmt = Number(b.totalAmount || 0);
    if (bKey === todayIST) {
      todaySales += bAmt;
      todayBillsCount += 1;
    }
    if (bKey === yesterdayIST) {
      yesterdaySales += bAmt;
      yesterdayBillsCount += 1;
    }
    if (bKey.slice(0, 7) === monthIST) {
      monthSales += bAmt;
      monthBillsCount += 1;
    }
    if (bKey.slice(0, 7) === prevMonthIST) {
      prevMonthSales += bAmt;
      prevMonthBillsCount += 1;
    }
    if (bKey.slice(0, 4) === yearIST) {
      yearSales += bAmt;
      yearBillsCount += 1;
    }
    if (bKey.slice(0, 4) === prevYearIST) {
      prevYearSales += bAmt;
      prevYearBillsCount += 1;
    }
    if (directSettled && directSettled > 0) {
      const settledDate = b.settledAt ? new Date(b.settledAt) : new Date(b.billDate);
      const sKey = getISTDateKey(settledDate);
      if (sKey === todayIST) {
        todayCashReceived += directSettled;
        todayPaymentsCount += 1;
      }
      if (sKey === yesterdayIST) {
        yesterdayCashReceived += directSettled;
      }
      if (sKey.slice(0, 7) === monthIST) {
        monthCashReceived += directSettled;
      }
      if (sKey.slice(0, 7) === prevMonthIST) {
        prevMonthCashReceived += directSettled;
      }
      if (sKey.slice(0, 4) === yearIST) {
        yearCashReceived += directSettled;
      }
      if (sKey.slice(0, 4) === prevYearIST) {
        prevYearCashReceived += directSettled;
      }
    }
    if (b.customerId) {
      const arr = billsByCustomer.get(b.customerId);
      if (arr) arr.push(b);
      else billsByCustomer.set(b.customerId, [b]);
    }
  }

  const paymentsByCustomer = new Map<string, typeof allPayments>();
  for (const p of allPayments) {
    if (!isRedundantSettlementPayment(p, billInfoMap)) {
      const pKey = getISTDateKey(new Date(p.paymentDate));
      const pAmt = Number(p.amount || 0);
      if (pKey === todayIST) {
        todayCashReceived += pAmt;
        todayPaymentsCount += 1;
      }
      if (pKey === yesterdayIST) {
        yesterdayCashReceived += pAmt;
      }
      if (pKey.slice(0, 7) === monthIST) {
        monthCashReceived += pAmt;
      }
      if (pKey.slice(0, 7) === prevMonthIST) {
        prevMonthCashReceived += pAmt;
      }
      if (pKey.slice(0, 4) === yearIST) {
        yearCashReceived += pAmt;
      }
      if (pKey.slice(0, 4) === prevYearIST) {
        prevYearCashReceived += pAmt;
      }
    }
    const arr = paymentsByCustomer.get(p.customerId);
    if (arr) arr.push(p);
    else paymentsByCustomer.set(p.customerId, [p]);
  }

  for (const cb of cashbookTodayRows) {
    const cbKey = getISTDateKey(new Date(cb.entryDate));
    const amt = Number(cb.amount || 0);
    if (cbKey === todayIST) {
      if (cb.entryType === 'IN') {
        todayCashReceived += amt;
        todayPaymentsCount += 1;
      } else {
        todayCashGiven += amt;
        todayExpensesCount += 1;
      }
    }
    if (cbKey === yesterdayIST) {
      if (cb.entryType === 'IN') {
        yesterdayCashReceived += amt;
      } else {
        yesterdayCashGiven += amt;
      }
    }
    if (cbKey.slice(0, 7) === monthIST) {
      if (cb.entryType === 'IN') {
        monthCashReceived += amt;
      } else {
        monthCashGiven += amt;
      }
    }
    if (cbKey.slice(0, 7) === prevMonthIST) {
      if (cb.entryType === 'IN') {
        prevMonthCashReceived += amt;
      } else {
        prevMonthCashGiven += amt;
      }
    }
    if (cbKey.slice(0, 4) === yearIST) {
      if (cb.entryType === 'IN') {
        yearCashReceived += amt;
      } else {
        yearCashGiven += amt;
      }
    }
    if (cbKey.slice(0, 4) === prevYearIST) {
      if (cb.entryType === 'IN') {
        prevYearCashReceived += amt;
      } else {
        prevYearCashGiven += amt;
      }
    }
  }

  let pendingBillsCount = 0;
  let totalOutstanding = 0;
  let totalAdvanceCredit = 0;
  let customersWithDueCount = 0;
  let yesterdayOutstanding = 0;
  let yesterdayPendingBillsCount = 0;

  for (const [custId, custBills] of billsByCustomer.entries()) {
    const custPayments = paymentsByCustomer.get(custId) || [];
    const ledger = computeCustomerLedgerTotals(custBills, custPayments);
    pendingBillsCount += ledger.pendingBillsCount;
    totalOutstanding += ledger.totalDue;
    totalAdvanceCredit += ledger.totalCredit;
    if (ledger.totalDue > 0) customersWithDueCount += 1;

    // Yesterday EOD Outstanding Due: bills up to yesterdayIST & payments/settlements up to yesterdayIST
    const ydayBills = custBills
      .filter((b) => getISTDateKey(new Date(b.billDate)) <= yesterdayIST)
      .map((b) => {
        const settledDate = b.settledAt ? new Date(b.settledAt) : new Date(b.billDate);
        const settledAfterYday = getISTDateKey(settledDate) > yesterdayIST;
        if (settledAfterYday) {
          return {
            ...b,
            settledAmount: null,
            status: 'PENDING',
            notes: null,
          };
        }
        return b;
      });
    const ydayPayments = custPayments.filter(
      (p) => getISTDateKey(new Date(p.paymentDate)) <= yesterdayIST
    );
    const ydayLedger = computeCustomerLedgerTotals(ydayBills, ydayPayments);
    yesterdayOutstanding += ydayLedger.totalDue;
    yesterdayPendingBillsCount += ydayLedger.pendingBillsCount;
  }

  return {
    totalProducts,
    activeProducts,
    inactiveProducts,
    totalCustomers,
    totalBillsCount: allBills.length,
    pendingBillsCount,
    totalOutstanding,
    totalAdvanceCredit,
    customersWithDueCount,
    todaySales,
    todayBillsCount,
    todayCashReceived,
    todayPaymentsCount,
    todayCashGiven,
    todayExpensesCount,
    todayNetCash: todayCashReceived - todayCashGiven,
    monthSales,
    monthBillsCount,
    monthCashReceived,
    monthCashGiven,
    prevMonthSales,
    prevMonthBillsCount,
    prevMonthCashReceived,
    prevMonthCashGiven,
    yesterdaySales,
    yesterdayBillsCount,
    yesterdayCashReceived,
    yesterdayCashGiven,
    yesterdayOutstanding,
    yesterdayPendingBillsCount,
    yearSales,
    yearBillsCount,
    yearCashReceived,
    yearCashGiven,
    prevYearSales,
    prevYearBillsCount,
    prevYearCashReceived,
    prevYearCashGiven,
  };
  } catch {
    return EMPTY_OWNER_DASHBOARD_METRICS;
  }
}

export const getOwnerDashboardMetrics = unstable_cache(
  fetchOwnerDashboardMetricsFromDb,
  ['owner-dashboard-metrics-v7'],
  { tags: ['owner-metrics', 'products', 'owner-customers'], revalidate: 3600 }
);
