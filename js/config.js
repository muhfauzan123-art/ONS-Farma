/**
 * KONFIGURASI PUBLIK FRONTEND (AMAN UNTUK REPO PUBLIK GITHUB PAGES)
 * Aturan /gas-rahasia-script-properties: DILARANG menaruh API key, PIN, atau secret di file ini.
 */
if (typeof window !== 'undefined' && typeof window.global === 'undefined') {
  window.global = window;
}

window.ONS_CONFIG = {
  GAS_URL: 'https://script.google.com/macros/s/AKfycbyKyuhhsDOzm9MqkL4HRz2O--JqTtTQuZxS50tJ4yCQmoM4pBqc5-PE4RWDBewMpgXWhA/exec',
  APP_NAME: 'Apotek ONS Farma Enterprise',
  APP_VERSION: '18.111.0',
  DEFAULT_BRANCH: 'ONS-01',
  // Sakelar Mode Demo (ubah ke true + naikkan APP_VERSION/CACHE_VER lalu deploy bila ingin mengaktifkan lagi)
  ENABLE_DEMO_MODE: false,
  AUTO_ENABLE_DEMO_IF_UNCONFIGURED: false
};
