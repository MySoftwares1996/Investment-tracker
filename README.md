# Investment Tracker (Android)

A React Native (Expo) app to track your whole net worth: stocks, mutual funds, gold & silver,
property, EPF and everything else, with Indian formatting (₹, lakh, crore). All data stays on your phone.

The Android **APK is built only by GitHub Actions**. No local Android Studio or EAS account is needed.

## Get the APK

1. Open the repository's **Actions** tab → **Build Android APK** workflow.
2. Pick the latest successful run and download the APK from **Artifacts** (it arrives as a zip; unzip it).
3. Copy it to your phone and open it. Allow "Install unknown apps" for your file manager or browser when prompted.

Every push to any branch builds a new APK. You can also start one manually with **Run workflow**.
Workflow artifacts **expire after 30 days**. For an APK that never expires, publish a **GitHub Release**. Either:

- **From the GitHub website or app (no git needed):** Actions → **Build Android APK** → **Run workflow** → type a tag such as `v1.0.0` in **release_tag** → Run. When it finishes, the APK is on the repository's **Releases** page.
- **Or push a tag:** `git tag v1.0.0 && git push origin v1.0.0`.

The release is named after the tag, and the app's version number is set from it. Use a new tag (v1.0.1, v1.1.0…) for each release.
Each build gets a higher Android version code (the workflow run number), so new APKs install over old ones and keep your data.

## Add a stock from a screenshot

Stocks are read with the **same solver as mutual funds** (`src/importer/stockScreenshot.js`): every plausible reading of each number is tried, and the combination that satisfies the page's own arithmetic wins (quantity × price = current, quantity × average = invested, current − invested = returns, each purchase's quantity × price = its amount, purchases add up to the quantity and invested). Purchases are imported only when they reconcile.

On the **Stocks** tab tap **Import from screenshot** and pick one or more screenshots of a stock's
**Holding details** page from your broker app. Scroll first so the **Breakdown** list (each buy with its date,
quantity and price) is visible. The app then:

1. Reads the text **on your phone** (Google ML Kit, offline; the image never leaves the device).
2. Picks out the stock name, market price, average price, quantity, invested and current value, and every purchase with its date.
3. **Cross-checks the numbers against each other** before you save. For example quantity × price must equal the current value, the purchases must add up to the invested amount and the total quantity, and returns must match the percentage shown.
4. Opens a review form with the result. A green panel means every check passed; an amber panel names exactly which figure does not add up, so a misread digit cannot slip in unnoticed.

Details:
- The purchase history is stored with the holding. **Quantity and average price are worked out from it**, the way broker apps do, so invested and current value match your broker to the paisa. XIRR is calculated from the dated purchases.
- Importing a stock that is already in your portfolio **updates it** instead of creating a duplicate.
- You can select several screenshots at once; each opens for review in turn (Cancel skips one).
- If the purchase list does not reconcile with the totals (for example a digit was misread), the headline numbers are imported and the purchase list is left for you to enter by hand.
- Text recognition is never perfect. Always glance at the review screen against your screenshot before saving.

### Purchase history, purchase by purchase

Stocks **and funds** keep a purchase history: one row per purchase with its date, amount, units and price or NAV. A holding's page lists them newest first, each with what it is worth today and its own gain. Importing a fund page fills the history in (when it adds up to the units and invested amount), **New entry** adds a purchase for every buy or SIP and uses the oldest ones first on a sell, and the edit form lets you add or correct purchases by hand. The holding's XIRR is calculated from the dated purchases; for the fund page used while building this, it matches the broker's 9.64% exactly.

### How the import stays accurate

Phone OCR is unreliable about exactly the things that matter: the ₹ sign comes out as `7`, `F`, `T`, `R` or `#`, a decimal point as a comma, and every fund app words and lays out its page a little differently. Instead of guessing one reading per number, the readers (`src/importer/`) list **every plausible reading** of each number and pick the combination that satisfies the page's **own arithmetic**. A fund page, for example, must satisfy all of: units × NAV = current value, current − invested = returns, returns ÷ invested = the shown %, units × average NAV = invested, short-term + long-term = current value, each purchase's amount = units × NAV, and the purchases add up to the invested amount and the units held. A wrong reading cannot satisfy that many independent relations by accident, so a green "all checks passed" means the numbers agree with each other. Anything that does not reconcile is shown in amber with the exact reason, a figure the OCR skipped is worked out but never shown as verified, and a purchase list that does not add up (for example a cut-off screenshot) is not imported.

