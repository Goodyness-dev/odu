import { ethers } from "ethers";
import { ORACLES_CHALICE_ABI } from "./oraclesChaliceAbi";

const KEY_STORAGE = "odus_fate_relayer_pk_v1";
const ENABLED_STORAGE = "odus_fate_relayer_enabled_v1";

function getOrCreatePrivateKey(): string {
  const existing = sessionStorage.getItem(KEY_STORAGE);
  if (existing && /^0x[0-9a-fA-F]{64}$/.test(existing)) {
    return existing;
  }
  const wallet = ethers.Wallet.createRandom();
  sessionStorage.setItem(KEY_STORAGE, wallet.privateKey);
  return wallet.privateKey;
}

export class FateRelayer {
  public getAddress(): string {
    return new ethers.Wallet(getOrCreatePrivateKey()).address;
  }

  public isEnabled(): boolean {
    return sessionStorage.getItem(ENABLED_STORAGE) === "1";
  }

  public setEnabled(enabled: boolean): void {
    sessionStorage.setItem(ENABLED_STORAGE, enabled ? "1" : "0");
  }

  public async getBalanceEth(rpcUrl: string): Promise<string> {
    const provider = new ethers.JsonRpcProvider(rpcUrl);
    const bal = await provider.getBalance(this.getAddress());
    return ethers.formatEther(bal);
  }

  public async fundFromUser(signer: ethers.Signer, ethAmount = "0.005"): Promise<string> {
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
      throw new Error("Session Fate Relayer balance is too low to cover sweep gas.");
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
    const provider = new ethers.JsonRpcProvider(rpcUrl);
    const wallet = new ethers.Wallet(getOrCreatePrivateKey(), provider);
    const contract = new ethers.Contract(contractAddress, ORACLES_CHALICE_ABI, wallet);
    const tx = await contract.resolveReveal(matchId, clearIsVenom, decryptionProof);
    await tx.wait();
    return tx.hash as string;
  }
}
