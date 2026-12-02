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

const { toRows, numbersIn, signedNumbers, parseCurrentInvested, cleanName, close, analyzeWithRepair } = H;

const LABELS = [
  ['avgNav', /^(?:avg\.?|average)\s*(?:buy\s*)?(?:nav|price)\b/i],
  ['nav', /^(?:current\s*|latest\s*|today'?s\s*)?nav\b/i],
  ['units', /^(?:total\s*|balance\s*|available\s*)?units?\b/i],
  ['returns', /^(?:total\s*|unrealis?ed\s*)?(?:returns?|gain|p\s*&?\s*l)\b/i],
  ['xirr', /^x\s*irr\b/i],
  ['currentValue', /^(?:current|present|market)\s*(?:value\b|(?=[₹\d]))/i],
  ['invested', /^(?:total\s*)?invested(?:\s*amount|\s*value)?\b/i],
  ['folio', /^folio\b/i],
];
const STOP = /^(?:order\s*history|transactions?|sip\s*details|nav\s*history|similar|need\s*help|redeem|invest\s*more|sip\b)/i;

function labelOf(text) {
  for (const [key, re] of LABELS) if (re.test(text)) return key;
  return null;
}

/** Numbers after a label on its row, or on the row below when OCR split them. */
function valuesFor(rows, i, re) {
  let nums = signedNumbers(rows[i].text.replace(re, ' '));
  for (let k = i + 1; !nums.length && k <= i + 2 && k < rows.length; k++) {
    if (labelOf(rows[k].text) || STOP.test(rows[k].text)) break;
    nums = signedNumbers(rows[k].text);
  }
  return nums;
}

const HEADER = /^(?:holding|investment|fund|scheme|folio)\s*details/i;
const NAME_HINT = /\b(?:fund|plan|growth|direct|regular|index|etf|scheme|idcw|dividend|cap|elss|nifty|sensex)\b/i;

function analyzeOnce(lines) {
  const allRows = toRows(lines);
  const hi = allRows.findIndex((r) => HEADER.test(r.text));
  const rows = hi >= 0 ? allRows.slice(hi + 1) : allRows;
  const stopAt = rows.findIndex((r) => STOP.test(r.text));
  const body = stopAt >= 0 ? rows.slice(0, stopAt) : rows;

  const f = { name: null, current: null, invested: null, returns: null, returnsPct: null, xirr: null, units: null, nav: null, avgNav: null, folio: null };

  // Name: the first row that looks like a scheme name and is not a labelled figure.
  const firstLabel = body.findIndex((r) => labelOf(r.text) || /^cu?rr?ent\b/i.test(r.text));
  const before = firstLabel >= 0 ? body.slice(0, firstLabel) : body.slice(0, 3);
  const nameRow = before.find((r) => NAME_HINT.test(r.text) && /[A-Za-z]{3}/.test(r.text))
    || before.find((r) => /[A-Za-z]{4}/.test(r.text) && !/\d{3,}/.test(r.text));
  if (nameRow) f.name = cleanName(nameRow.text);

  // "Current  Invested" side by side with both figures on the next row.
  if (body.some((r) => /^cu?rr?ent\b.*\binvested\b/i.test(r.text))) {
    const ci = parseCurrentInvested(body);
    if (ci.current !== undefined) { f.current = ci.current; f.invested = ci.invested; }
  }

  body.forEach((row, i) => {
    const key = labelOf(row.text);
    if (!key) return;
    const re = LABELS.find((l) => l[0] === key)[1];
    if (key === 'folio') { const m = row.text.match(/folio[^\d]*(\d[\d/ -]{3,})/i); if (m && !f.folio) f.folio = m[1].trim(); return; }
    const nums = valuesFor(body, i, re);
    if (!nums.length) return;
    if (key === 'nav' && f.nav === null) f.nav = Math.abs(nums[0]);
    else if (key === 'avgNav' && f.avgNav === null) f.avgNav = Math.abs(nums[0]);
    else if (key === 'units' && f.units === null) f.units = Math.abs(nums[0]);
    else if (key === 'xirr' && f.xirr === null) f.xirr = nums[0];
    else if (key === 'returns' && f.returns === null) { f.returns = nums[0]; f.returnsPct = nums.length > 1 ? nums[1] : null; }
    else if (key === 'invested' && f.invested === null) f.invested = Math.abs(nums[0]);
    else if (key === 'currentValue' && f.current === null) f.current = Math.abs(nums[0]);
  });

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
  const checks = [];
  const add = (id, ok, pass, fail) => checks.push({ id, ok, text: ok ? pass : fail });
  if (units && nav && current !== null) {
    const calc = units * nav;
    add('value', close(calc, current, 0.6 + units * 0.0051),
      `Units × NAV = current value (${money(calc, true)})`,
      `Units ${units} × NAV ${money(nav, true)} = ${money(calc, true)}, but the screen shows current value ${money(current, true)}`);
  }
  if (current !== null && invested !== null && f.returns !== null) {
    const calc = current - invested;
    add('returns', close(calc, f.returns, 0.03),
      `Current − invested = returns (${money(calc, true)})`,
      `Current − invested is ${money(calc, true)}, but returns read ${money(f.returns, true)}`);
  }
  if (invested && f.returns !== null && f.returnsPct !== null) {
    const pct = (f.returns / invested) * 100;
    add('returnsPct', close(pct, f.returnsPct, 0.03),
      `Returns % matches (${pct.toFixed(2)}%)`,
      `Returns of ${money(f.returns, true)} on ${money(invested, true)} is ${pct.toFixed(2)}%, but the screen shows ${f.returnsPct}%`);
  }
  if (units && f.avgNav && invested !== null) {
    const calc = units * f.avgNav;
    add('cost', close(calc, invested, 0.6 + units * 0.0051),
      `Units × average NAV = invested (${money(calc, true)})`,
      `Units ${units} × average NAV ${money(f.avgNav, true)} = ${money(calc, true)}, but invested is ${money(invested, true)}`);
  }
  checks.filter((c) => !c.ok).forEach((c) => warnings.push(c.text));

  const passed = checks.filter((c) => c.ok).length;
  const confidence = passed < checks.length ? 'review' : passed >= 3 ? 'verified' : 'low';
  if (confidence === 'low' && checks.length < 3) warnings.push('Too few figures to cross-check. Compare with your screenshot.');

  return {
    kind: 'mf',
    rows: allRows.map((r) => r.text),
    consistentLots: 0,
    lots: [],
    ok: missing.length === 0,
    missing,
    fields: { ...f, current, invested, units, nav },
    checks,
    warnings,
    confidence,
  };
}

/** Analyse a mutual fund holding-details screenshot (ML Kit style lines, or plain text). */
function analyzeFundScreenshot(input) {
  return analyzeWithRepair(input, analyzeOnce);
}

/** Mutual fund holding (the shape the Funds tab stores) from an analysis. */
function toFundHolding(a) {
  const f = a.fields;
  const item = { scheme: f.name, invested: f.invested };
  if (f.units !== null && f.units !== undefined) item.units = f.units;
  if (f.nav !== null && f.nav !== undefined) item.nav = f.nav;
  if (f.folio) item.folio = f.folio;
  return item;
}

module.exports = { analyzeFundScreenshot, toFundHolding, numbersIn };
