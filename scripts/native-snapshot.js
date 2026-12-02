'use strict';
/*
 * Guard for over-the-air updates.
 *
 * An OTA update replaces only the JavaScript and assets inside an installed APK. If the
 * JavaScript starts using a native module the installed APK does not contain, the app
 * crashes. Expo prevents that by only delivering an update to apps whose `runtimeVersion`
 * matches, so `runtimeVersion` in app.json must change whenever native code changes.
 *
 * This script snapshots everything that goes into the native side of the APK
 * (native dependencies and their versions, patches, native-affecting app.json settings,
 * config plugins and icons) and stores it in native-runtime.lock.json next to the
 * runtimeVersion it belongs to. The unit tests fail when the two drift apart.
 *
 *   npm run native:lock   re-record the snapshot (after bumping runtimeVersion)
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const root = path.join(__dirname, '..');
const LOCK = path.join(root, 'native-runtime.lock.json');

const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16);

function filesIn(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? filesIn(p) : [p];
  }).sort();
}

function hashFiles(dir) {
  const h = crypto.createHash('sha256');
  filesIn(dir).forEach((f) => { h.update(path.relative(dir, f)); h.update(fs.readFileSync(f)); });
  return h.digest('hex').slice(0, 16);
}

/** Dependencies that ship native code, with their installed versions. null when not installed. */
function nativeDependencies() {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const out = {};
  for (const name of Object.keys(pkg.dependencies || {}).sort()) {
    const dir = path.join(root, 'node_modules', name);
    if (!fs.existsSync(dir)) return null;
    const hasNative = name === 'react-native' // ships its native code outside android/ and ios/
      || fs.existsSync(path.join(dir, 'android')) || fs.existsSync(path.join(dir, 'ios'))
      || fs.existsSync(path.join(dir, 'expo-module.config.json'));
    if (hasNative) out[name] = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).version;
  }
  return out;
}

function compute() {
  const appJson = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8')).expo;
  const { version, runtimeVersion, ...rest } = appJson; // not native-affecting
  if (rest.android) { const { versionCode, ...android } = rest.android; rest.android = android; }
  return {
    runtimeVersion: String(runtimeVersion),
    nativeDependencies: nativeDependencies(),
    patches: hashFiles(path.join(root, 'patches')),
    appConfig: sha(JSON.stringify(rest)),
    configPluginsAndAssets: sha(hashFiles(path.join(root, 'plugins')) + hashFiles(path.join(root, 'assets'))),
  };
}

/** Everything except the runtimeVersion label. */
const nativePart = (s) => JSON.stringify({ ...s, runtimeVersion: undefined });

function readLock() {
  return fs.existsSync(LOCK) ? JSON.parse(fs.readFileSync(LOCK, 'utf8')) : null;
}

/** Compare a fresh snapshot with the recorded one. Returns { ok } or { error }. */
function compare(now, lock) {
  if (!lock) return { error: 'native-runtime.lock.json is missing. Run: npm run native:lock' };
  const nativeChanged = nativePart(now) !== nativePart(lock);
  if (nativeChanged && now.runtimeVersion === lock.runtimeVersion) {
    return { error: `Native code changed but runtimeVersion is still "${lock.runtimeVersion}". Installed apps would receive over-the-air updates they cannot run. Bump "runtimeVersion" in app.json, build and install a new APK, then run: npm run native:lock` };
  }
  if (JSON.stringify(now) !== JSON.stringify(lock)) {
    return { error: 'native-runtime.lock.json is out of date. Run: npm run native:lock' };
  }
  return { ok: true };
}

function check() {
  const now = compute();
  if (now.nativeDependencies === null) return { skip: 'node_modules is not installed' };
  return compare(now, readLock());
}

function write() {
  const now = compute();
  if (now.nativeDependencies === null) throw new Error('Run npm install first.');
  const lock = readLock();
  if (lock && nativePart(now) !== nativePart(lock) && now.runtimeVersion === lock.runtimeVersion) {
    throw new Error(`Native code changed: bump "runtimeVersion" in app.json (currently "${lock.runtimeVersion}") before locking.`);
  }
  fs.writeFileSync(LOCK, JSON.stringify(now, null, 2) + '\n');
  console.log('Wrote native-runtime.lock.json (runtimeVersion ' + now.runtimeVersion + ')');
}

if (require.main === module) {
  try { if (process.argv.includes('--write')) write(); else console.log(JSON.stringify(compute(), null, 2)); }
  catch (e) { console.error(e.message); process.exit(1); }
}

module.exports = { compute, compare, check, write };
