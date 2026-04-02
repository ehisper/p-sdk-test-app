/** time unit (ms) */
export const SECOND_MS = 1000;
export const MINUTE_MS = 60 * SECOND_MS;
export const HOUR_MS = 60 * MINUTE_MS;
export const DAY_MS = 24 * HOUR_MS;
export const MONTH_MS = 30 * DAY_MS;

export const GITHUB_PROFILE_TEMPLATE_ID =
  (import.meta.env.VITE_GITHUB_PROFILE_TEMPLATE_ID as string) ?? "";
export const VITE_BINANCE_ASSETSHISTORY_TEMPLATE_ID =
  (import.meta.env.VITE_BINANCE_ASSETSHISTORY_TEMPLATE_ID as string) ?? "";
export const VITE_OKX_ORDERHISTORY_TEMPLATE_ID =
  (import.meta.env.VITE_OKX_ORDERHISTORY_TEMPLATE_ID as string) ?? "";
export const VITE_STEAM_ORDERHISTORY_TEMPLATE_ID =
  (import.meta.env.VITE_STEAM_ORDERHISTORY_TEMPLATE_ID as string) ?? "";
export const VITE_AMAZON_PRIMPRIME_TEMPLATE_ID =
  (import.meta.env.VITE_AMAZON_PRIMPRIME_TEMPLATE_ID as string) ?? "";
