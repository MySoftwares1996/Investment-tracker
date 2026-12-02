/* Investment Tracker – UI. Data lives in this browser's localStorage; use Export to back up. */
(function () {
  'use strict';

  const { CATEGORIES, Calc } = window;
  const STORAGE_KEY = 'investment-tracker:data:v1';
  const UI_KEY = 'investment-tracker:ui:v1';
  const DATA_VERSION = 1;

  // ---------------------------------------------------------------- storage --

  function emptyState() {
    const holdings = {};
    CATEGORIES.forEach((c) => { holdings[c.id] = []; });
    return { version: DATA_VERSION, settings: { goldRate: '', silverRate: '', platinumRate: '', ratesUpdated: null }, holdings };
  }

  function normalize(raw) {
    const base = emptyState();
    if (!raw || typeof raw !== 'object') return base;
    base.settings = Object.assign(base.settings, raw.settings || {});
    CATEGORIES.forEach((c) => {
      const list = raw.holdings && raw.holdings[c.id];
      base.holdings[c.id] = Array.isArray(list) ? list.filter((x) => x && typeof x === 'object').map((x) => Object.assign({ id: uid() }, x)) : [];
    });
    return base;
  }

  function loadJSON(key) {
    try { const s = localStorage.getItem(key); return s ? JSON.parse(s) : null; } catch (e) { return null; }
  }

  function saveJSON(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; }
  }

  let state = normalize(loadJSON(STORAGE_KEY));
  const ui = Object.assign({ tab: 'dashboard', sort: {}, theme: null }, loadJSON(UI_KEY) || {});
  ui.search = {};

  function persist() {
    if (!saveJSON(STORAGE_KEY, state)) toast('Could not save – browser storage is unavailable. Export a backup!', true);
  }
  function persistUI() { saveJSON(UI_KEY, { tab: ui.tab, sort: ui.sort, theme: ui.theme }); }

  // ---------------------------------------------------------------- helpers --

  function uid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'id-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function esc(s) {
    return String(s === undefined || s === null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
  const inr2 = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });
  const plain = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 4 });

  function money(v, precise) { return (precise ? inr2 : inr).format(v || 0); }

  /** Compact Indian notation: ₹12.4 L, ₹1.25 Cr. */
  function moneyShort(v) {
    const a = Math.abs(v || 0);
    const sign = v < 0 ? '−' : '';
    if (a >= 1e7) return sign + '₹' + (a / 1e7).toFixed(a >= 1e9 ? 0 : 2) + ' Cr';
    if (a >= 1e5) return sign + '₹' + (a / 1e5).toFixed(2) + ' L';
    return (v < 0 ? '−' : '') + inr.format(a);
  }

  function pct(v, digits) {
    if (v === null || v === undefined || !Number.isFinite(v)) return '—';
    return (v > 0 ? '+' : '') + (v * 100).toFixed(digits === undefined ? 2 : digits) + '%';
  }

  function signedShort(v) { return (v > 0.5 ? '+' : v < -0.5 ? '−' : '') + moneyShort(Math.abs(v || 0)); }
  function signed(v) { return (v > 0 ? '+' : v < 0 ? '−' : '') + inr.format(Math.abs(v || 0)); }
  function tone(v) { return v > 0.5 ? 'pos' : v < -0.5 ? 'neg' : ''; }

  function fmtDate(v) {
    const d = Calc.toDate(v);
    return d ? d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '';
  }

  function today() { return new Date().toISOString().slice(0, 10); }

  function catById(id) { return CATEGORIES.find((c) => c.id === id); }

  function valuate(catId, item) {
    return Calc.value(catId, item, { rates: state.settings });
  }

  function rowsFor(cat) {
    return state.holdings[cat.id].map((item) => {
      const v = valuate(cat.id, item);
      const yrs = Calc.yearsBetween(v.startDate);
      const cagr = cat.cagr && cat.cagr(item) ? Calc.cagr(v.invested, v.current, yrs) : null;
      return { item, v, cagr, gainPct: v.invested > 0 ? v.gain / v.invested : null };
    });
  }

  function catSummary(cat) { return Calc.summarize(rowsFor(cat).map((r) => r.v)); }

  // ---------------------------------------------------------------- toast ----

  let toastTimer;
  function toast(msg, isError) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.className = 'toast show' + (isError ? ' error' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.className = 'toast'; }, 3200);
  }

  // ---------------------------------------------------------------- nav ------

  function renderNav() {
    const tabs = [{ id: 'dashboard', label: 'Dashboard' }].concat(CATEGORIES);
    document.getElementById('tabs').innerHTML = tabs.map((t) => {
      const count = t.id === 'dashboard' ? '' : `<span class="count">${state.holdings[t.id].length}</span>`;
      const dot = t.color ? `<span class="dot" style="background:${t.color}"></span>` : '';
      return `<button role="tab" class="tab" data-tab="${t.id}" aria-selected="${ui.tab === t.id}">${dot}${esc(t.label)}${count}</button>`;
    }).join('');
  }

  function renderHeaderTotals() {
    const all = Calc.summarize(CATEGORIES.map((c) => catSummary(c)).map((s) => ({ invested: s.invested, current: s.current, liability: s.liability })));
    document.getElementById('headerTotals').innerHTML =
      `<span class="muted">Net worth</span> <strong>${moneyShort(all.net)}</strong>` +
      (all.invested > 0 ? ` <span class="${tone(all.gain)}">${pct(all.gainPct, 1)}</span>` : '');
  }

  // ---------------------------------------------------------------- dashboard --

  function donutSVG(parts, total) {
    const r = 70, C = 2 * Math.PI * r;
    let offset = 0;
    const arcs = total > 0 ? parts.filter((p) => p.value > 0).map((p) => {
      const len = (p.value / total) * C;
      const gap = parts.filter((x) => x.value > 0).length > 1 ? Math.min(2, len / 2) : 0;
      const seg = `<circle r="${r}" cx="90" cy="90" fill="none" stroke="${p.color}" stroke-width="26"
        stroke-dasharray="${Math.max(len - gap, 0)} ${C}" stroke-dashoffset="${-offset}"><title>${esc(p.label)}: ${moneyShort(p.value)}</title></circle>`;
      offset += len;
      return seg;
    }).join('') : `<circle r="${r}" cx="90" cy="90" fill="none" stroke="var(--line)" stroke-width="26"/>`;
    return `<svg viewBox="0 0 180 180" class="donut" role="img" aria-label="Asset allocation">
      <g transform="rotate(-90 90 90)">${arcs}</g>
      <text x="90" y="84" text-anchor="middle" class="donut-label">Assets</text>
      <text x="90" y="106" text-anchor="middle" class="donut-value">${esc(moneyShort(total))}</text>
    </svg>`;
  }

  function renderDashboard() {
    const sums = CATEGORIES.map((c) => ({ cat: c, s: catSummary(c), n: state.holdings[c.id].length }));
    const all = Calc.summarize(sums.map((x) => ({ invested: x.s.invested, current: x.s.current, liability: x.s.liability })));
    const totalHoldings = sums.reduce((a, x) => a + x.n, 0);

    if (totalHoldings === 0) {
      return `<section class="empty-hero">
        <h2>Track everything you own in one place</h2>
        <p>Add your stocks, mutual funds, gold &amp; silver, property, EPF and other investments using the tabs above.
        Everything is saved in this browser only – nothing is uploaded anywhere.</p>
        <div class="row-actions">
          <button class="btn primary" data-action="goto" data-tab="stocks">Add your first holding</button>
          <button class="btn" data-action="sample">Load sample data to explore</button>
          <button class="btn" data-action="import">Import a backup</button>
        </div>
      </section>`;
    }

    // Cash-flow commitments
    const h = state.holdings;
    const sip = h.mf.reduce((a, x) => a + Calc.num(x.sipAmount), 0);
    const epfMonthly = h.epf.filter((x) => !x.status || x.status === 'Active').reduce((a, x) => a + Calc.num(x.monthlyEmployee) + Calc.num(x.monthlyEmployer), 0);
    const otherMonthly = h.others.reduce((a, x) => a + Calc.num(x.monthly), 0);
    const emi = h.property.reduce((a, x) => a + Calc.num(x.emi), 0);
    const rent = h.property.reduce((a, x) => a + Calc.num(x.rent), 0);

    // Movers across all holdings
    const movers = [];
    CATEGORIES.forEach((c) => rowsFor(c).forEach((r) => {
      if (r.v.invested > 0 && Math.abs(r.v.gain) > 0.5) movers.push({ cat: c, name: r.item[c.titleKey], gain: r.v.gain, gainPct: r.gainPct });
    }));
    movers.sort((a, b) => b.gain - a.gain);
    const gainers = movers.filter((m) => m.gain > 0).slice(0, 5);
    const losers = movers.filter((m) => m.gain < 0).slice(-5).reverse();

    // Upcoming maturities (next 180 days, plus anything already matured but still listed)
    const maturities = h.others
      .filter((x) => Calc.toDate(x.maturityDate))
      .map((x) => ({ x, days: Calc.daysBetween(today(), x.maturityDate) }))
      .filter((m) => m.days !== null && m.days <= 180)
      .sort((a, b) => a.days - b.days);

    const assetTotal = all.current;
    const parts = sums.map((x) => ({ label: x.cat.label, value: x.s.current, color: x.cat.color }));

    const kpis = `
      <div class="kpis">
        <div class="kpi feature"><div class="kpi-label">Net worth</div><div class="kpi-value">${moneyShort(all.net)}</div><div class="kpi-sub">${money(all.net)}</div></div>
        <div class="kpi"><div class="kpi-label">Current value</div><div class="kpi-value">${moneyShort(all.current)}</div><div class="kpi-sub">${totalHoldings} holdings</div></div>
        <div class="kpi"><div class="kpi-label">Invested</div><div class="kpi-value">${moneyShort(all.invested)}</div><div class="kpi-sub">${money(all.invested)}</div></div>
        <div class="kpi"><div class="kpi-label">Total gain</div><div class="kpi-value ${tone(all.gain)}">${signedShort(all.gain)}</div><div class="kpi-sub ${tone(all.gain)}">${pct(all.gainPct)}</div></div>
        <div class="kpi"><div class="kpi-label">Loans</div><div class="kpi-value">${moneyShort(all.liability)}</div><div class="kpi-sub">Property loans outstanding</div></div>
      </div>`;

    const legend = sums.filter((x) => x.n > 0).map((x) => `
      <li><span class="dot" style="background:${x.cat.color}"></span><span class="legend-name">${esc(x.cat.label)}</span>
      <span class="legend-pct">${assetTotal > 0 ? ((x.s.current / assetTotal) * 100).toFixed(1) : '0.0'}%</span></li>`).join('');

    const catTable = `
      <div class="table-wrap"><table class="data compact">
        <thead><tr><th>Asset class</th><th class="num">Holdings</th><th class="num">Invested</th><th class="num">Current value</th><th class="num">Gain / loss</th><th class="num">Share</th></tr></thead>
        <tbody>${sums.map((x) => `
          <tr class="clickable" data-action="goto" data-tab="${x.cat.id}">
            <td data-label="Asset class"><span class="dot" style="background:${x.cat.color}"></span>${esc(x.cat.label)}</td>
            <td class="num" data-label="Holdings">${x.n}</td>
            <td class="num" data-label="Invested">${money(x.s.invested)}</td>
            <td class="num" data-label="Current value">${money(x.s.current)}</td>
            <td class="num ${tone(x.s.gain)}" data-label="Gain / loss">${signed(x.s.gain)}<small>${pct(x.s.gainPct)}</small></td>
            <td class="num" data-label="Share">${assetTotal > 0 ? ((x.s.current / assetTotal) * 100).toFixed(1) : '0.0'}%</td>
          </tr>`).join('')}
        </tbody>
        <tfoot><tr><td>Total</td><td class="num">${totalHoldings}</td><td class="num">${money(all.invested)}</td><td class="num">${money(all.current)}</td>
          <td class="num ${tone(all.gain)}">${signed(all.gain)}<small>${pct(all.gainPct)}</small></td><td class="num">100%</td></tr></tfoot>
      </table></div>`;

    const flowRow = (label, v, cls) => v > 0 ? `<li><span>${label}</span><strong class="${cls || ''}">${money(v)}</strong></li>` : '';
    const flows = [flowRow('Mutual fund SIPs', sip), flowRow('EPF contributions (you + employer)', epfMonthly), flowRow('Other monthly contributions', otherMonthly), flowRow('Home loan EMIs', emi, 'neg'), flowRow('Rental income', rent, 'pos')].join('');

    const moverList = (list) => list.length ? list.map((m) => `
      <li><span class="dot" style="background:${m.cat.color}"></span><span class="mover-name">${esc(m.name)}</span>
      <span class="${tone(m.gain)}">${signed(m.gain)} <small>${pct(m.gainPct, 1)}</small></span></li>`).join('') : '<li class="muted">None yet</li>';

    const maturityList = maturities.length ? maturities.map((m) => `
      <li><span class="mover-name">${esc(m.x.name)} <small class="muted">${esc(m.x.type || '')}</small></span>
      <span class="${m.days < 0 ? 'neg' : m.days <= 30 ? 'warn' : ''}">${fmtDate(m.x.maturityDate)} · ${m.days < 0 ? 'matured ' + -m.days + 'd ago' : m.days === 0 ? 'today' : 'in ' + m.days + 'd'}</span></li>`).join('')
      : '<li class="muted">Nothing maturing in the next 6 months</li>';

    const staleRates = h.metals.length && !(Calc.num(state.settings.goldRate) > 0 || Calc.num(state.settings.silverRate) > 0)
      ? `<div class="notice">Gold &amp; silver are valued at purchase cost until you enter today's rates. <button class="link" data-action="goto" data-tab="metals">Set rates →</button></div>` : '';

    return `
      ${staleRates}
      ${kpis}
      <div class="grid-2">
        <section class="card">
          <h3>Asset allocation</h3>
          <div class="alloc">${donutSVG(parts, assetTotal)}<ul class="legend">${legend}</ul></div>
        </section>
        <section class="card">
          <h3>Monthly cash flow</h3>
          ${flows ? `<ul class="kv">${flows}</ul>` : '<p class="muted">Add SIP amounts, EPF contributions, EMIs or rent to see your monthly commitments.</p>'}
          <h3 class="mt">Upcoming maturities</h3>
          <ul class="kv">${maturityList}</ul>
        </section>
      </div>
      <section class="card"><h3>By asset class</h3>${catTable}</section>
      <div class="grid-2">
        <section class="card"><h3>Top gainers</h3><ul class="kv">${moverList(gainers)}</ul></section>
        <section class="card"><h3>Top losers</h3><ul class="kv">${moverList(losers)}</ul></section>
      </div>`;
  }

  // ---------------------------------------------------------------- category tab --

  function columnsFor(cat) {
    const cols = cat.fields.filter((f) => f.table).map((f) => ({
      key: f.key, label: f.short || f.label.replace(/ \(₹\)$/, ''), field: f, money: f.money, num: f.type === 'number', date: f.type === 'date',
    }));
    (cat.extraCols || []).forEach((c) => cols.push(Object.assign({ num: true }, c)));
    cols.push(
      { key: '_invested', label: 'Invested', money: true, num: true, get: (r) => r.v.invested },
      { key: '_current', label: 'Current value', money: true, num: true, get: (r) => r.v.current },
      { key: '_gain', label: 'Gain / loss', num: true, get: (r) => r.v.gain },
    );
    if (cat.cagr) cols.push({ key: '_cagr', label: 'CAGR', num: true, get: (r) => r.cagr });
    return cols;
  }

  function sortValue(r, col) {
    if (col.get) { const v = col.get(r); return v === null || v === undefined ? -Infinity : v; }
    const raw = r.item[col.key];
    if (col.num) return Calc.has(raw) ? Calc.num(raw) : -Infinity;
    if (col.date) { const d = Calc.toDate(raw); return d ? d.getTime() : -Infinity; }
    return String(raw || '').toLowerCase();
  }

  function cellHTML(r, col, cat) {
    const label = esc(col.label);
    if (col.key === '_gain') {
      return `<td class="num ${tone(r.v.gain)}" data-label="${label}">${signed(r.v.gain)}<small>${pct(r.gainPct)}</small></td>`;
    }
    if (col.key === '_cagr') {
      return `<td class="num ${tone(r.cagr || 0)}" data-label="${label}" title="Annualised return – shown for one-time investments held over 1 year with a start date">${r.cagr === null ? '<span class="muted">—</span>' : pct(r.cagr, 1)}</td>`;
    }
    if (col.key === '_current') {
      const badge = r.v.estimated ? ' <span class="badge" title="Estimated from interest rate and start date">est.</span>'
        : r.v.fromRate ? ' <span class="badge" title="Weight × today\'s rate × purity">@rate</span>' : '';
      return `<td class="num strong" data-label="${label}">${money(r.v.current)}${badge}</td>`;
    }
    if (col.get) {
      return `<td class="num" data-label="${label}">${col.money ? money(col.get(r)) : esc(col.get(r))}</td>`;
    }
    const raw = r.item[col.key];
    if (col.field && col.field.inline) {
      return `<td class="num" data-label="${label}"><input class="inline-input" type="number" step="any" inputmode="decimal"
        aria-label="${label} for ${esc(r.item[cat.titleKey])}" data-cat="${cat.id}" data-id="${esc(r.item.id)}" data-key="${col.key}"
        value="${Calc.has(raw) ? esc(raw) : ''}" placeholder="—"></td>`;
    }
    if (col.key === cat.titleKey) {
      return `<td class="title-cell" data-label="${label}"><button class="link strong" data-action="edit" data-cat="${cat.id}" data-id="${esc(r.item.id)}">${esc(raw)}</button>${r.item.notes ? `<small class="muted note">${esc(r.item.notes)}</small>` : ''}</td>`;
    }
    let text;
    if (!Calc.has(raw) && col.num) text = '<span class="muted">—</span>';
    else if (col.money) text = money(Calc.num(raw), true);
    else if (col.num) text = plain.format(Calc.num(raw)) + (col.key === 'rate' ? '%' : '');
    else if (col.date) text = esc(fmtDate(raw)) || '<span class="muted">—</span>';
    else text = esc(raw) || '<span class="muted">—</span>';
    return `<td class="${col.num ? 'num' : col.date ? '' : 'wrap'}" data-label="${label}">${text}</td>`;
  }

  function ratesPanel() {
    const s = state.settings;
    const input = (key, label) => `<label class="rate-field"><span>${label}</span>
      <span class="input-prefix"><em>₹</em><input type="number" step="any" min="0" inputmode="decimal" data-rate="${key}" value="${esc(s[key])}" placeholder="per gram"></span></label>`;
    return `<section class="card rates">
      <div class="rates-head"><h3>Today's rates <small class="muted">(per gram, fine 24K / 999)</small></h3>
        <span class="muted small">${s.ratesUpdated ? 'Updated ' + fmtDate(s.ratesUpdated) : 'Not set yet'}</span></div>
      <div class="rates-grid">${input('goldRate', 'Gold 24K')}${input('silverRate', 'Silver 999')}${input('platinumRate', 'Platinum')}</div>
      <p class="muted small">Holdings are valued at weight × rate × purity (22K = 91.6%, 18K = 75%…). For ETFs, mutual funds or SGBs enter a "current value override" instead, or use units as grams.</p>
    </section>`;
  }

  function renderCategory(cat) {
    const all = rowsFor(cat);
    const q = (ui.search[cat.id] || '').trim().toLowerCase();
    const rows = q ? all.filter((r) => cat.fields.some((f) => String(r.item[f.key] || '').toLowerCase().includes(q))) : all.slice();
    const cols = columnsFor(cat);
    const sort = ui.sort[cat.id];
    if (sort) {
      const col = cols.find((c) => c.key === sort.key);
      if (col) {
        rows.sort((a, b) => {
          const x = sortValue(a, col), y = sortValue(b, col);
          return (x < y ? -1 : x > y ? 1 : 0) * (sort.dir === 'desc' ? -1 : 1);
        });
      }
    }
    const s = Calc.summarize(all.map((r) => r.v));
    const shownSum = Calc.summarize(rows.map((r) => r.v));

    const summary = `
      <div class="kpis small">
        <div class="kpi"><div class="kpi-label">Current value</div><div class="kpi-value">${moneyShort(s.current)}</div></div>
        <div class="kpi"><div class="kpi-label">Invested</div><div class="kpi-value">${moneyShort(s.invested)}</div></div>
        <div class="kpi"><div class="kpi-label">Gain / loss</div><div class="kpi-value ${tone(s.gain)}">${pct(s.gainPct)}</div><div class="kpi-sub ${tone(s.gain)}">${signed(s.gain)}</div></div>
        ${cat.id === 'property' ? `<div class="kpi"><div class="kpi-label">Net equity</div><div class="kpi-value">${moneyShort(s.net)}</div><div class="kpi-sub">after ${moneyShort(s.liability)} loans</div></div>`
          : `<div class="kpi"><div class="kpi-label">Holdings</div><div class="kpi-value">${all.length}</div></div>`}
      </div>`;

    const head = cols.map((c) => {
      const active = sort && sort.key === c.key;
      const arrow = active ? (sort.dir === 'desc' ? '▼' : '▲') : '';
      return `<th class="${c.num ? 'num' : ''}" aria-sort="${active ? (sort.dir === 'desc' ? 'descending' : 'ascending') : 'none'}">
        <button class="th-btn" data-action="sort" data-cat="${cat.id}" data-key="${c.key}">${esc(c.label)}<span class="arrow">${arrow}</span></button></th>`;
    }).join('') + '<th class="actions-col"><span class="sr-only">Actions</span></th>';

    const body = rows.map((r) => `<tr>${cols.map((c) => cellHTML(r, c, cat)).join('')}
      <td class="actions-col"><button class="icon-btn" title="Edit" aria-label="Edit" data-action="edit" data-cat="${cat.id}" data-id="${esc(r.item.id)}">✎</button>
      <button class="icon-btn" title="Duplicate" aria-label="Duplicate" data-action="duplicate" data-cat="${cat.id}" data-id="${esc(r.item.id)}">⧉</button>
      <button class="icon-btn danger" title="Delete" aria-label="Delete" data-action="delete" data-cat="${cat.id}" data-id="${esc(r.item.id)}">✕</button></td></tr>`).join('');

    const firstNumIdx = cols.findIndex((c) => c.key === '_invested');
    const foot = rows.length > 1 ? `<tfoot><tr>
      <td colspan="${firstNumIdx}">${q ? 'Filtered total' : 'Total'} (${rows.length})</td>
      <td class="num">${money(shownSum.invested)}</td><td class="num">${money(shownSum.current)}</td>
      <td class="num ${tone(shownSum.gain)}">${signed(shownSum.gain)}<small>${pct(shownSum.gainPct)}</small></td>${'<td></td>'.repeat(cols.length - firstNumIdx - 2)}</tr></tfoot>` : '';

    const table = all.length === 0
      ? `<div class="empty"><p>No ${esc(cat.label.toLowerCase())} added yet.</p><button class="btn primary" data-action="add" data-cat="${cat.id}">+ Add ${esc(cat.singular)}</button></div>`
      : rows.length === 0 ? `<div class="empty"><p>No matches for “${esc(q)}”.</p></div>`
      : `<div class="table-wrap"><table class="data cards-on-mobile"><thead><tr>${head}</tr></thead><tbody>${body}</tbody>${foot}</table></div>`;

    return `
      <div class="section-head">
        <div><h2>${esc(cat.label)}</h2><p class="muted">${esc(cat.blurb)}</p></div>
      </div>
      ${cat.id === 'metals' ? ratesPanel() : ''}
      ${summary}
      <section class="card">
        <div class="toolbar">
          <input type="search" class="search" placeholder="Search ${esc(cat.label.toLowerCase())}…" data-search="${cat.id}" value="${esc(ui.search[cat.id] || '')}" aria-label="Search">
          <div class="toolbar-actions">
            <button class="btn" data-action="csv" data-cat="${cat.id}" ${all.length ? '' : 'disabled'}>Export CSV</button>
            <button class="btn primary" data-action="add" data-cat="${cat.id}">+ Add ${esc(cat.singular)}</button>
          </div>
        </div>
        ${table}
      </section>`;
  }

  // ---------------------------------------------------------------- render ---

  function render() {
    if (ui.tab !== 'dashboard' && !catById(ui.tab)) ui.tab = 'dashboard';
    renderNav();
    renderHeaderTotals();
    const main = document.getElementById('main');
    const focused = document.activeElement;
    const restoreSearch = focused && focused.dataset && focused.dataset.search ? { cat: focused.dataset.search, pos: focused.selectionStart } : null;
    main.innerHTML = ui.tab === 'dashboard' ? renderDashboard() : renderCategory(catById(ui.tab));
    if (restoreSearch) {
      const el = main.querySelector(`[data-search="${restoreSearch.cat}"]`);
      if (el) { el.focus(); el.setSelectionRange(restoreSearch.pos, restoreSearch.pos); }
    }
  }

  // ---------------------------------------------------------------- form -----

  const dialog = document.getElementById('itemDialog');
  const form = document.getElementById('itemForm');
  let editing = null; // { catId, id|null }

  function fieldHTML(f, value) {
    const id = 'f_' + f.key;
    const req = f.required ? ' required' : '';
    const v = value === undefined || value === null ? '' : value;
    let control;
    if (f.type === 'select') {
      const opts = f.options.slice();
      if (v && !opts.includes(v)) opts.push(v);
      control = `<select id="${id}" name="${f.key}"${req}>${f.required ? '' : '<option value="">—</option>'}${opts.map((o) => `<option ${o === v ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
    } else if (f.type === 'textarea') {
      control = `<textarea id="${id}" name="${f.key}" rows="2">${esc(v)}</textarea>`;
    } else {
      const extra = f.type === 'number' ? ` step="${f.step || 'any'}" inputmode="decimal"${f.min !== undefined ? ` min="${f.min}"` : ''}${f.max !== undefined ? ` max="${f.max}"` : ''}` : '';
      control = `<input id="${id}" name="${f.key}" type="${f.type}" value="${esc(v)}"${extra}${req}${f.placeholder ? ` placeholder="${esc(f.placeholder)}"` : ''}>`;
    }
    return `<div class="field ${f.type === 'textarea' ? 'wide' : ''}"><label for="${id}">${esc(f.label)}${f.required ? ' <span class="req">*</span>' : ''}</label>${control}${f.hint ? `<small class="muted">${esc(f.hint)}</small>` : ''}</div>`;
  }

  function openForm(catId, id, prefill) {
    const cat = catById(catId);
    const item = id ? state.holdings[catId].find((x) => x.id === id) : (prefill || {});
    if (id && !item) return;
    editing = { catId, id: id || null };
    document.getElementById('dialogTitle').textContent = (id ? 'Edit ' : 'Add ') + cat.singular;
    const defaults = !id && !prefill ? defaultsFor(catId) : {};
    document.getElementById('formFields').innerHTML = cat.fields.map((f) => fieldHTML(f, item[f.key] !== undefined ? item[f.key] : defaults[f.key])).join('');
    document.getElementById('deleteInForm').hidden = !id;
    updatePreview();
    if (typeof dialog.showModal === 'function') dialog.showModal(); else dialog.setAttribute('open', '');
    const first = form.querySelector('input, select, textarea');
    if (first) first.focus();
  }

  function defaultsFor(catId) {
    if (catId === 'stocks') return { exchange: 'NSE' };
    if (catId === 'metals') return { metal: 'Gold', purity: '22K (916)', form: 'Jewellery' };
    if (catId === 'epf') return { rate: '8.25', status: 'Active', asOn: today() };
    if (catId === 'others') return { type: 'PPF' };
    return {};
  }

  function readForm() {
    const cat = catById(editing.catId);
    const data = {};
    cat.fields.forEach((f) => {
      const el = form.elements[f.key];
      if (!el) return;
      const v = el.value.trim();
      if (v !== '') data[f.key] = f.type === 'number' ? Calc.num(v) : v;
    });
    return data;
  }

  function updatePreview() {
    if (!editing) return;
    const v = valuate(editing.catId, readForm());
    document.getElementById('formPreview').innerHTML =
      `Invested <strong>${money(v.invested)}</strong> · Current <strong>${money(v.current)}</strong>${v.estimated ? ' <span class="badge">est.</span>' : ''} · <span class="${tone(v.gain)}">${signed(v.gain)}</span>`;
  }

  function closeForm() {
    editing = null;
    if (typeof dialog.close === 'function') dialog.close(); else dialog.removeAttribute('open');
  }

  form.addEventListener('input', updatePreview);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!editing) return;
    if (!form.reportValidity()) return;
    const data = readForm();
    const list = state.holdings[editing.catId];
    const cat = catById(editing.catId);
    if (editing.id) {
      const idx = list.findIndex((x) => x.id === editing.id);
      list[idx] = Object.assign({ id: editing.id, createdAt: list[idx].createdAt }, data, { updatedAt: new Date().toISOString() });
      toast('Updated ' + (data[cat.titleKey] || cat.singular));
    } else {
      list.push(Object.assign({ id: uid(), createdAt: new Date().toISOString() }, data));
      toast('Added ' + (data[cat.titleKey] || cat.singular));
    }
    persist();
    closeForm();
    render();
  });
  document.getElementById('cancelForm').addEventListener('click', closeForm);
  document.getElementById('closeDialog').addEventListener('click', closeForm);
  document.getElementById('deleteInForm').addEventListener('click', () => {
    if (!editing || !editing.id) return;
    const { catId, id } = editing;
    if (deleteItem(catId, id)) closeForm();
  });
  dialog.addEventListener('cancel', () => { editing = null; });

  function deleteItem(catId, id) {
    const cat = catById(catId);
    const list = state.holdings[catId];
    const idx = list.findIndex((x) => x.id === id);
    if (idx < 0) return false;
    const name = list[idx][cat.titleKey] || cat.singular;
    if (!confirm(`Delete "${name}"? This cannot be undone.`)) return false;
    list.splice(idx, 1);
    persist();
    render();
    toast('Deleted ' + name);
    return true;
  }

  // ---------------------------------------------------------------- import/export --

  function download(filename, text, type) {
    const blob = new Blob([text], { type });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 0);
  }

  function exportJSON() {
    const payload = Object.assign({ app: 'investment-tracker', exportedAt: new Date().toISOString() }, state);
    download(`investment-tracker-backup-${today()}.json`, JSON.stringify(payload, null, 2), 'application/json');
    toast('Backup downloaded');
  }

  function csvCell(v) {
    const s = v === undefined || v === null ? '' : String(v);
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  function exportCSV(cat) {
    const header = cat.fields.map((f) => f.label).concat(['Invested (₹)', 'Current value (₹)', 'Gain (₹)', 'Gain %', 'CAGR %']);
    const lines = [header.map(csvCell).join(',')];
    rowsFor(cat).forEach((r) => {
      const vals = cat.fields.map((f) => r.item[f.key]);
      vals.push(r.v.invested.toFixed(2), r.v.current.toFixed(2), r.v.gain.toFixed(2),
        r.gainPct === null ? '' : (r.gainPct * 100).toFixed(2), r.cagr === null ? '' : (r.cagr * 100).toFixed(2));
      lines.push(vals.map(csvCell).join(','));
    });
    download(`${cat.id}-${today()}.csv`, '﻿' + lines.join('\n'), 'text/csv;charset=utf-8');
  }

  function importJSON(file) {
    const reader = new FileReader();
    reader.onload = () => {
      let parsed;
      try { parsed = JSON.parse(reader.result); } catch (e) { toast('That file is not valid JSON', true); return; }
      if (!parsed || typeof parsed !== 'object' || !parsed.holdings) { toast('Not an Investment Tracker backup file', true); return; }
      const incoming = normalize(parsed);
      const count = CATEGORIES.reduce((a, c) => a + incoming.holdings[c.id].length, 0);
      const current = CATEGORIES.reduce((a, c) => a + state.holdings[c.id].length, 0);
      if (current > 0 && !confirm(`Replace your current ${current} holdings with ${count} holdings from the backup?`)) return;
      state = incoming;
      persist();
      render();
      toast(`Imported ${count} holdings`);
    };
    reader.readAsText(file);
  }

  // ---------------------------------------------------------------- sample data --

  function sampleData() {
    const y = (n) => { const d = new Date(); d.setFullYear(d.getFullYear() - n); return d.toISOString().slice(0, 10); };
    const inDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
    const s = emptyState();
    s.settings = { goldRate: 13000, silverRate: 175, platinumRate: 4200, ratesUpdated: today() };
    const add = (cat, items) => { s.holdings[cat] = items.map((x) => Object.assign({ id: uid() }, x)); };
    add('stocks', [
      { name: 'HDFCBANK', exchange: 'NSE', qty: 120, avgPrice: 1480, currentPrice: 1925, sector: 'Banking', buyDate: y(3), broker: 'Zerodha' },
      { name: 'INFY', exchange: 'NSE', qty: 80, avgPrice: 1620, currentPrice: 1540, sector: 'IT', buyDate: y(2), broker: 'Zerodha' },
      { name: 'TATAMOTORS', exchange: 'NSE', qty: 200, avgPrice: 410, currentPrice: 720, sector: 'Auto', buyDate: y(4), broker: 'Groww' },
      { name: 'ITC', exchange: 'BSE', qty: 300, avgPrice: 265, currentPrice: 418, sector: 'FMCG', buyDate: y(5), broker: 'Groww' },
    ]);
    add('mf', [
      { scheme: 'Flexi Cap Fund – Direct Growth', amc: 'Sample AMC', fundType: 'Equity – Flexi / Multi cap', mode: 'SIP', invested: 360000, units: 5210.4, nav: 92.35, sipAmount: 10000, sipDay: 5, startDate: y(3) },
      { scheme: 'Nifty 50 Index Fund – Direct', amc: 'Sample AMC', fundType: 'Index fund / ETF', mode: 'SIP + Lump sum', invested: 250000, units: 11420, nav: 26.1, sipAmount: 5000, sipDay: 10, startDate: y(2) },
      { scheme: 'Tax Saver (ELSS) – Direct', amc: 'Sample AMC', fundType: 'ELSS (tax saver)', mode: 'Lump sum', invested: 150000, units: 1650, nav: 118.4, startDate: y(4) },
    ]);
    add('metals', [
      { description: 'Wedding jewellery', metal: 'Gold', form: 'Jewellery', purity: '22K (916)', weight: 80, purchasePrice: 360000, purchaseDate: y(8), location: 'Bank locker' },
      { description: 'SGB 2021-22 Series V', metal: 'Gold', form: 'Sovereign Gold Bond (SGB)', purity: 'Fine (24K / 999)', weight: 20, purchasePrice: 96000, purchaseDate: y(4), location: 'RBI Retail Direct' },
      { description: 'Silver coins', metal: 'Silver', form: 'Coin / Bar', purity: 'Fine (24K / 999)', weight: 500, purchasePrice: 38000, purchaseDate: y(3) },
    ]);
    add('property', [
      { name: '2BHK apartment', propType: 'Residential – Flat', location: 'Pune', purchasePrice: 6500000, otherCosts: 450000, marketValue: 9200000, loanOutstanding: 3100000, emi: 42000, rent: 22000, purchaseDate: y(6) },
      { name: 'Residential plot', propType: 'Plot / Land', location: 'Hometown', purchasePrice: 1200000, otherCosts: 80000, marketValue: 2000000, purchaseDate: y(7) },
    ]);
    add('epf', [
      { employer: 'Current employer', uan: '100XXXXXXX01', employeeShare: 520000, employerShare: 160000, interest: 185000, epsBalance: 125000, monthlyEmployee: 7200, monthlyEmployer: 2200, rate: 8.25, joinDate: y(5), asOn: today(), status: 'Active' },
      { employer: 'Previous employer', uan: '100XXXXXXX01', employeeShare: 140000, employerShare: 43000, interest: 52000, epsBalance: 60000, rate: 8.25, joinDate: y(9), status: 'Previous employer – not transferred' },
    ]);
    add('others', [
      { name: 'PPF account', type: 'PPF', institution: 'SBI', invested: 600000, currentValue: 812000, rate: 7.1, startDate: y(6), maturityDate: inDays(365 * 9), monthly: 12500 },
      { name: 'NPS Tier I', type: 'NPS', institution: 'NSDL', invested: 300000, currentValue: 382000, startDate: y(4), monthly: 5000 },
      { name: 'Bank FD', type: 'Fixed Deposit (FD)', institution: 'HDFC Bank', invested: 200000, rate: 7.25, startDate: y(1), maturityDate: inDays(45) },
      { name: 'NSC VIII', type: 'NSC', institution: 'Post Office', invested: 100000, rate: 7.7, startDate: y(2), maturityDate: inDays(365 * 3) },
      { name: 'Bitcoin', type: 'Crypto', institution: 'Exchange', invested: 50000, currentValue: 41000, startDate: y(1) },
      { name: 'Emergency fund', type: 'Savings / Cash', institution: 'Savings a/c', invested: 300000, currentValue: 300000 },
    ]);
    return s;
  }

  // ---------------------------------------------------------------- theme ----

  function applyTheme() {
    if (ui.theme) document.documentElement.setAttribute('data-theme', ui.theme);
    else document.documentElement.removeAttribute('data-theme');
    const dark = ui.theme ? ui.theme === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
    const btn = document.getElementById('themeBtn');
    btn.textContent = dark ? '☀' : '☾';
    btn.setAttribute('aria-label', dark ? 'Switch to light theme' : 'Switch to dark theme');
  }

  // ---------------------------------------------------------------- events ---

  document.addEventListener('click', (e) => {
    const tab = e.target.closest('[data-tab].tab');
    if (tab) { ui.tab = tab.dataset.tab; persistUI(); render(); window.scrollTo({ top: 0 }); return; }

    const el = e.target.closest('[data-action]');
    if (!el) return;
    const { action, cat, id } = el.dataset;
    switch (action) {
      case 'goto': ui.tab = el.dataset.tab; persistUI(); render(); window.scrollTo({ top: 0 }); break;
      case 'add': openForm(cat); break;
      case 'edit': openForm(cat, id); break;
      case 'duplicate': {
        const src = state.holdings[cat].find((x) => x.id === id);
        if (src) { const copy = Object.assign({}, src); delete copy.id; openForm(cat, null, copy); }
        break;
      }
      case 'delete': deleteItem(cat, id); break;
      case 'csv': exportCSV(catById(cat)); break;
      case 'sort': {
        const cur = ui.sort[cat];
        ui.sort[cat] = cur && cur.key === el.dataset.key ? (cur.dir === 'asc' ? { key: cur.key, dir: 'desc' } : null) : { key: el.dataset.key, dir: 'asc' };
        if (!ui.sort[cat]) delete ui.sort[cat];
        persistUI(); render();
        break;
      }
      case 'sample':
        state = sampleData(); persist(); render(); toast('Sample data loaded – clear it from the menu when done');
        break;
      case 'import': document.getElementById('importFile').click(); break;
    }
  });

  document.addEventListener('input', (e) => {
    const t = e.target;
    if (t.dataset.search) { ui.search[t.dataset.search] = t.value; render(); }
  });

  document.addEventListener('change', (e) => {
    const t = e.target;
    if (t.classList.contains('inline-input')) {
      const item = state.holdings[t.dataset.cat].find((x) => x.id === t.dataset.id);
      if (!item) return;
      if (t.value.trim() === '') delete item[t.dataset.key]; else item[t.dataset.key] = Calc.num(t.value);
      item.updatedAt = new Date().toISOString();
      persist(); render();
    } else if (t.dataset.rate) {
      state.settings[t.dataset.rate] = t.value.trim() === '' ? '' : Calc.num(t.value);
      state.settings.ratesUpdated = today();
      persist(); render();
      toast('Rates updated – holdings revalued');
    }
  });

  document.getElementById('themeBtn').addEventListener('click', () => {
    const dark = ui.theme ? ui.theme === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
    ui.theme = dark ? 'light' : 'dark';
    persistUI(); applyTheme();
  });

  document.getElementById('exportBtn').addEventListener('click', exportJSON);
  document.getElementById('importBtn').addEventListener('click', () => document.getElementById('importFile').click());
  document.getElementById('importFile').addEventListener('change', (e) => {
    const f = e.target.files && e.target.files[0];
    if (f) importJSON(f);
    e.target.value = '';
  });
  document.getElementById('sampleBtn').addEventListener('click', () => {
    const n = CATEGORIES.reduce((a, c) => a + state.holdings[c.id].length, 0);
    if (n > 0 && !confirm('Replace your current data with sample data? Export a backup first if you want to keep it.')) return;
    state = sampleData(); persist(); render(); toast('Sample data loaded');
  });
  document.getElementById('clearBtn').addEventListener('click', () => {
    if (!confirm('Delete ALL holdings and settings from this browser? Export a backup first if you want to keep them.')) return;
    state = emptyState(); persist(); render(); toast('All data cleared');
  });

  // Close the overflow menu after choosing an item
  document.querySelectorAll('.menu-list button').forEach((b) => b.addEventListener('click', () => { b.closest('details').open = false; }));

  window.addEventListener('storage', (e) => { if (e.key === STORAGE_KEY) { state = normalize(loadJSON(STORAGE_KEY)); render(); } });

  applyTheme();
  render();
})();
