import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCustomerLedgerTotals,
  extractExplicitBillSettledAmount,
  isRedundantSettlementPayment,
} from '../ledgerUtils.ts';

test('extractExplicitBillSettledAmount parses settledAmount and legacy tags', () => {
  assert.equal(extractExplicitBillSettledAmount({ totalAmount: 1000, settledAmount: 600 }), 600);
  assert.equal(
    extractExplicitBillSettledAmount({ totalAmount: 1000, notes: 'Note [SETTLED:450:2026-12-18]' }),
    450
  );
  assert.equal(
    extractExplicitBillSettledAmount({ totalAmount: 1200, notes: 'Bill settled (₹1,200)' }),
    1200
  );
  assert.equal(extractExplicitBillSettledAmount({ totalAmount: 890, notes: 'Regular bill' }), null);
});

test('computeCustomerLedgerTotals handles legacy PAID bills without settledAmount and new PENDING bill', () => {
  const res = computeCustomerLedgerTotals(
    [
      { id: 'b1', totalAmount: 2875, status: 'PAID', settledAmount: null },
      { id: 'b2', totalAmount: 890, status: 'PENDING', settledAmount: null },
    ],
    []
  );
  assert.equal(res.totalBilled, 3765);
  assert.equal(res.totalPaid, 2875);
  assert.equal(res.totalDue, 890);
  assert.equal(res.totalCredit, 0);
});

test('computeCustomerLedgerTotals avoids double-counting redundant settlement payments and computes credit', () => {
  const res = computeCustomerLedgerTotals(
    [{ id: 'b1', totalAmount: 9380, status: 'PARTIAL', settledAmount: 5000 }],
    [
      { id: 'p1', billId: 'b1', amount: 5000, notes: 'Paid at billing' },
      { id: 'p2', billId: null, amount: 6000, notes: 'Cash received' },
    ]
  );
  assert.equal(res.totalBilled, 9380);
  assert.equal(res.totalPaid, 11000);
  assert.equal(res.totalDue, 0);
  assert.equal(res.totalCredit, 1620);
});

test('computeCustomerLedgerTotals ignores inactive bills and payments', () => {
  const res = computeCustomerLedgerTotals(
    [
      { id: 'b1', totalAmount: 1000, status: 'PENDING', isActive: true },
      { id: 'b2', totalAmount: 5000, status: 'PENDING', isActive: false },
    ],
    [
      { id: 'p1', amount: 400, isActive: true },
      { id: 'p2', amount: 2000, isActive: false },
    ]
  );
  assert.equal(res.totalBilled, 1000);
  assert.equal(res.totalPaid, 400);
  assert.equal(res.totalDue, 600);
});

test('isRedundantSettlementPayment detects Cleared bill and Paid at billing duplicates', () => {
  const map = new Map([['b1', { directSettled: 500, status: 'PAID' }]]);
  assert.equal(isRedundantSettlementPayment({ amount: 500, notes: 'Cleared bill: KSA_1' }, map), true);
  assert.equal(
    isRedundantSettlementPayment({ billId: 'b1', amount: 500, notes: 'Paid at billing' }, map),
    true
  );
  assert.equal(isRedundantSettlementPayment({ billId: null, amount: 500, notes: 'Cash' }, map), false);
});
