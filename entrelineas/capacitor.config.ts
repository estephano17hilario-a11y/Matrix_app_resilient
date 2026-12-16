import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.entrelineas.app',
  appName: 'Entrelíneas',
  webDir: 'dist',
  backgroundColor: '#F3F1FF',
  android: { allowMixedContent: false },
  server: { androidScheme: 'https' },
  plugins: {
    SplashScreen: { launchShowDuration: 900, launchAutoHide: true, backgroundColor: '#F3F1FF', showSpinner: false },
    StatusBar: { style: 'LIGHT', backgroundColor: '#F3F1FF', overlaysWebView: false },
  },
};
export default config;
