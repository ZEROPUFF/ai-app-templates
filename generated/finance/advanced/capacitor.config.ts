import type { CapacitorConfig } from '@capacitor/cli'

/**
 * Placeholder identity (spec 11.1). The orchestrator rewrites `appId` /
 * `appName` per build from product.json (package_name / display_name)
 * before `cap sync`; agents must not change `webDir` or the toolchain.
 */
const config: CapacitorConfig = {
  appId: 'com.apkfactory.finance.advanced',
  appName: '财务管家',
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