The guarantee is measured, not assumed. `tests/fund-fuzz.js` generates realistic fund and stock pages with a known truth and corrupts them the way phones do; the build fails if any page is read wrongly *and shown as verified*. For a bigger run: `node scripts/fuzz-fund.js 30000`, `node scripts/fuzz-stock.js 3000`. If a real page ever fails, open **Show text the phone read** on the review panel and share it; it becomes a permanent test.

### Mutual funds too

The same option works for **mutual funds**: **+ → New entry → Mutual fund → Import from a broker screenshot** (or **+ → Import from a broker screenshot**, which detects whether the page is a stock or a fund). It reads the scheme name, current value, invested amount, returns, XIRR, units and NAV, and checks them against each other (units × NAV = current value, current − invested = returns, and so on). A fund that is already in your portfolio is updated instead of duplicated. The fund reader was written from the usual layout of fund apps rather than from a real screenshot, so if a page is not read correctly, open **Show text the phone read** on the review panel and share it so the reader can be tuned.

## What it tracks

| Tab | What goes in it | How it is valued |
| --- | --- | --- |
| **Dashboard** | Net worth, allocation chart, gains, monthly cash flow (SIPs, EPF, EMIs, rent), maturities in the next 6 months, top gainers and losers | Sum of all tabs; property loans subtracted for net worth |
| **Stocks** | Symbol, exchange, purchase history (qty, price, date of each buy) or just quantity and average price, sector, broker. Can be filled from a broker screenshot | Quantity × current price (update the price right on the card) |
| **Mutual Funds** | Scheme, category, SIP / lump sum, units, monthly SIP, folio | Units × current NAV |
| **Gold & Silver** | Jewellery, coins/bars, digital gold, SGBs, ETFs, for gold, silver and platinum | Net weight × today's rate × purity (22K = 91.6%…), or a manual override. Gross weight and purchase cost are optional |
| **Property** | Flats, houses, plots, land, commercial; stamp duty, loan, EMI, rent | Market value; net equity = value − loan |
| **EPFO** | Each EPF account: your share (incl. VPF), employer share, interest, EPS, UAN | Your share + employer share + interest (EPS shown, not counted) |
| **Others** | PPF, NPS, FD, RD, corporate FD, bonds, NSC, KVP, SSY, SCSS, Post Office schemes, REITs/InvITs, crypto, unlisted shares, ULIP/endowment, savings/cash, P2P, chit funds, loans given, gratuity, other | Your current value; FD / NSC / KVP / bonds can be **estimated** from rate and start date |

Also:
- Add, edit, duplicate (long-press) and delete holdings.
- Search, and sort by value, gain, gain %, name or most recent.
- Gain/loss in ₹ and %. **XIRR** for stocks with a purchase history, and CAGR for one-time investments held over a year (hidden for SIP and contribution-based holdings, where it would mislead).
- **Back up / Restore** the whole portfolio as a JSON file through Android's share sheet (Drive, email, WhatsApp…).
- **CSV export** per tab or for everything, for Excel or Google Sheets.
- Light, dark or system theme, and a sample portfolio to explore (⋯ menu).

## Over-the-air updates

