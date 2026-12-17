import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.nowai.trucopaulista',
  appName: 'Truco Paulista',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  android: {
    backgroundColor: '#072b20',
    allowMixedContent: false,
  },
};

export default config;