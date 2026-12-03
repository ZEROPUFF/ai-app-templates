import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.apkfactory.finance.standard',
  appName: '记账本',
  webDir: 'dist',
  android: {
    // Android 15 (targetSdk 35) enforces edge-to-edge. 'auto' makes Capacitor
    // inset the WebView by the system bars instead of relying on CSS env().
    adjustMarginsForEdgeToEdge: 'auto',
  },
  plugins: {
    // White status bar with dark icons, matching the white AppHeader.
    StatusBar: {
      overlaysWebView: false,
      style: 'LIGHT',
      backgroundColor: '#ffffff',
    },
    // Keep the WebView resized while the soft keyboard is open.
    Keyboard: {
      resize: 'body',
      resizeOnFullScreen: true,
    },
  },
}

export default config
