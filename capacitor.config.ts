import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Development builds talk to the API over plain http (emulator: http://10.0.2.2:3000/api), which
 * the https://localhost WebView treats as mixed content. For a store release run
 * `CAP_RELEASE=1 npx cap sync` with an https API so cleartext and mixed content stay off.
 */
const isRelease = process.env['CAP_RELEASE'] === '1';

const config: CapacitorConfig = {
  appId: 'com.activebreak.app',
  appName: 'ActiveBreak',
  webDir: 'dist/activebreak-web/browser',
  // Color of the WebView before the first paint (`$body-tertiary-bg`): no white flash.
  backgroundColor: '#f4f7f6',
  server: {
    androidScheme: 'https',
    // Not `cleartext: true`: it would allow plain http to every host. The development hosts are
    // whitelisted in android/app/src/main/res/xml/network_security_config.xml instead.
    cleartext: false,
  },
  android: {
    allowMixedContent: !isRelease,
  },
  plugins: {
    // The splash stays until the app hides it (NativeChrome, once the session is resolved).
    SplashScreen: {
      launchAutoHide: false,
      backgroundColor: '#f4f7f6',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false,
    },
  },
};

export default config;
