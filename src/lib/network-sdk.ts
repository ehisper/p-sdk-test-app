/**
 * Central Network SDK export by mode.
 * - development: @superorange/network-js-sdk
 * - production: @primuslabs/network-js-sdk
 */
import { PrimusNetwork as PrimusNetworkProd } from "@primuslabs/network-js-sdk";
import { PrimusNetwork as PrimusNetworkDev } from "@superorange/network-js-sdk";

const PrimusNetwork =
  import.meta.env.MODE === "development" ? PrimusNetworkDev : PrimusNetworkProd;

export { PrimusNetwork };
