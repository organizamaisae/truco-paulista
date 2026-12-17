import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.nowai.trucopaulista',
  appName: 'Truco BR',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  android: {
    backgroundColor: '#241006',
    allowMixedContent: false,
  },
};

export default config;