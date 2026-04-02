import { PrimusZKTLS } from "@/lib/zktls-sdk";
import { ethers } from "ethers";
import type { TestResult } from "../App";

const appId = import.meta.env.VITE_APP_ID;
const appSecret = import.meta.env.VITE_APP_SECRET;
const privateKey = import.meta.env.VITE_PRIVATE_KEY;

function getUserAddress(): string {
  if (!privateKey || typeof privateKey !== "string") {
    throw new Error("VITE_PRIVATE_KEY is not set in .env");
  }
  const key = privateKey.startsWith("0x") ? privateKey : `0x${privateKey}`;
  const wallet = new ethers.Wallet(key);
  return wallet.address;
}

export async function runZktlsTest(templateId: string): Promise<TestResult> {
  if (!appId || typeof appId !== "string") {
    throw new Error("VITE_APP_ID is not set in .env");
  }
  if (!appSecret || typeof appSecret !== "string") {
    throw new Error("VITE_APP_SECRET is not set in .env");
  }

  const userAddress = getUserAddress();
  const zktls = new PrimusZKTLS();
  await zktls.init(appId, appSecret);

  const attRequest = zktls.generateRequestParams(templateId, userAddress);
  attRequest.setAttMode({ algorithmType: "proxytls" });

  const signParams = attRequest.toJsonString();
  const signed = await zktls.sign(signParams);

  try {
    const attestation = await zktls.startAttestation(signed);
    return { type: "suc", attestation };
  } catch (error: unknown) {
    let attestation: unknown = {};
    const err = error as { data?: unknown; code?: string; message?: string };
    if (err?.data) {
      try {
        attestation =
          typeof err.data === "string" ? JSON.parse(err.data) : err.data;
      } catch {
        attestation = { raw: err.data };
      }
    }
    return {
      type: "error",
      title: `Error: ${err?.code ?? ""}. ${err?.message ?? String(error)}`,
      attestation,
    };
  }
}
