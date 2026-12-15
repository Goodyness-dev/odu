import { ethers } from "ethers";
import {
  ORACLES_CHALICE_ABI,
  SEPOLIA_CHAIN_HEX,
  SEPOLIA_CHAIN_ID,
} from "./oraclesChaliceAbi";

export interface OnChainMatchView {
  mode: number;
  phase: number;
  player1: string;
  player2: string;
  activeActor: string;
  winner: string;
  hp1: number;
  hp2: number;
  reloadCount: number;
  cursor: number;
  initialVenom: number;
  remainingVenom: number;
  doubleDamageActive: boolean;
  pendingAction: number;
  pendingActor: string;
  pendingTargetSelf: boolean;
  lastActionAt: bigint;
}

export interface OnChainInventory {
  oraclesEye: number;
  shatter: number;
  bloodOath: number;
  antidote: number;
}

export interface ConnectedWallet {
  address: string;
  provider: ethers.BrowserProvider;
  signer: ethers.Signer;
}

declare global {
  interface Window {
    ethereum?: ethers.Eip1193Provider & {
      request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
    };
  }
}

export async function connectSepoliaWallet(rpcUrl: string): Promise<ConnectedWallet> {
  if (!window.ethereum) {
    throw new Error("No EVM wallet detected. Please install MetaMask or Rabby.");
  }

  await window.ethereum.request({ method: "eth_requestAccounts" });
  const currentChainHex = (await window.ethereum.request({ method: "eth_chainId" })) as string;

  if (parseInt(currentChainHex, 16) !== SEPOLIA_CHAIN_ID) {
    try {
      await window.ethereum.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: SEPOLIA_CHAIN_HEX }],
      });
    } catch (err: unknown) {
      const code = (err as { code?: number })?.code;
      if (code === 4902) {
        await window.ethereum.request({
          method: "wallet_addEthereumChain",
          params: [
            {
              chainId: SEPOLIA_CHAIN_HEX,
              chainName: "Sepolia Testnet",
              nativeCurrency: { name: "Sepolia ETH", symbol: "ETH", decimals: 18 },
              rpcUrls: [rpcUrl],
              blockExplorerUrls: ["https://sepolia.etherscan.io"],
            },
          ],
        });
      } else {
        throw err;
      }
    }
  }

  const provider = new ethers.BrowserProvider(window.ethereum);
  const signer = await provider.getSigner();
  const address = await signer.getAddress();
  return { address, provider, signer };
}

export class ContractClient {
  public readonly address: string;
  private readonly writeContract: ethers.Contract;
  private readonly readContract: ethers.Contract;

  constructor(contractAddress: string, signer: ethers.Signer, rpcUrl: string) {
    this.address = ethers.getAddress(contractAddress);
    this.writeContract = new ethers.Contract(this.address, ORACLES_CHALICE_ABI, signer);
    const readProvider = new ethers.JsonRpcProvider(rpcUrl, SEPOLIA_CHAIN_ID, {
      staticNetwork: ethers.Network.from(SEPOLIA_CHAIN_ID),
    });
    this.readContract = new ethers.Contract(this.address, ORACLES_CHALICE_ABI, readProvider);
  }

  public async createSoloMatch(): Promise<{ matchId: bigint; txHash: string }> {
    const tx = await this.writeContract.createSoloMatch();
    const receipt = (await tx.wait()) as ethers.TransactionReceipt;
    const matchId = this.extractMatchId(receipt);
    return { matchId, txHash: receipt.hash };
  }

  public async createPvpMatch(): Promise<{ matchId: bigint; txHash: string }> {
    const tx = await this.writeContract.createPvpMatch();
    const receipt = (await tx.wait()) as ethers.TransactionReceipt;
    const matchId = this.extractMatchId(receipt);
    return { matchId, txHash: receipt.hash };
  }

  public async joinPvpMatch(matchId: bigint): Promise<string> {
    const tx = await this.writeContract.joinPvpMatch(matchId);
    const receipt = (await tx.wait()) as ethers.TransactionReceipt;
    return receipt.hash;
  }

  public async useOraclesEye(matchId: bigint): Promise<string> {
    const tx = await this.writeContract.useOraclesEye(matchId);
    const receipt = (await tx.wait()) as ethers.TransactionReceipt;
    return receipt.hash;
  }

