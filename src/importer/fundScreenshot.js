'use strict';
/*
 * Reads a mutual fund "holding details" screenshot from OCR output: scheme name, current
 * value, invested amount, returns, XIRR, units and NAV.
 *
 * Same approach as the stock reader (see holdingScreenshot.js): rows are rebuilt from the OCR
 * positions, labelled values are picked out, and independent arithmetic checks flag any
 * misread digit before the user saves. A ₹ sign read as a digit is repaired automatically.
 *
 * Fund apps word their labels differently, so each field accepts several spellings.
 */
const Calc = require('./../calc');
const { money } = require('./../format');
const H = require('./holdingScreenshot');

const { toRows, numbersIn, signedNumbers, parseCurrentInvested, cleanName, close, analyzeWithRepair, extractDate } = H;

const LABELS = [
  ['avgNav', /^(?:avg\.?|average)\s*(?:buy\s*)?(?:nav|price)\b/i],
  ['nav', /^(?:current\s*|latest\s*|today'?s\s*)?nav\b/i],
  ['units', /^(?:total\s*|balance\s*|available\s*|redeemable\s*|current\s*)?units?\b/i],
  ['returns', /^(?:total\s*|unrealis?ed\s*)?(?:returns?|gain|p\s*&?\s*l)\b/i],
  ['xirr', /^x\s*irr\b/i],
  ['currentValue', /^(?:current|present|market)\s*(?:value\b|(?=[₹\d])|$)/i],
  ['invested', /^(?:total\s*)?invested(?:\s*amount|\s*value)?\b(?!\s*for\b)/i],
  ['folio', /^folio\b/i],
];
const STOP = /^(?:order\s*history|transactions?|sip\s*details|nav\s*history|similar|need\s*help)/i;

function labelOf(text) {
  for (const [key, re] of LABELS) if (re.test(text)) return key;
  return null;
}

/** Numbers after a label on its row, or on the row below when OCR split them. */
function valuesFor(rows, i, re, ctx) {
  const read = ctx ? ctxNumbers : signedNumbers;
  let nums = read(rows[i].text.replace(re, ' '));
  for (let k = i + 1; !nums.length && k <= i + 2 && k < rows.length; k++) {
    if (labelOf(rows[k].text) || STOP.test(rows[k].text)) break;
    nums = read(rows[k].text);
  }
  return nums;
}

/**
 * NAV and unit counts are never in the thousands of rupees, but OCR often turns their decimal
 * point into a comma ("89,933" for 89.933). In those places a lone comma is a decimal point.
 */
function ctxNumber(tok) {
  const t = String(tok).replace(/\s+/g, '');
  return /^\d+,\d{1,4}$/.test(t) ? parseFloat(t.replace(',', '.')) : numbersIn(t)[0];
}
const ctxNumbers = (text) => (String(text).match(/\d[\d,.]*\d|\d/g) || []).map(ctxNumber).filter(Number.isFinite);

const HEADER = /^\W*(?:holding|investment|fund|scheme|folio)\s*details/i;
const NAME_HINT = /\b(?:fund|plan|growth|direct|regular|index|etf|scheme|idcw|dividend|cap|elss|nifty|sensex)\b/i;

/** The longest piece of text in a row: logo fragments next to a title are shorter than the title. */
const mainText = (row) => (row.items && row.items.length > 1
  ? row.items.reduce((best, i) => (i.text.length > best.length ? i.text : best), '')
  : row.text);

/** Where the scheme name ends and the figures begin. */
const NAME_END = /^(?:invested\s+for\b|folio\b|prime\s*verdict|cu?rr?ent\b|total\s*returns|1\s*d\b|x\s*irr\b|nav\b|units?\b)/i;

/** Purchases listed under "Transaction history": [{ date, amount, units, price }], or null if unusable. */
function parseHistory(rows) {
  const hi = rows.findIndex((r) => /^transaction\s*history/i.test(r.text));
  if (hi < 0) return null;
  const entries = [];
  let cur = null;
  for (let i = hi + 1; i < rows.length; i++) {
    const text = rows[i].text;
    if (/^(?:invest\s*more|similar|need\s*help)/i.test(text)) break;
    const m = text.match(/^(invested|redeemed|redemption|switch\w*|sip)\b(.*)$/i);
    if (m) { cur = { kind: m[1].toLowerCase(), rest: m[2] }; entries.push(cur); } else if (cur) cur.rest += ' ' + text;
  }
  if (!entries.length) return null;
  // Redemptions and switches would need different arithmetic; only reconcile pure purchase lists.
  if (entries.some((e) => e.kind !== 'invested' && e.kind !== 'sip')) return null;
  let repaired = 0;
  const strip = (n) => { const t = String(n); return t.length > 3 ? Number(t.slice(1)) : n; };
  const list = entries.map((e) => {
    let rest = e.rest;
    const date = extractDate(rest);
    if (date) rest = rest.replace(date.text, ' ');
    const u = rest.match(/(\d[\d,.]*)\s*units?\s*\/?\s*\D{0,2}(\d[\d,.]*)\s*nav/i);
    let units = null;
    let price = null;
    if (u) { units = ctxNumber(u[1]); price = ctxNumber(u[2]); rest = rest.replace(u[0], ' '); }
    let amount = numbersIn(rest)[0];
    if (amount === undefined) amount = null;
    if (units === undefined) units = null;
    if (price === undefined) price = null;
    // amount = units × NAV for every purchase, which also catches a ₹ sign read as a leading digit.
    if (units && price && amount !== null) {
      const fits = (a, p) => Math.abs(units * p - a) <= 0.06 + units * 0.0001;
      if (!fits(amount, price)) {
        const tries = [[strip(amount), price], [amount, strip(price)], [strip(amount), strip(price)]];
        const hit = tries.find(([a, p]) => fits(a, p));
        if (hit) { amount = hit[0]; price = hit[1]; repaired++; }
      }
    }
    return { date: date ? date.iso : null, amount, units, price };
  });
  list.repaired = repaired;
  return list;
}

function analyzeOnce(lines) {
  const allRows = toRows(lines);
  const hi = allRows.findIndex((r) => HEADER.test(r.text));
  const rows = hi >= 0 ? allRows.slice(hi + 1) : allRows;
  const stopAt = rows.findIndex((r) => STOP.test(r.text));
  const body = stopAt >= 0 ? rows.slice(0, stopAt) : rows;

  const f = { name: null, current: null, invested: null, returns: null, returnsPct: null, xirr: null, units: null, nav: null, avgNav: null, folio: null };

  // Name: the rows above the first labelled figure. Names often wrap over two lines, and a logo
  // with its own text sits to the left of them, so keep only text aligned with the first line.
  const nameEnd = body.findIndex((r) => NAME_END.test(mainText(r)) || labelOf(mainText(r)));
  const candidates = nameEnd >= 0 ? body.slice(0, nameEnd) : body.slice(0, 3);
  const positioned = candidates.length > 0 && candidates.every((r) => r.items && r.items.every((i) => i.box));
  const isText = (t) => /[A-Za-z]{3}/.test(t) && !/\d{4,}/.test(t);
  let parts = [];
  if (positioned) {
    const first = candidates.find((r) => isText(mainText(r)));
    const edge = first ? first.items.reduce((b, i) => (i.text.length > b.text.length ? i : b)).box.left : 0;
    candidates.forEach((r) => {
      // A row shared with a logo: keep the piece aligned with the name. A row that is only a short
      // fragment far from the name's left edge is the logo's own text.
      const aligned = r.items.find((i) => Math.abs(i.box.left - edge) <= 24);
      const item = aligned || (r.items.length === 1 && r.items[0].text.length >= 16 ? r.items[0] : null);
      if (item && isText(item.text)) parts.push(item.text);
    });
  } else {
    // Without positions: a short line without a fund-name word is logo text.
    parts = candidates.map(mainText).filter((t) => isText(t) && (t.length >= 16 || NAME_HINT.test(t) || parts.length === 0));
  }
  // Logo text read by OCR often repeats words of the name ("mòtilal", "JoSwal"): drop repeats.
  const plain = (w) => w.normalize('NFD').replace(/[^A-Za-z]/g, '').toLowerCase();
  const seen = [];
  const words = [];
  parts.slice(0, 3).forEach((line, li) => {
    line.split(/\s+/).forEach((w) => {
      const k = plain(w);
      const repeat = li > 0 && k.length >= 4 && !NAME_HINT.test(w) && seen.some((u) => u.length >= 4 && (k === u || k.includes(u) || u.includes(k)));
      if (!repeat) words.push(w);
    });
    line.split(/\s+/).forEach((w) => seen.push(plain(w)));
  });
  if (words.length) f.name = cleanName(words.join(' ')).replace(/\s*[>›]+\s*$/, '');

  // "Current  Invested" side by side with both figures on the next row.
  if (body.some((r) => /^cu?rr?ent\b.*\binvested\b/i.test(r.text))) {
    const ci = parseCurrentInvested(body);
    if (ci.current !== undefined) { f.current = ci.current; f.invested = ci.invested; }
  }

  body.forEach((row, i) => {
    const key = labelOf(row.text);
    if (!key) return;
    const re = LABELS.find((l) => l[0] === key)[1];
    if (key === 'folio') { const m = row.text.match(/folio\W*(?:n[o0]\b\W*)?(\d[\d/-]{4,})/i); if (m && !f.folio) f.folio = m[1].trim(); return; }
    const nums = valuesFor(body, i, re, key === 'nav' || key === 'avgNav' || key === 'units');
    if (!nums.length) return;
    if (key === 'nav' && f.nav === null) f.nav = Math.abs(nums[0]);
    else if (key === 'avgNav' && f.avgNav === null) f.avgNav = Math.abs(nums[0]);
    else if (key === 'units' && f.units === null) f.units = Math.abs(nums[0]);
    else if (key === 'xirr' && f.xirr === null) f.xirr = nums[0];
    else if (key === 'returns' && f.returns === null) { f.returns = nums[0]; f.returnsPct = nums.length > 1 ? nums[1] : null; }
    else if (key === 'invested' && f.invested === null) f.invested = Math.abs(nums[0]);
    else if (key === 'currentValue' && f.current === null) f.current = Math.abs(nums[0]);
  });
  if (f.folio === null) {
    const fr = allRows.find((r) => /folio/i.test(r.text));
    const m = fr && fr.text.match(/folio\W*(?:n[o0]\b\W*)?(\d[\d/-]{4,})/i);
    if (m) f.folio = m[1].trim();
  }

  // Fill gaps from the other figures so one unreadable value does not lose the fund.
  const warnings = [];
  let { units, nav, current, invested } = f;
  if (current === null && units !== null && nav !== null) { current = Calc.round2(units * nav); warnings.push('Current value was not readable; worked it out from units × NAV.'); }
  if (invested === null && current !== null && f.returns !== null) { invested = Calc.round2(current - f.returns); warnings.push('Invested amount was not readable; worked it out from current value − returns.'); }
  if (nav === null && current !== null && units) nav = Math.round((current / units) * 10000) / 10000;
  if (units === null && current !== null && nav) units = Math.round((current / nav) * 1000) / 1000;

  const missing = [];
  if (!f.name) missing.push('fund name');
  if (invested === null) missing.push('invested amount');

  // ------------------------------------------------------------ checks ----
  // Apps often show current value and invested amount rounded to whole rupees, so allow for that.
  const whole = (v) => (Number.isInteger(v) ? 1 : 0);
  const checks = [];
  const add = (id, ok, pass, fail) => checks.push({ id, ok, text: ok ? pass : fail });
  if (units && nav && current !== null) {
    const calc = units * nav;
    add('value', close(calc, current, 0.6 + units * 0.0051 + 0.5 * whole(current)),
      `Units × NAV = current value (${money(calc, true)})`,
      `Units ${units} × NAV ${money(nav, true)} = ${money(calc, true)}, but the screen shows current value ${money(current, true)}`);
  }
  if (current !== null && invested !== null && f.returns !== null) {
    const calc = current - invested;
    add('returns', close(calc, f.returns, 0.03 + (whole(current) && whole(invested) ? 1 : 0)),
      `Current − invested = returns (${money(calc, true)})`,
      `Current − invested is ${money(calc, true)}, but returns read ${money(f.returns, true)}`);
  }
  if (invested && f.returns !== null && f.returnsPct !== null) {
    const pct = (f.returns / invested) * 100;
    add('returnsPct', close(pct, f.returnsPct, 0.03 + (whole(invested) ? 100 / invested : 0)),
      `Returns % matches (${pct.toFixed(2)}%)`,
      `Returns of ${money(f.returns, true)} on ${money(invested, true)} is ${pct.toFixed(2)}%, but the screen shows ${f.returnsPct}%`);
  }
  if (units && f.avgNav && invested !== null) {
    const calc = units * f.avgNav;
    add('cost', close(calc, invested, 0.6 + units * 0.0051 + whole(invested)),
      `Units × average NAV = invested (${money(calc, true)})`,
      `Units ${units} × average NAV ${money(f.avgNav, true)} = ${money(calc, true)}, but invested is ${money(invested, true)}`);
  }

  // The purchase list on the same page must add up to the units and the invested amount.
  const history = parseHistory(allRows);
  let historyOk = false;
  if (history && history.length && history.every((h) => h.amount !== null)) {
    if (units && history.every((h) => h.units !== null)) {
      const sum = history.reduce((a, h) => a + h.units, 0);
      add('historyUnits', close(sum, units, 0.002 + history.length * 0.001),
        `The ${history.length} purchases add up to ${units} units`,
        `The ${history.length} purchases add up to ${Math.round(sum * 1000) / 1000} units, but the screen shows ${units}`);
    }
    if (invested !== null) {
      const sum = history.reduce((a, h) => a + h.amount, 0);
      add('historyCost', close(sum, invested, 1.1 + invested * 0.0006),
        `The purchases add up to the invested amount (${money(sum, true)})`,
        `The purchases add up to ${money(sum, true)}, but invested is ${money(invested, true)}`);
    }
    historyOk = checks.filter((c) => c.id.startsWith('history')).length > 0 && checks.filter((c) => c.id.startsWith('history')).every((c) => c.ok);
  }
  if (history && history.repaired) warnings.push(`Corrected ${history.repaired} purchase amount${history.repaired > 1 ? 's' : ''} in the transaction history where the ₹ sign was read as a digit.`);
  checks.filter((c) => !c.ok).forEach((c) => warnings.push(c.text));

  const passed = checks.filter((c) => c.ok).length;
  const confidence = passed < checks.length ? 'review' : passed >= 3 ? 'verified' : 'low';
  if (confidence === 'low' && checks.length < 3) warnings.push('Too few figures to cross-check. Compare with your screenshot.');

  const dates = historyOk ? history.map((h) => h.date).filter(Boolean).sort() : [];
  return {
    kind: 'mf',
    rows: allRows.map((r) => r.text),
    consistentLots: 0,
    lots: [],
    ok: missing.length === 0,
    missing,
    fields: { ...f, current, invested, units, nav, startDate: dates.length ? dates[0] : null },
    history: historyOk ? history : [],
    checks,
    warnings,
    confidence,
  };
}

/** Analyse a mutual fund holding-details screenshot (ML Kit style lines, or plain text). */
function analyzeFundScreenshot(input) {
  return analyzeWithRepair(input, analyzeOnce, { stopAt: /^transaction\s*history/i });
}

/** Mutual fund holding (the shape the Funds tab stores) from an analysis. */
function toFundHolding(a) {
  const f = a.fields;
  const item = { scheme: f.name, invested: f.invested };
  if (f.units !== null && f.units !== undefined) item.units = f.units;
  if (f.nav !== null && f.nav !== undefined) item.nav = f.nav;
  if (f.folio) item.folio = f.folio;
  if (f.startDate) item.startDate = f.startDate; // earliest purchase, when the purchase list reconciles
  // The purchase list is kept only when it adds up to the units and the invested amount.
  if (a.history && a.history.length) {
    item.lots = a.history.map((h) => ({
      amount: h.amount,
      ...(h.units !== null ? { units: h.units } : {}),
      ...(h.price !== null ? { price: h.price } : {}),
      ...(h.date ? { date: h.date } : {}),
    }));
  }
  return item;
}

module.exports = { analyzeFundScreenshot, toFundHolding, numbersIn };
