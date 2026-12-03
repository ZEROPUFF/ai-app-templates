import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.apkfactory.finance.lite',
  appName: '简记账',
  webDir: 'dist',
  android: {
    // Android 15 (targetSdk 35) enforces edge-to-edge. 'auto' makes Capacitor
    // inset the WebView by the system bars instead of relying on CSS env().
    adjustMarginsForEdgeToEdge: 'auto',
  },
  plugins: {
    StatusBar: {
      overlaysWebView: false,
      style: 'LIGHT',
      backgroundColor: '#ffffff',
    },
    Keyboard: {
      resize: 'body',
      resizeOnFullScreen: true,
    },
  },
}

export default config
