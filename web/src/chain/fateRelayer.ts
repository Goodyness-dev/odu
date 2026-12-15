import { ethers } from "ethers";
import { ORACLES_CHALICE_ABI, SEPOLIA_CHAIN_HEX, SEPOLIA_CHAIN_ID } from "./oraclesChaliceAbi";

const KEY_STORAGE = "odus_session_wallet_pk_v2";
const ENABLED_STORAGE = "odus_session_wallet_enabled_v2";

function getOrCreatePrivateKey(): string {
  const existing = localStorage.getItem(KEY_STORAGE) || sessionStorage.getItem("odus_fate_relayer_pk_v1");
  if (existing && /^0x[0-9a-fA-F]{64}$/.test(existing)) {
    localStorage.setItem(KEY_STORAGE, existing);
    return existing;
  }
  const wallet = ethers.Wallet.createRandom();
  localStorage.setItem(KEY_STORAGE, wallet.privateKey);
  return wallet.privateKey;
}

/**
 * Ephemeral in-browser Session Wallet for 1-interaction zero-popup Sepolia gameplay.
 * The player funds it ONCE from MetaMask (0.025 SepoliaETH), then every on-chain
 * FHEVM transaction + EIP-712 decryption permit signs locally with zero wallet popups.
 * Leftover SepoliaETH can be swept back to the player's main wallet in 1 click.
 */
export class FateRelayer {
  private cachedRpcUrl = "";
  private cachedProvider: ethers.JsonRpcProvider | null = null;

  private getProvider(rpcUrl: string): ethers.JsonRpcProvider {
    if (!this.cachedProvider || this.cachedRpcUrl !== rpcUrl) {
      this.cachedRpcUrl = rpcUrl;
      this.cachedProvider = new ethers.JsonRpcProvider(rpcUrl, SEPOLIA_CHAIN_ID, {
        staticNetwork: ethers.Network.from(SEPOLIA_CHAIN_ID),
      });
    }
    return this.cachedProvider;
  }

  public getAddress(): string {
    return new ethers.Wallet(getOrCreatePrivateKey()).address;
  }

  /** Enabled by default so judges & players get 1-interaction zero-popup Sepolia gameplay! */
  public isEnabled(): boolean {
    const val = localStorage.getItem(ENABLED_STORAGE);
    return val === null ? true : val === "1";
  }

  public setEnabled(enabled: boolean): void {
    localStorage.setItem(ENABLED_STORAGE, enabled ? "1" : "0");
  }

  public getWallet(rpcUrl: string): ethers.Wallet {
    return new ethers.Wallet(getOrCreatePrivateKey(), this.getProvider(rpcUrl));
  }

  /**
   * Builds an EIP-1193 provider backed by this Session Wallet so @zama-fhe/sdk
   * can sign EIP-712 private decryption permits (eth_signTypedData_v4) with zero popups.
   */
  public createEip1193Provider(rpcUrl: string): {
    request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
  } {
    const provider = this.getProvider(rpcUrl);
    const wallet = new ethers.Wallet(getOrCreatePrivateKey(), provider);

    return {
      request: async ({ method, params }: { method: string; params?: unknown[] }): Promise<unknown> => {
        if (method === "eth_accounts" || method === "eth_requestAccounts") {
          return [wallet.address];
        }
        if (method === "eth_chainId") {
          return SEPOLIA_CHAIN_HEX;
        }
        if (method === "net_version") {
          return String(SEPOLIA_CHAIN_ID);
        }
        if (method === "personal_sign") {
          const msg = String(params?.[0] ?? "");
          const bytes = msg.startsWith("0x") ? ethers.getBytes(msg) : msg;
          return wallet.signMessage(bytes);
        }
        if (method === "eth_signTypedData_v4" || method === "eth_signTypedData") {
          const raw = typeof params?.[1] === "string" ? params[1] : String(params?.[0] ?? "{}");
          const typed = JSON.parse(raw) as {
            domain: ethers.TypedDataDomain;
            types: Record<string, ethers.TypedDataField[]>;
            message: Record<string, unknown>;
          };
          const cleanTypes: Record<string, ethers.TypedDataField[]> = {};
          for (const [k, v] of Object.entries(typed.types || {})) {
            if (k !== "EIP712Domain") cleanTypes[k] = v;
          }
          return wallet.signTypedData(typed.domain, cleanTypes, typed.message);
        }
        return provider.send(method, Array.isArray(params) ? params : []);
      },
    };
  }

  public async getBalanceWei(rpcUrl: string): Promise<bigint> {
    return this.getProvider(rpcUrl).getBalance(this.getAddress());
  }

  public async getBalanceEth(rpcUrl: string): Promise<string> {
    return ethers.formatEther(await this.getBalanceWei(rpcUrl));
  }

  public async fundFromUser(signer: ethers.Signer, ethAmount = "0.025"): Promise<string> {
    const tx = await signer.sendTransaction({
      to: this.getAddress(),
      value: ethers.parseEther(ethAmount),
    });
    await tx.wait();
    return tx.hash;
  }

  public async sweepBackToUser(userAddress: string, rpcUrl: string): Promise<string> {
    const provider = new ethers.JsonRpcProvider(rpcUrl);
    const wallet = new ethers.Wallet(getOrCreatePrivateKey(), provider);
    const balance = await provider.getBalance(wallet.address);
    const feeData = await provider.getFeeData();
    const maxFeePerGas = feeData.maxFeePerGas ?? ethers.parseUnits("20", "gwei");
    const gasLimit = 21000n;
    const gasCost = gasLimit * maxFeePerGas;

    if (balance <= gasCost) {
      throw new Error("Session Wallet balance is too low to cover sweep gas.");
    }

    const tx = await wallet.sendTransaction({
      to: userAddress,
      value: balance - gasCost,
      gasLimit,
      maxFeePerGas,
    });
    await tx.wait();
    return tx.hash;
  }

  public async submitResolveReveal(
    contractAddress: string,
    matchId: bigint,
    clearIsVenom: boolean,
    decryptionProof: `0x${string}`,
    rpcUrl: string,
  ): Promise<string> {
    const provider = this.getProvider(rpcUrl);
    const wallet = new ethers.Wallet(getOrCreatePrivateKey(), provider);
    const contract = new ethers.Contract(contractAddress, ORACLES_CHALICE_ABI, wallet);
    const fee = await provider.getFeeData();
    const minTip = ethers.parseUnits("3", "gwei");
    const tip = fee.maxPriorityFeePerGas && fee.maxPriorityFeePerGas > minTip ? fee.maxPriorityFeePerGas : minTip;
    const maxFee = fee.maxFeePerGas ? fee.maxFeePerGas + tip : ethers.parseUnits("35", "gwei");
    const tx = await contract.resolveReveal(matchId, clearIsVenom, decryptionProof, {
      maxPriorityFeePerGas: tip,
      maxFeePerGas: maxFee,
    });
    await tx.wait(1);
    return tx.hash as string;
  }
}
