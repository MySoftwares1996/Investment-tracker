/**
 * Config plugin: sign release builds with a real keystore when the CI provides one.
 *
 * If the environment variable ANDROID_KEYSTORE_PATH is set at Gradle build time
 * (GitHub Actions does this when the keystore secrets exist), `assembleRelease`
 * is signed with that keystore. Otherwise it falls back to the debug keystore so
 * the APK is still installable.
 */
const { withAppBuildGradle } = require('expo/config-plugins');

const RELEASE_SIGNING = `
        release {
            if (System.getenv("ANDROID_KEYSTORE_PATH")) {
                storeFile file(System.getenv("ANDROID_KEYSTORE_PATH"))
                storePassword System.getenv("ANDROID_KEYSTORE_PASSWORD")
                keyAlias System.getenv("ANDROID_KEY_ALIAS")
                keyPassword System.getenv("ANDROID_KEY_PASSWORD")
            }
        }`;

const MARKER = '// withReleaseSigning';

function apply(gradle) {
  if (gradle.includes(MARKER)) return gradle;

  const sc = gradle.indexOf('signingConfigs {');
  if (sc < 0) throw new Error('withReleaseSigning: signingConfigs block not found in app/build.gradle');
  const insertAt = sc + 'signingConfigs {'.length;
  gradle = gradle.slice(0, insertAt) + ' ' + MARKER + RELEASE_SIGNING + gradle.slice(insertAt);

  const bt = gradle.indexOf('buildTypes {');
  const rel = gradle.indexOf('release {', bt);
  if (bt < 0 || rel < 0) throw new Error('withReleaseSigning: buildTypes.release not found in app/build.gradle');
  const target = 'signingConfig signingConfigs.debug';
  const at = gradle.indexOf(target, rel);
  if (at < 0) throw new Error('withReleaseSigning: release signingConfig line not found');
  gradle = gradle.slice(0, at)
    + 'signingConfig System.getenv("ANDROID_KEYSTORE_PATH") ? signingConfigs.release : signingConfigs.debug'
    + gradle.slice(at + target.length);
  return gradle;
}

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    if (cfg.modResults.language !== 'groovy') throw new Error('withReleaseSigning: expected a Groovy build.gradle');
    cfg.modResults.contents = apply(cfg.modResults.contents);
    return cfg;
  });
};
module.exports.apply = apply;
