const test = require('node:test');
const assert = require('node:assert/strict');
const Calc = require('../src/calc.js');

const close = (a, b, eps = 0.01) => assert.ok(Math.abs(a - b) < eps, `${a} ≈ ${b}`);

test('num / has parse user input', () => {
  assert.equal(Calc.num('1,25,000'), 125000);
  assert.equal(Calc.num('₹ 99.5'), 99.5);
  assert.equal(Calc.num(''), 0);
  assert.equal(Calc.num(undefined), 0);
  assert.equal(Calc.has(0), true);
  assert.equal(Calc.has('0'), true);
  assert.equal(Calc.has(''), false);
  assert.equal(Calc.has(null), false);
  assert.equal(Calc.has('abc'), false);
});

test('stock: qty × price, falls back to buy price', () => {
  const v = Calc.value('stocks', { qty: 10, avgPrice: 100, currentPrice: 150 });
  assert.equal(v.invested, 1000);
  assert.equal(v.current, 1500);
  assert.equal(v.gain, 500);
  const noPrice = Calc.value('stocks', { qty: 10, avgPrice: 100 });
  assert.equal(noPrice.current, 1000);
});

test('mutual fund: units × NAV, falls back to invested', () => {
  assert.equal(Calc.value('mf', { invested: 10000, units: 200, nav: 60 }).current, 12000);
  assert.equal(Calc.value('mf', { invested: 10000 }).current, 10000);
});

test('metals: weight × rate × purity, with override', () => {
  const rates = { goldRate: 10000, silverRate: 100 };
  close(Calc.value('metals', { metal: 'Gold', purity: '22K (916)', weight: 10, purchasePrice: 50000 }, { rates }).current, 91600);
  assert.equal(Calc.value('metals', { metal: 'Silver', purity: 'Fine (24K / 999)', weight: 1000, purchasePrice: 70000 }, { rates }).current, 100000);
  assert.equal(Calc.value('metals', { metal: 'Gold', weight: 10, purchasePrice: 50000, currentValue: 65000 }, { rates }).current, 65000);
  // No rate set → valued at cost
  assert.equal(Calc.value('metals', { metal: 'Platinum', weight: 10, purchasePrice: 30000 }, { rates }).current, 30000);
});

test('property: includes costs, loan becomes liability', () => {
  const v = Calc.value('property', { purchasePrice: 5000000, otherCosts: 300000, marketValue: 7000000, loanOutstanding: 2000000 });
  assert.equal(v.invested, 5300000);
  assert.equal(v.current, 7000000);
  assert.equal(v.liability, 2000000);
  assert.equal(v.equity, 5000000);
});

test('EPF: contributions + interest, EPS excluded', () => {
  const v = Calc.value('epf', { employeeShare: 100000, employerShare: 30000, interest: 20000, epsBalance: 50000 });
  assert.equal(v.invested, 130000);
  assert.equal(v.current, 150000);
});

test('others: explicit value, FD estimate, capped at maturity', () => {
  assert.equal(Calc.value('others', { type: 'PPF', invested: 100000, currentValue: 120000 }).current, 120000);
  assert.equal(Calc.value('others', { type: 'PPF', invested: 100000, rate: 7.1, startDate: '2020-01-01' }).current, 100000);

  const fd = Calc.value('others', { type: 'Fixed Deposit (FD)', invested: 100000, rate: 8, startDate: '2024-01-01' }, { today: '2025-01-01' });
  assert.equal(fd.estimated, true);
  close(fd.current, 100000 * Math.pow(1.02, 4 * (366 / 365.25)), 1);

  const matured = Calc.value('others', { type: 'NSC', invested: 100000, rate: 10, startDate: '2020-01-01', maturityDate: '2021-01-01' }, { today: '2026-01-01' });
  close(matured.current, 100000 * Math.pow(1.1, 366 / 365.25), 1);
});

test('cagr is null under one year', () => {
  assert.equal(Calc.cagr(100, 200, 0.5), null);
  close(Calc.cagr(100, 121, 2), 0.1, 1e-9);
  assert.equal(Calc.cagr(0, 100, 3), null);
});

test('summarize totals and net worth', () => {
  const s = Calc.summarize([
    { invested: 100, current: 150, liability: 0 },
    { invested: 1000, current: 900, liability: 400 },
  ]);
  assert.equal(s.invested, 1100);
  assert.equal(s.current, 1050);
  assert.equal(s.gain, -50);
  assert.equal(s.net, 650);
  close(s.gainPct, -50 / 1100, 1e-9);
  assert.equal(Calc.summarize([]).gainPct, null);
});
