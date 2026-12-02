const test = require('node:test');
const assert = require('node:assert/strict');
const buildConfig = require('../app.config.js');
const base = require('../app.json').expo;
const { compare, check } = require('../scripts/native-snapshot.js');

const ID = '1b2c3d4e-5f60-4789-8abc-0123456789ab';

/** Run the config function with temporary environment variables. */
function configWith(env) {
  const keys = ['EAS_PROJECT_ID', 'UPDATES_CHANNEL', 'ANDROID_VERSION_CODE', 'APP_VERSION'];
  const saved = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
  keys.forEach((k) => delete process.env[k]);
  Object.assign(process.env, env);
  try { return buildConfig({ config: base }); } finally {
    keys.forEach((k) => { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; });
  }
}

test('OTA updates are off without a project ID (the app still builds and runs offline)', () => {
  const c = configWith({});
  assert.deepEqual(c.updates, { enabled: false });
  assert.equal(c.extra && c.extra.eas, undefined);
});

test('a project ID turns on OTA, pointed at the production channel', () => {
  const c = configWith({ EAS_PROJECT_ID: ID });
  assert.equal(c.updates.enabled, true);
  assert.equal(c.updates.url, `https://u.expo.dev/${ID}`);
  assert.deepEqual(c.updates.requestHeaders, { 'expo-channel-name': 'production' });
  assert.equal(c.updates.fallbackToCacheTimeout, 0); // never delay launch waiting for an update
  assert.equal(c.updates.checkAutomatically, 'ON_LOAD');
  assert.equal(c.extra.eas.projectId, ID);
});

test('the channel can be overridden', () => {
  assert.equal(configWith({ EAS_PROJECT_ID: ID, UPDATES_CHANNEL: 'preview' }).updates.requestHeaders['expo-channel-name'], 'preview');
});

test('a mistyped project ID disables OTA instead of shipping a broken URL', () => {
  const warn = console.warn;
  let warned = '';
  console.warn = (m) => { warned += m; };
  try {
    const c = configWith({ EAS_PROJECT_ID: 'not-a-uuid' });
    assert.equal(c.updates.enabled, false);
    assert.match(warned, /not a valid project ID/);
  } finally { console.warn = warn; }
});

test('runtimeVersion is an explicit string, shared by the APK build and OTA publishing', () => {
  assert.equal(typeof base.runtimeVersion, 'string');
  assert.equal(configWith({ EAS_PROJECT_ID: ID }).runtimeVersion, base.runtimeVersion);
});

test('version code and version name still come from CI', () => {
  const c = configWith({ ANDROID_VERSION_CODE: '42', APP_VERSION: '1.2.3' });
  assert.equal(c.android.versionCode, 42);
  assert.equal(c.version, '1.2.3');
});

// ---- the guard that stops an OTA update from reaching apps that cannot run it

const lock = { runtimeVersion: '1', nativeDependencies: { 'expo-updates': '58.0.23' }, patches: 'a', appConfig: 'b', configPluginsAndAssets: 'c' };

test('guard: unchanged native code passes', () => {
  assert.deepEqual(compare({ ...lock }, lock), { ok: true });
});

test('guard: a new native module without a runtimeVersion bump is rejected', () => {
  const now = { ...lock, nativeDependencies: { ...lock.nativeDependencies, 'react-native-camera': '1.0.0' } };
  assert.match(compare(now, lock).error, /Bump "runtimeVersion"/);
});

test('guard: upgrading a native module, a patch or a config plugin is also caught', () => {
  assert.match(compare({ ...lock, nativeDependencies: { 'expo-updates': '59.0.0' } }, lock).error, /Native code changed/);
  assert.match(compare({ ...lock, patches: 'x' }, lock).error, /Native code changed/);
  assert.match(compare({ ...lock, appConfig: 'x' }, lock).error, /Native code changed/);
  assert.match(compare({ ...lock, configPluginsAndAssets: 'x' }, lock).error, /Native code changed/);
});

test('guard: after bumping runtimeVersion the lock just needs re-recording', () => {
  const now = { ...lock, runtimeVersion: '2', patches: 'x' };
  assert.match(compare(now, lock).error, /out of date/);
});

test('guard: the recorded lock matches this checkout', (t) => {
  const r = check();
  if (r.skip) return t.skip(r.skip);
  assert.equal(r.error, undefined, r.error);
});
