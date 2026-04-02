import {
  GITHUB_PROFILE_TEMPLATE_ID,
  VITE_AMAZON_PRIMPRIME_TEMPLATE_ID,
  VITE_BINANCE_ASSETSHISTORY_TEMPLATE_ID,
  VITE_OKX_ORDERHISTORY_TEMPLATE_ID,
  VITE_STEAM_ORDERHISTORY_TEMPLATE_ID,
  MONTH_MS,
} from "@/config/constants";

export type ListdaoSoakPreset = {
  presetName: string;
  templateId: string;
};

export const LISTDAO_SOAK_PRESETS: ListdaoSoakPreset[] = [
  { presetName: "listdao_github", templateId: GITHUB_PROFILE_TEMPLATE_ID },
  {
    presetName: "listdao_steam",
    templateId: VITE_STEAM_ORDERHISTORY_TEMPLATE_ID,
  },
 
  {
    presetName: "listdao_binance",
    templateId: VITE_BINANCE_ASSETSHISTORY_TEMPLATE_ID,
  },
  { presetName: "listdao_okx", templateId: VITE_OKX_ORDERHISTORY_TEMPLATE_ID },
  {
    presetName: "listdao_amazon",
    templateId: VITE_AMAZON_PRIMPRIME_TEMPLATE_ID,
  },
];

export function applyListdaoTemplateOptions(
  attRequest: {
    setAttConditions: (v: unknown) => void;
    setAllJsonResponseFlag: (v: string) => void;
    setAdditionParams: (v: string) => void;
  },
  templateId: string
): void {
  if (templateId === GITHUB_PROFILE_TEMPLATE_ID) {
    attRequest.setAttConditions([
      [{ field: "github_id", op: "SHA256_WITH_SALT" }],
      [
        { field: "contribution", op: "SHA256_WITH_SALT" },
        { field: "years", op: "SHA256_WITH_SALT" },
        { field: "github_id_in_html", op: "SHA256_WITH_SALT" },
      ],
    ]);
    attRequest.setAllJsonResponseFlag("true");
  }
  if (templateId === VITE_STEAM_ORDERHISTORY_TEMPLATE_ID) {
    attRequest.setAttConditions([
      [
        { field: "purchase_history", op: "SHA256_WITH_SALT" },
        { field: "profile_info", op: "SHA256_WITH_SALT" },
      ],
    ]);
    attRequest.setAllJsonResponseFlag("true");
  }
  if (templateId === VITE_AMAZON_PRIMPRIME_TEMPLATE_ID) {
    attRequest.setAttConditions([
      [{ field: "email", op: "SHA256_WITH_SALT" }],
      [
        { field: "years", op: "SHA256_WITH_SALT" },
        { field: "prime_plan", op: "SHA256_WITH_SALT" },
        { field: "last_3_months_orders", op: "SHA256_WITH_SALT" },
      ],
      [{ field: "year_2025_orders", op: "SHA256_WITH_SALT" }],
    ]);
    attRequest.setAllJsonResponseFlag("true");
  }
  if (templateId === VITE_BINANCE_ASSETSHISTORY_TEMPLATE_ID) {
    const additionParams = JSON.stringify({
      needUpdateRequests: [
        {
          bodyParams: {
            startTime: +new Date() - MONTH_MS * 6,
            endTime: +new Date(),
            rows: 500,
          },
        },
      ],
    });
    attRequest.setAdditionParams(additionParams);
    attRequest.setAttConditions([
      [{ field: "data", op: "SHA256_WITH_SALT" }],
      [
        { field: "userId", op: "SHA256_WITH_SALT" },
        { field: "passKycLevel", op: "SHA256_WITH_SALT" },
      ],
    ]);
    attRequest.setAllJsonResponseFlag("true");
  }
  if (templateId === VITE_OKX_ORDERHISTORY_TEMPLATE_ID) {
    const additionParams = JSON.stringify({
      needUpdateRequests: [
        {
          queryParams: {
            _start: +new Date() - MONTH_MS * 6,
            _end: +new Date(),
            limit: 500,
            t: +new Date(),
          },
        },
      ],
    });
    attRequest.setAdditionParams(additionParams);
    attRequest.setAttConditions([
      [{ field: "data", op: "SHA256_WITH_SALT" }],
      [
        { field: "uuid", op: "SHA256_WITH_SALT" },
        { field: "kycLevel", op: "SHA256_WITH_SALT" },
      ],
    ]);
    attRequest.setAllJsonResponseFlag("true");
  }
}