Instead of installing a new APK for every change, the app can download updates by itself.
After a one-time setup, every push to the default branch publishes the new app code to
[Expo EAS Update](https://expo.dev/eas-update) (a free Expo account is enough for a personal app). Installed apps check
for an update each time they open, download it in the background, and show a green **"A new version is ready · Restart"**
bar. You can also check by hand from **⋯ → Check for updates**. Your saved data is untouched.

### One-time setup (all on websites, no command line)

1. Create a free account at [expo.dev](https://expo.dev), then **create a project** with the slug `investment-tracker`
   and copy its **Project ID** (a long id like `1b2c3d4e-5f60-…`) from the project page.
2. On expo.dev open **Account settings → Access tokens** and create a token. Copy it.
3. In this GitHub repository open **Settings → Secrets and variables → Actions → Secrets** and add `EXPO_TOKEN` = the token from step 2.
   (The project ID is already built into the app; set an `EAS_PROJECT_ID` variable only to use a different project.)
4. Run **Actions → Build Android APK → Run workflow** once and install that APK. This APK knows where to look for updates.
   (APKs built before this setup cannot receive updates.)

From then on, push your change and the **Publish over-the-air update** workflow sends it to the app. Until the secret exists, that workflow simply says "not set up" and does nothing, and the app is built with updates off.

### What an update can and cannot change

- **Can:** screens, calculations, screenshot-import logic, texts, colours, bug fixes. That is the JavaScript part of the app.
- **Cannot:** anything that needs new native code, such as adding or upgrading a library with Android code, a permission, the
  app icon or a build setting. Those need a new APK.

The app only accepts updates built for the same **runtime version** (`runtimeVersion` in `app.json`). A test
(`scripts/native-snapshot.js`) fails the build whenever native code changes without a bump, so an update can never reach an
app that is missing the native code it needs. When it fails: bump `runtimeVersion` in `app.json`, build and install a new APK,
then run `npm run native:lock`.

### If an update has a bug

Push a fix; it reaches the app the same way. To go back to the version built into the APK, open expo.dev → your project →
**Updates** and roll back, or run `npx eas-cli update:rollback`.

### Privacy

When updates are turned on, the app contacts Expo's update server at launch. It sends only the app's runtime version, platform and
channel name, never your holdings.

Live prices are fetched only when you tap **Refresh all prices** (More) or **Get latest prices / NAV / rates** on a list. No key or
account is used. The app sends only a fund name or scheme code (api.mfapi.in), a stock ticker (Yahoo Finance), or nothing at all for
gold, silver and platinum (gold-api.com, with Yahoo / Frankfurter as fallbacks). Quantities, amounts and dates never leave the phone.
With updates off and no refresh tapped, the app makes no network requests.

## Live prices

Prices refresh by themselves when the app opens or comes back, at most once an hour, without popups. Pull down on a list or Home to refresh by hand. The line under each list says when it last updated. A dot in front of each stock or fund shows where its price came from: green = a live quote from the last few days, grey = a price you typed, amber = old. Home shows today's change for holdings with a live quote and a previous close. If a refresh cannot price a holding, its form shows the *Price symbol* (or *AMFI scheme code*) fields so you can fix it; otherwise they stay hidden.

- **Funds**: the scheme is found once from its name (Direct and Growth preferred; "Mid Cap" is never matched to "Large Cap"), the
  scheme code is remembered, and the NAV is the latest published by AMFI (updated once per working day, evening).
- **Stocks**: NSE ticker + `.NS` (or a six-digit BSE code + `.BO`); names without a ticker are searched once and the symbol remembered.
  Prices are delayed a few minutes. This is an unofficial public feed that can change or rate-limit; the last price is kept on failure.
- **Gold, silver, platinum**: world USD/oz × USD-INR ÷ 31.1035 = ₹ per gram of pure metal, then the India adjustment (+6 % gold and
  silver, 0 % platinum). Edit a rate by hand if your jeweller's differs.

## Your data

Data is stored on the device with AsyncStorage. Uninstalling the app or clearing its storage deletes it,
so **use ⋯ → Back up data regularly**. Prices, NAVs and gold rates can be typed by you or fetched with the refresh buttons; the only other network use is the optional update check described above.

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
src/importer/              screenshot import: ML Kit OCR glue, parser + accuracy checks, form targets
src/screens/               Dashboard, CategoryScreen
src/components/            HoldingForm, shared UI (cards, KPIs, donut chart)
plugins/withReleaseSigning.js   signs release builds when CI provides a keystore
app.json / app.config.js   Expo config (CI sets versionCode, version and the OTA project)
scripts/native-snapshot.js guard: native code changes require a runtimeVersion bump
native-runtime.lock.json   recorded native snapshot for that guard
patches/                   patch-package fixes applied to node_modules on install
.github/workflows/android-apk.yml   APK build
.github/workflows/ota-update.yml    publishes over-the-air updates
```

The `android/` folder is not committed: CI generates it with `expo prebuild` on every build.
Most changes (new fields, new "Others" types) only need `src/categories.js`.

```bash
npm ci
npm test                 # unit tests (node --test)
npm run bundle:android   # checks the JS bundles for Android
npx expo start           # run on a phone with a development build
```
