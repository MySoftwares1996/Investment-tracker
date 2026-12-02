const test = require('node:test');
const assert = require('node:assert/strict');
const { analyzeHoldingScreenshot } = require('../src/importer/holdingScreenshot.js');
const { buildStockTarget } = require('../src/importer/targets.js');

const analysis = analyzeHoldingScreenshot(require('./fixtures/holding-details.ocr.json'));
const stateWith = (stocks) => ({ holdings: { stocks } });

test('a new stock opens an add form prefilled from the screenshot', () => {
  const t = buildStockTarget(stateWith([]), analysis, { index: 1, total: 2 });
  assert.equal(t.catId, 'stocks');
  assert.equal(t.id, undefined);
  assert.equal(t.prefill.qty, 17);
  assert.equal(t.prefill.lots.length, 3);
  assert.equal(t.import.confidence, 'verified');
  assert.equal(t.import.updating, false);
  assert.equal(t.import.total, 2);
});

test('a stock already in the portfolio is updated, not duplicated', () => {
  const t = buildStockTarget(stateWith([{ id: 'abc', name: 'ETERNAL (zomato)', qty: 5, avgPrice: 100 }]), analysis);
  assert.equal(t.id, 'abc');
  assert.equal(t.import.updating, true);
  assert.equal(t.prefill.name, 'ETERNAL (zomato)'); // keeps the user's own spelling
});

test('stale purchase history is cleared when the screenshot has none and totals changed', () => {
  const bare = { ...analysis, lots: [], lotsOk: false };
  const existing = { id: 'abc', name: 'Eternal (Zomato)', lots: [{ qty: 3, price: 100, date: '2025-01-01' }] };
  const t = buildStockTarget(stateWith([existing]), bare);
  assert.deepEqual(t.prefill.lots, []);
  assert.ok(t.import.warnings.some((w) => /no longer matches/.test(w)));
});

test('matching purchase history is kept', () => {
  const bare = { ...analysis, lots: [], lotsOk: false };
  const existing = { id: 'abc', name: 'Eternal (Zomato)', lots: [{ qty: 10, price: 295, date: '2025-12-15' }, { qty: 5, price: 277, date: '2026-01-07' }, { qty: 2, price: 237.25, date: '2026-03-04' }] };
  const t = buildStockTarget(stateWith([existing]), bare);
  assert.equal(t.prefill.lots, undefined);
});
