# Investment Tracker (Android)

A React Native (Expo) app to track your whole net worth: stocks, mutual funds, gold & silver,
property, EPF and everything else, with Indian formatting (₹, lakh, crore). All data stays on your phone.

The Android **APK is built only by GitHub Actions**. No local Android Studio or EAS account is needed.

## Get the APK

1. Open the repository's **Actions** tab → **Build Android APK** workflow.
2. Pick the latest successful run and download the APK from **Artifacts** (it arrives as a zip; unzip it).
3. Copy it to your phone and open it. Allow "Install unknown apps" for your file manager or browser when prompted.

Every push to any branch builds a new APK. You can also start one manually with **Run workflow**.
For a proper release, push a tag such as `v1.0.0`:

```bash
git tag v1.0.0 && git push origin v1.0.0
```

The APK is then attached to a **GitHub Release** with that version number.
Each build gets a higher Android version code (the workflow run number), so new APKs install over old ones and keep your data.

## What it tracks

| Tab | What goes in it | How it is valued |
| --- | --- | --- |
| **Dashboard** | Net worth, allocation chart, gains, monthly cash flow (SIPs, EPF, EMIs, rent), maturities in the next 6 months, top gainers and losers | Sum of all tabs; property loans subtracted for net worth |
| **Stocks** | Symbol, exchange, quantity, average price, sector, broker | Quantity × current price (update the price right on the card) |
| **Mutual Funds** | Scheme, category, SIP / lump sum, units, monthly SIP, folio | Units × current NAV |
| **Gold & Silver** | Jewellery, coins/bars, digital gold, SGBs, ETFs, for gold, silver and platinum | Weight × today's rate × purity (22K = 91.6%…), or a manual override |
| **Property** | Flats, houses, plots, land, commercial; stamp duty, loan, EMI, rent | Market value; net equity = value − loan |
| **EPFO** | Each EPF account: your share (incl. VPF), employer share, interest, EPS, UAN | Your share + employer share + interest (EPS shown, not counted) |
| **Others** | PPF, NPS, FD, RD, corporate FD, bonds, NSC, KVP, SSY, SCSS, Post Office schemes, REITs/InvITs, crypto, unlisted shares, ULIP/endowment, savings/cash, P2P, chit funds, loans given, gratuity, other | Your current value; FD / NSC / KVP / bonds can be **estimated** from rate and start date |

Also:
- Add, edit, duplicate (long-press) and delete holdings.
- Search, and sort by value, gain, gain %, name or most recent.
- Gain/loss in ₹ and %. CAGR is shown for one-time investments held over a year (hidden for SIP and contribution-based holdings, where it would mislead).
- **Back up / Restore** the whole portfolio as a JSON file through Android's share sheet (Drive, email, WhatsApp…).
- **CSV export** per tab or for everything, for Excel or Google Sheets.
- Light, dark or system theme, and a sample portfolio to explore (⋯ menu).

## Your data

Data is stored on the device with AsyncStorage. Uninstalling the app or clearing its storage deletes it,
so **use ⋯ → Back up data regularly**. Prices, NAVs and gold rates are entered by you; the app makes no network requests.

## Signing with your own key (recommended)

Without extra setup, the APK is signed with the standard React Native debug key. It installs and works,
but anyone could sign an "update" with that same public key. To sign with your own private key:

1. Create a keystore once, on any computer with Java:
   ```bash
   keytool -genkeypair -v -storetype PKCS12 -keystore release.keystore \
     -alias investment-tracker -keyalg RSA -keysize 2048 -validity 10000
   ```
2. Base64-encode it: `base64 -w0 release.keystore` (macOS: `base64 -i release.keystore`).
3. In GitHub → **Settings → Secrets and variables → Actions**, add:
   - `ANDROID_KEYSTORE_BASE64`: the base64 text
   - `ANDROID_KEYSTORE_PASSWORD`: the keystore password
   - `ANDROID_KEY_ALIAS`: `investment-tracker` (or the alias you chose)
   - `ANDROID_KEY_PASSWORD`: the key password (same as the keystore password for PKCS12)

Keep `release.keystore` and the passwords safe; you need the same key for every future update.
Switching from the debug key to your own key requires uninstalling the old app once, so back up your data first.

## Development

```
App.js                     root: header, tabs, menu
src/calc.js                valuation maths (pure JS, unit tested)
src/categories.js          asset classes: fields, card layout, CAGR rules
src/store.js               state, AsyncStorage persistence, sample data
src/backup.js              JSON backup/restore, CSV export
src/screens/               Dashboard, CategoryScreen
src/components/            HoldingForm, shared UI (cards, KPIs, donut chart)
plugins/withReleaseSigning.js   signs release builds when CI provides a keystore
app.json / app.config.js   Expo config (CI sets versionCode and version)
.github/workflows/android-apk.yml   APK build
```

The `android/` folder is not committed: CI generates it with `expo prebuild` on every build.
Most changes (new fields, new "Others" types) only need `src/categories.js`.

```bash
npm ci
npm test                 # unit tests (node --test)
npm run bundle:android   # checks the JS bundles for Android
npx expo start           # run on a phone with a development build
```
