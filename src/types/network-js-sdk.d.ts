declare module "@primuslabs/network-js-sdk" {
  export class PrimusNetwork {
    init(
      provider: unknown,
      chainId: number,
      appName?: string
    ): Promise<unknown>;
    submitTask(params: {
      templateId: string;
      address: string;
    }): Promise<{ taskId: string; [key: string]: unknown }>;
    attest(params: unknown): Promise<unknown[]>;
    verifyAndPollTaskResult(params: {
      taskId: string;
      reportTxHash?: string;
    }): Promise<unknown>;
  }
}

declare module "@superorange/network-js-sdk" {
  export class PrimusNetwork {
    init(
      provider: unknown,
      chainId: number,
      appName?: string
    ): Promise<unknown>;
    submitTask(params: {
      templateId: string;
      address: string;
    }): Promise<{ taskId: string; [key: string]: unknown }>;
    attest(params: unknown): Promise<unknown[]>;
    verifyAndPollTaskResult(params: {
      taskId: string;
      reportTxHash?: string;
    }): Promise<unknown>;
  }
}