  public async useShatter(matchId: bigint): Promise<string> {
    const tx = await this.writeContract.useShatter(matchId);
    const receipt = (await tx.wait()) as ethers.TransactionReceipt;
    return receipt.hash;
  }

  public async useBloodOath(matchId: bigint): Promise<string> {
    const tx = await this.writeContract.useBloodOath(matchId);
    const receipt = (await tx.wait()) as ethers.TransactionReceipt;
    return receipt.hash;
  }

  public async useAntidote(matchId: bigint): Promise<string> {
    const tx = await this.writeContract.useAntidote(matchId);
    const receipt = (await tx.wait()) as ethers.TransactionReceipt;
    return receipt.hash;
  }

  public async drink(matchId: bigint, targetSelf: boolean): Promise<string> {
    const tx = await this.writeContract.drink(matchId, targetSelf);
    const receipt = (await tx.wait()) as ethers.TransactionReceipt;
    return receipt.hash;
  }

  public async resolveReveal(
    matchId: bigint,
    clearIsVenom: boolean,
    decryptionProof: `0x${string}`,
  ): Promise<string> {
    const tx = await this.writeContract.resolveReveal(matchId, clearIsVenom, decryptionProof);
    const receipt = (await tx.wait()) as ethers.TransactionReceipt;
    return receipt.hash;
  }

  public async claimTimeoutWin(matchId: bigint): Promise<string> {
    const tx = await this.writeContract.claimTimeoutWin(matchId);
    const receipt = (await tx.wait()) as ethers.TransactionReceipt;
    return receipt.hash;
  }

  public async getMatchPublicState(matchId: bigint): Promise<OnChainMatchView> {
    const r = await this.readContract.getMatchPublicState(matchId);
    return {
      mode: Number(r.mode),
      phase: Number(r.phase),
      player1: String(r.player1),
      player2: String(r.player2),
      activeActor: String(r.activeActor),
      winner: String(r.winner),
      hp1: Number(r.hp1),
      hp2: Number(r.hp2),
      reloadCount: Number(r.reloadCount),
      cursor: Number(r.cursor),
      initialVenom: Number(r.initialVenom),
      remainingVenom: Number(r.remainingVenom),
      doubleDamageActive: Boolean(r.doubleDamageActive),
      pendingAction: Number(r.pendingAction),
      pendingActor: String(r.pendingActor),
      pendingTargetSelf: Boolean(r.pendingTargetSelf),
      lastActionAt: BigInt(r.lastActionAt),
    };
  }

  public async getInventories(matchId: bigint): Promise<[OnChainInventory, OnChainInventory]> {
    const [i1, i2] = await this.readContract.getInventories(matchId);
    const toInv = (x: Record<string, bigint>): OnChainInventory => ({
      oraclesEye: Number(x.oraclesEye),
      shatter: Number(x.shatter),
      bloodOath: Number(x.bloodOath),
      antidote: Number(x.antidote),
    });
    return [toInv(i1), toInv(i2)];
  }

  public async getChaliceHandles(matchId: bigint): Promise<`0x${string}`[]> {
    const handles = (await this.readContract.getChaliceHandles(matchId)) as string[];
    return handles.map((h) => h as `0x${string}`);
  }

  public async getActiveChaliceHandle(matchId: bigint): Promise<`0x${string}`> {
    return (await this.readContract.getActiveChaliceHandle(matchId)) as `0x${string}`;
  }

  public async getSlotStates(matchId: bigint): Promise<number[]> {
    const states = (await this.readContract.getSlotStates(matchId)) as bigint[];
    return states.map((s) => Number(s));
  }

  public async hasPeekedActive(matchId: bigint, account: string): Promise<boolean> {
    return Boolean(await this.readContract.hasPeekedActive(matchId, account));
  }

  private extractMatchId(receipt: ethers.TransactionReceipt): bigint {
    for (const log of receipt.logs) {
      if (log.address.toLowerCase() !== this.address.toLowerCase()) continue;
      try {
        const parsed = this.writeContract.interface.parseLog(log);
        if (parsed && parsed.name === "MatchCreated") {
          return BigInt(parsed.args.matchId);
        }
      } catch {
        // Ignore unrelated logs
      }
    }
    throw new Error("MatchCreated event not found in transaction receipt.");
  }
}
