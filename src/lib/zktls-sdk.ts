/**
 * Central ZKTLS SDK export by mode.
 * - development: @superorange/zka-js-sdk
 * - production: @primuslabs/zktls-js-sdk
 */
import { PrimusZKTLS as ZKASDK } from "@superorange/zka-js-sdk";
import { PrimusZKTLS as PrimusSDK } from "@primuslabs/zktls-js-sdk";

const isDevelopment = import.meta.env.MODE === "development";

export const PrimusZKTLS = isDevelopment ? ZKASDK : PrimusSDK;
