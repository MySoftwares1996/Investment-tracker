# Investment Tracker

A personal net-worth and investment tracker for Indian investors. It runs entirely in your browser:
no sign-up, no server, and your data never leaves your device.

## What it tracks

| Tab | What goes in it | How it is valued |
| --- | --- | --- |
| **Dashboard** | Net worth, allocation donut, gains, monthly cash flow (SIPs, EPF, EMIs, rent), upcoming maturities, top gainers/losers | Sum of all tabs; property loans subtracted for net worth |
| **Stocks** | Shares with exchange, quantity, average price, sector, broker | Quantity × current price (edit the price inline in the table) |
| **Mutual Funds** | Scheme, category, SIP / lump sum, folio, units, monthly SIP | Units × current NAV (inline editable) |
| **Gold & Silver** | Jewellery, coins/bars, digital gold, SGBs, ETFs, for gold, silver and platinum | Weight × today's rate × purity (22K = 91.6%, 18K = 75%…), or a manual override |
| **Property** | Flats, houses, plots, land, commercial; stamp duty, loan, EMI, rent | Market value; net equity = value − loan outstanding |
| **EPFO** | One row per EPF account: employee share (incl. VPF), employer share, interest, EPS, UAN | Employee + employer + interest. EPS (pension) is shown but not counted |
| **Others** | PPF, NPS, FD, RD, corporate FD, bonds, NSC, KVP, SSY, SCSS, Post Office schemes, REITs/InvITs, crypto, unlisted shares, ULIPs/endowment, savings/cash, P2P, chit funds, loans given, gratuity, anything else | Your current value. For FD, NSC, KVP, bonds and PO time deposits you can leave it blank and it is estimated from the interest rate and start date (marked **est.**) |

Other features:

- Add, edit, duplicate and delete holdings; search and sort every table by clicking a column header.
- Gain/loss in ₹ and %, plus **CAGR** for one-time investments held over a year. CAGR is hidden for SIP and contribution-based holdings (EPF, PPF, NPS, RD), where it would understate returns.
- Indian number formatting (₹1,25,000, ₹12.5 L, ₹1.4 Cr).
- **Backup / Restore** the whole portfolio as a JSON file, and **Export CSV** for any tab (opens in Excel / Google Sheets).
- Light and dark themes, and a mobile-friendly layout where tables become cards.
- "Load sample data" (in the ⋯ menu) to try it out.

## Running it

Open `index.html` in any modern browser. That's it: no build step, no dependencies.

Or serve the folder locally:

```bash
npm start          # python3 -m http.server 8080, then open http://localhost:8080
```

To host it for yourself, enable **GitHub Pages** for this repository (Settings → Pages → deploy from branch, root folder).
Data stays in each visitor's own browser, so hosting it publicly doesn't expose anything you enter.

## Your data

- Everything is saved in your browser's `localStorage` on this device only.
- Clearing browser data, or using a different browser or device, means you won't see it. **Use Backup regularly** and keep the JSON file somewhere safe. Restore it anywhere to continue.
- Prices, NAVs and gold rates are entered by you. Nothing is fetched from the internet.

## Development

```
index.html          page shell
css/styles.css      styles (light/dark tokens, responsive layout)
js/calc.js          pure valuation maths (shared by browser and tests)
js/categories.js    asset-class definitions: fields, table columns, CAGR rules
js/app.js           rendering, forms, storage, import/export
tests/              unit tests for calc.js
```

Adding a field or a new asset type is mostly a matter of editing `js/categories.js`; the form and table are generated from it.

```bash
npm test           # runs node --test (Node 18+)
```
