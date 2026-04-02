/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_APP_ID: string;
  readonly VITE_APP_SECRET: string;
  readonly VITE_DEFAULT_TEMPLATE_ID: string;
  readonly VITE_PRIVATE_KEY: string;
  readonly VITE_CHAIN_ID: string;
  readonly VITE_GITHUB_PROFILE_TEMPLATE_ID?: string;
  readonly VITE_STEAM_ORDERHISTORY_TEMPLATE_ID?: string;
  readonly VITE_AMAZON_PRIMPRIME_TEMPLATE_ID?: string;
  readonly VITE_BINANCE_ASSETSHISTORY_TEMPLATE_ID?: string;
  readonly VITE_OKX_ORDERHISTORY_TEMPLATE_ID?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare global {
  interface Window {
    primus?: { version?: string };
  }
}

export {};
