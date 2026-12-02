'use strict';
/*
 * Turns a parsed screenshot into a form target for the Stocks tab. When the stock is
 * already in the portfolio, the existing holding is updated instead of duplicated.
 */
const Calc = require('../calc');
const { toStockHolding } = require('./holdingScreenshot');

const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

function findExisting(list, name) {
  const n = norm(name);
  return n ? list.find((x) => norm(x.name) === n) || null : null;
}

/**
 * @param state     app state ({ holdings: { stocks: [...] } })
 * @param analysis  result of analyzeHoldingScreenshot
 * @param position  { index, total } when several screenshots are imported together
 */
function buildStockTarget(state, analysis, position) {
  const prefill = toStockHolding(analysis);
  const existing = findExisting(state.holdings.stocks, prefill.name);
  const warnings = analysis.warnings.slice();

  if (existing) {
    // Old purchase history would override the newly imported quantity, so keep it only
    // while it still agrees with the screenshot; otherwise replace it.
    if (!prefill.lots && Array.isArray(existing.lots) && existing.lots.length) {
      const t = Calc.lotTotals(Calc.stockLots(existing));
      if (t.qty !== prefill.qty || Math.abs(t.avgPrice - prefill.avgPrice) > 0.011) {
        prefill.lots = [];
        warnings.push('Your saved purchase history no longer matches this screenshot, so it was cleared. Add the buys again if you want XIRR.');
      }
    }
    prefill.name = existing.name; // keep the name the user already uses
  }

  return {
    catId: 'stocks',
    id: existing ? existing.id : undefined,
    prefill,
    import: {
      confidence: analysis.confidence,
      checks: analysis.checks,
      warnings,
      rows: analysis.rows || [],
      updating: !!existing,
      index: position ? position.index : 1,
      total: position ? position.total : 1,
    },
  };
}

module.exports = { buildStockTarget, findExisting };
