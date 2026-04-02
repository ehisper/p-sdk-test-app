import { ethers } from "ethers";

export function getWalletAddressFromEnv(): string {
  const privateKey = import.meta.env.VITE_PRIVATE_KEY;
  if (!privateKey || typeof privateKey !== "string") {
    throw new Error("VITE_PRIVATE_KEY is not set in .env");
  }
  const key = privateKey.startsWith("0x") ? privateKey : `0x${privateKey}`;
  return new ethers.Wallet(key).address;
}
