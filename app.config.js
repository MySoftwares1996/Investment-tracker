/**
 * Extends app.json. CI sets ANDROID_VERSION_CODE (the workflow run number) so every
 * APK has a higher versionCode than the last and installs as an update.
 * APP_VERSION (from a v1.2.3 tag) overrides the visible version name.
 */
module.exports = ({ config }) => {
  const versionCode = parseInt(process.env.ANDROID_VERSION_CODE || '', 10);
  return {
    ...config,
    version: process.env.APP_VERSION || config.version,
    android: {
      ...config.android,
      versionCode: Number.isFinite(versionCode) && versionCode > 0 ? versionCode : config.android.versionCode,
    },
  };
};
