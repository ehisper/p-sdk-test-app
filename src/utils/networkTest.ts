import { PrimusNetwork } from "@/lib/network-sdk";
import { ethers } from "ethers";
import type { TestResult } from "../App";

const privateKey = import.meta.env.VITE_PRIVATE_KEY;
const chainId = parseInt(
  import.meta.env.VITE_CHAIN_ID || "84532",
  10
) as number;

const BASE_SEPOLIA_RPC = "https://sepolia.base.org";

function getWallet(): ethers.Wallet {
  if (!privateKey || typeof privateKey !== "string") {
    throw new Error("VITE_PRIVATE_KEY is not set in .env");
  }
  const key = privateKey.startsWith("0x") ? privateKey : `0x${privateKey}`;
  const provider = new ethers.providers.JsonRpcProvider(BASE_SEPOLIA_RPC);
  return new ethers.Wallet(key, provider);
}

export async function runNetworkTest(templateId: string): Promise<TestResult> {
  const wallet = getWallet();
  const address = await wallet.getAddress();

  const primusNetwork = new PrimusNetwork();
  await primusNetwork.init(wallet, chainId);

  try {
    const submitTaskParams = { templateId, address };
    const submitTaskResult = (await primusNetwork.submitTask(
      submitTaskParams
    )) as { taskId: string; [key: string]: unknown };

    const attestParams = {
      ...submitTaskParams,
      ...submitTaskResult,
    };
    const attestResult = await primusNetwork.attest(attestParams);
    const [attestationItem] = attestResult as { taskId: string; reportTxHash?: string; attestation?: unknown }[];

    const taskResult = await primusNetwork.verifyAndPollTaskResult({
      taskId: attestationItem.taskId,
      reportTxHash: attestationItem.reportTxHash,
    });

    const attestation = {
      ...attestationItem,
      taskResult,
    };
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
