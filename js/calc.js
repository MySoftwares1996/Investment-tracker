/*
 * Pure calculation helpers for the Investment Tracker.
 * Works in the browser (window.Calc) and in Node (require) so it can be unit tested.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Calc = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const DAY_MS = 864e5;
  const YEAR_DAYS = 365.25;

  /** Purity factor relative to fine metal (24K / 999). */
  const PURITY = {
    'Fine (24K / 999)': 1,
    '22K (916)': 0.916,
    '18K (750)': 0.75,
    '14K (585)': 0.585,
    'Sterling silver (925)': 0.925,
  };

  /** Types in the Others tab whose value can be estimated from rate + start date (compounds per year). */
  const ESTIMABLE = {
    'Fixed Deposit (FD)': 4,
    'Corporate FD': 4,
    'NSC': 1,
    'KVP': 1,
    'Bonds / Debentures': 1,
    'Post Office Time Deposit': 4,
  };

  /** Parse a number-ish value; returns 0 for blanks / invalid input. */
  function num(v) {
    if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
    if (v === undefined || v === null) return 0;
    const x = parseFloat(String(v).replace(/[,₹\s]/g, ''));
    return Number.isFinite(x) ? x : 0;
  }

  /** True when the value was actually supplied as a number (0 counts). */
  function has(v) {
    if (v === undefined || v === null) return false;
    if (typeof v === 'number') return Number.isFinite(v);
    const s = String(v).replace(/[,₹\s]/g, '');
    return s !== '' && Number.isFinite(parseFloat(s));
  }

  function toDate(v) {
    if (!v) return null;
    const d = v instanceof Date ? v : new Date(v);
    return isNaN(d.getTime()) ? null : d;
  }

  /** Fractional years between two dates (null when `from` is missing/invalid). */
  function yearsBetween(from, to) {
    const a = toDate(from);
    const b = toDate(to || new Date());
    if (!a || !b) return null;
    return (b - a) / (YEAR_DAYS * DAY_MS);
  }

  function daysBetween(from, to) {
    const a = toDate(from);
    const b = toDate(to || new Date());
    if (!a || !b) return null;
    return Math.round((b - a) / DAY_MS);
  }

  /**
   * Compound annual growth rate. Returns null for holding periods under a year,
   * where annualising a return is misleading.
   */
  function cagr(invested, current, years) {
    if (!(invested > 0) || !(current > 0) || years === null || years === undefined || years < 1) return null;
    return Math.pow(current / invested, 1 / years) - 1;
  }

  /** Value of `principal` after `years` at `ratePct` % p.a., compounded `freq` times a year. */
  function compound(principal, ratePct, years, freq) {
    const f = freq || 1;
    if (!(years > 0)) return principal;
    return principal * Math.pow(1 + ratePct / 100 / f, f * years);
  }

  function result(invested, current, extra) {
    return Object.assign({ invested, current, gain: current - invested, liability: 0, estimated: false, startDate: null }, extra || {});
  }

  // ---- Per-category valuation -------------------------------------------------

  function stock(it) {
    const qty = num(it.qty);
    const avg = num(it.avgPrice);
    const price = has(it.currentPrice) ? num(it.currentPrice) : avg;
    return result(qty * avg, qty * price, { startDate: it.buyDate || null });
  }

  function mutualFund(it) {
    const invested = num(it.invested);
    const current = has(it.nav) && has(it.units) ? num(it.units) * num(it.nav) : invested;
    return result(invested, current, { startDate: it.startDate || null });
  }

  function metalRate(metal, rates) {
    const r = rates || {};
    if (metal === 'Silver') return num(r.silverRate);
    if (metal === 'Platinum') return num(r.platinumRate);
    return num(r.goldRate);
  }

  function metal(it, rates) {
    const invested = num(it.purchasePrice);
    let current = invested;
    let fromRate = false;
    if (has(it.currentValue)) {
      current = num(it.currentValue);
    } else {
      const rate = metalRate(it.metal, rates);
      const grams = num(it.weight);
      if (rate > 0 && grams > 0) {
        const factor = PURITY[it.purity] !== undefined ? PURITY[it.purity] : 1;
        current = grams * rate * factor;
        fromRate = true;
      }
    }
    return result(invested, current, { startDate: it.purchaseDate || null, fromRate });
  }

  function property(it) {
    const invested = num(it.purchasePrice) + num(it.otherCosts);
    const current = has(it.marketValue) ? num(it.marketValue) : invested;
    const loan = num(it.loanOutstanding);
    return result(invested, current, { startDate: it.purchaseDate || null, liability: loan, equity: current - loan });
  }

  function epf(it) {
    const invested = num(it.employeeShare) + num(it.employerShare);
    const current = invested + num(it.interest);
    return result(invested, current, { startDate: it.joinDate || null });
  }

  function other(it, today) {
    const invested = num(it.invested);
    let current = invested;
    let estimated = false;
    if (has(it.currentValue)) {
      current = num(it.currentValue);
    } else if (ESTIMABLE[it.type] && has(it.rate) && toDate(it.startDate)) {
      let end = toDate(today) || new Date();
      const maturity = toDate(it.maturityDate);
      if (maturity && maturity < end) end = maturity;
      const yrs = yearsBetween(it.startDate, end);
      if (yrs > 0) {
        current = compound(invested, num(it.rate), yrs, ESTIMABLE[it.type]);
        estimated = true;
      }
    }
    return result(invested, current, { startDate: it.startDate || null, estimated });
  }

  /** Value a holding of a given category id. */
  function value(categoryId, item, ctx) {
    const c = ctx || {};
    switch (categoryId) {
      case 'stocks': return stock(item);
      case 'mf': return mutualFund(item);
      case 'metals': return metal(item, c.rates);
      case 'property': return property(item);
      case 'epf': return epf(item);
      case 'others': return other(item, c.today);
      default: return result(0, 0);
    }
  }

  /** Aggregate a list of valuation results. */
  function summarize(list) {
    const s = list.reduce((acc, r) => {
      acc.invested += r.invested;
      acc.current += r.current;
      acc.liability += r.liability || 0;
      return acc;
    }, { invested: 0, current: 0, liability: 0 });
    s.gain = s.current - s.invested;
    s.gainPct = s.invested > 0 ? s.gain / s.invested : null;
    s.net = s.current - s.liability;
    return s;
  }

  return { PURITY, ESTIMABLE, num, has, toDate, yearsBetween, daysBetween, cagr, compound, value, summarize, metalRate };
});
