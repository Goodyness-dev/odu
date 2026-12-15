import { ethers } from "ethers";
import { createConfig, type EIP1193Provider } from "@zama-fhe/sdk/ethers";
import { ZamaSDK } from "@zama-fhe/sdk";
import { web } from "@zama-fhe/sdk/web";
import { sepolia, type FheChain } from "@zama-fhe/sdk/chains";

export interface PublicDecryptBoolResult {
  clearIsVenom: boolean;
  decryptionProof: `0x${string}`;
  abiEncodedClearValues: `0x${string}`;
}

export type RetryNotice = (attempt: number, maxAttempts: number, delayMs: number, err: unknown) => void;

const RETRY_DELAYS_MS = [2000, 4000, 6000];

/** Retries transient Zama relayer / KMS failures with 2s / 4s / 6s backoff. */
async function withRetry<T>(fn: () => Promise<T>, onRetry?: RetryNotice): Promise<T> {
  const maxAttempts = RETRY_DELAYS_MS.length + 1;
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      // Never retry an explicit user rejection (e.g. declined EIP-712 signature)
      const code = (err as { code?: number | string })?.code;
      if (code === 4001 || code === "ACTION_REJECTED") throw err;
      if (attempt === maxAttempts) break;
      const delay = RETRY_DELAYS_MS[attempt - 1];
      onRetry?.(attempt, maxAttempts, delay, err);
      await new Promise((r) => window.setTimeout(r, delay));
    }
  }
  throw lastErr;
}

export class ZamaClient {
  private readonly sdk: ZamaSDK;

  constructor(ethereumProvider: unknown, rpcUrl: string) {
    const customSepolia = {
      ...sepolia,
      network: rpcUrl,
    } as const satisfies FheChain;

    const config = createConfig({
      chains: [customSepolia],
      ethereum: ethereumProvider as EIP1193Provider,
      relayers: {
        [customSepolia.id]: web({ offloadEncrypt: false }),
      },
    });

    this.sdk = new ZamaSDK(config);
  }

  public async publicDecryptBool(
    handle: `0x${string}`,
    onRetry?: RetryNotice,
  ): Promise<PublicDecryptBoolResult> {
    const result = await withRetry(() => this.sdk.decryption.decryptPublicValues([handle]), onRetry);

    let clearIsVenom: boolean;
    if (result.abiEncodedClearValues && result.abiEncodedClearValues !== "0x") {
      const decoded = ethers.AbiCoder.defaultAbiCoder().decode(
        ["bool"],
        result.abiEncodedClearValues,
      );
      clearIsVenom = Boolean(decoded[0]);
    } else {
      clearIsVenom = Boolean(result.clearValues[handle]);
    }

    return {
      clearIsVenom,
      decryptionProof: result.decryptionProof as `0x${string}`,
      abiEncodedClearValues: result.abiEncodedClearValues as `0x${string}`,
    };
  }

  /** Pre-warms the EIP-712 permit in the background (zero popups in Session Wallet mode). */
  public async warmPermit(contractAddress: `0x${string}`): Promise<void> {
    try {
      const hasPermit = await this.sdk.permits.hasPermit([contractAddress]);
      if (!hasPermit) {
        await this.sdk.permits.grantPermit([contractAddress]);
      }
    } catch {
      // Non-fatal: privatePeekBool will retry if needed
    }
  }

  public async privatePeekBool(
    handle: `0x${string}`,
    contractAddress: `0x${string}`,
    onRetry?: RetryNotice,
  ): Promise<boolean> {
    const hasPermit = await this.sdk.permits.hasPermit([contractAddress]);
    if (!hasPermit) {
      await this.sdk.permits.grantPermit([contractAddress]);
    }

    const values = await withRetry(
      () =>
        this.sdk.decryption.decryptValues([
          {
            encryptedValue: handle,
            contractAddress,
          },
        ]),
      onRetry,
    );

    return Boolean(values[handle]);
  }
}
