import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "so.diyaar.business",
  appName: "Diyaar Business",
  webDir: "dist",
  server: {
    iosScheme: "https",
    androidScheme: "https",
  },
  ios: {
    contentInset: "never",
    // The page scrolls itself; native bounce would show a blank strip.
    scrollEnabled: false,
  },
  android: {
    backgroundColor: "#f9fafb",
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1200,
      launchAutoHide: false,
      backgroundColor: "#00231F",
      showSpinner: false,
      androidScaleType: "CENTER_CROP",
      splashFullScreen: true,
      splashImmersive: true,
    },
    StatusBar: {
      overlaysWebView: true,
      style: "LIGHT",
    },
    Keyboard: {
      resize: "body",
      resizeOnFullScreen: true,
    },
    CapacitorHttp: {
      enabled: true,
    },
    // Updates are driven by src/hooks/useAppUpdater.ts against updates-apps.yool.tech, not Capgo Cloud.
    CapacitorUpdater: {
      autoUpdate: false,
      statsUrl: "",
    },
  },
};

export default config;
