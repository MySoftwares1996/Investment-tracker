/**
 * Extends app.json with values only known at build time.
 *
 * - ANDROID_VERSION_CODE (CI run number) gives every APK a higher versionCode, so a new
 *   APK installs as an update. APP_VERSION (from a v1.2.3 tag) sets the visible version.
 * - EAS_PROJECT_ID turns on over-the-air (OTA) updates through Expo's EAS Update service.
 *   Without it the app is built with updates switched off, which is fine and fully offline.
 *   UPDATES_CHANNEL (default "production") is the channel the app listens to.
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

module.exports = ({ config }) => {
  const versionCode = parseInt(process.env.ANDROID_VERSION_CODE || '', 10);

  const projectId = (process.env.EAS_PROJECT_ID || '').trim();
  const channel = (process.env.UPDATES_CHANNEL || 'production').trim();
  const otaEnabled = UUID.test(projectId);
  if (projectId && !otaEnabled) {
    // A typo would otherwise silently turn updates off.
    console.warn(`app.config.js: EAS_PROJECT_ID "${projectId}" is not a valid project ID (expected a UUID). OTA updates are disabled.`);
  }

  return {
    ...config,
    version: process.env.APP_VERSION || config.version,
    android: {
      ...config.android,
      versionCode: Number.isFinite(versionCode) && versionCode > 0 ? versionCode : config.android.versionCode,
    },
    updates: otaEnabled
      ? {
        enabled: true,
        url: `https://u.expo.dev/${projectId}`,
        // Look for an update at launch, but never delay the launch waiting for one:
        // a downloaded update is used the next time the app starts.
        checkAutomatically: 'ON_LOAD',
        fallbackToCacheTimeout: 0,
        requestHeaders: { 'expo-channel-name': channel },
      }
      : { enabled: false },
    extra: { ...config.extra, ...(otaEnabled ? { eas: { projectId } } : {}) },
  };
};
