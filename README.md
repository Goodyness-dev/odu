# ODÙ: The Oracle's Chalice

> **Zama Developer Program Season 5 — Confidential Gaming Special Bounty**  
> A 3D West African–inspired psychological survival game powered by **Three.js**, **Zama FHEVM (`@fhevm/solidity`)**, and **`@zama-fhe/sdk`** on Ethereum Sepolia.

![ODÙ: The Oracle's Chalice Sanctum](docs/concept_art.jpg)

---

## Live Deployment (Sepolia)
* **Sepolia Contract (`OraclesChalice.sol`):** [`0x8c46e29D3bFbb876878D3CD9605E3D68be81c7c3`](https://sepolia.etherscan.io/address/0x8c46e29D3bFbb876878D3CD9605E3D68be81c7c3)
* **Live Hosted Frontend:** [https://web-phi-wine-29.vercel.app](https://web-phi-wine-29.vercel.app)

---

## Disclaimer
> This project is not audited, endorsed or operated by Zama. Use at your own risk.

---

## Why This Game Is Impossible Without FHE

Public blockchains expose all contract storage and mempool activity. Traditional `keccak256` commit-reveal fails here for two fundamental reasons:
1. **Trustless Solo Mode (`FHE.randEuint8`):** In Solo mode against The Oracle, the smart contract performs a **branchless 5-step Fisher-Yates shuffle** over `ebool[6]` directly in encrypted memory. Everyone knows the round's ratio (e.g., *2 Venom, 4 Nectar*), but **nobody—not the player, not the deployer, and not an RPC/MEV observer—knows which chalice holds Venom.**
2. **Asymmetric Private Peeking (`FHE.allow`):** Invoking the **Oracle's Eye** artifact calls `FHE.allow(chalices[cursor], msg.sender)` without calling `makePubliclyDecryptable`. Only the acting player can decrypt that `ebool` handle via an EIP-712 permit—leaving the rival completely blind so true bluffing remains intact.
3. **Verifiable Public Unsealing (`FHE.makePubliclyDecryptable` + `FHE.checkSignatures`):** When a chalice is drunk or shattered, only that single `ebool` handle is decrypted off-chain via Zama's Threshold KMS and verified on-chain with `FHE.checkSignatures`.

---

## How to Play (Player Guide)

### Game Modes
* **Solo vs. Masked Oracle (1 Wallet):** Immediately playable solo. The on-chain Oracle Bot makes decisions strictly from public remaining odds (`remainingVenom / chalicesLeft`)—never reading encrypted state.
* **1v1 PvP:** Create a match, share the numeric Match ID with a second wallet, and duel turn-by-turn (includes a 5-minute inactivity timeout claim).

### Core Loop & Escalation
* Both sides start with **3 Life Candles (Clay *Fitila* Lamps)**.
* Each reload seals **6 Benin-bronze chalices**:
  * **Reload 1:** 2 Venom / 4 Sacred Nectar
  * **Reload 2:** 3 Venom / 3 Sacred Nectar
  * **Reload 3+:** 4 Venom / 2 Sacred Nectar
* **Drink Chalice:** If **Sacred Nectar**, you stay safe and **keep your turn**. If **Venom**, you lose 1 Life Candle (or 2 under Blood Oath).
* **Offer to Rival:** Forces the Oracle (or PvP rival) to drink; turn passes afterward.

### Table Artifacts (Click directly in 3D or via the HUD strip)
| Artifact | On-Chain FHEVM Mechanic | Effect |
| :--- | :--- | :--- |
| **Oracle's Eye** | `FHE.allow(chalice, msg.sender)` + EIP-712 user decrypt | Privately X-rays the active chalice for your eyes only |
| **Obsidian Dagger** | `FHE.makePubliclyDecryptable` (`PendingAction.SHATTER`) | Publicly shatters & skips the active chalice without damage |
| **Blood Oath Seal** | Public round modifier | Doubles the next Venom reveal damage to **2 Life Candles** |
| **Golden Antidote** | Public HP heal (`MAX_HP = 3`) | Relights **+1 extinguished *Fitila* lamp** |

---

## Architecture & Repository Layout

```text
oracles-chalice/
├── contracts/                  # Hardhat + @fhevm/solidity@^0.11.1
│   ├── contracts/OraclesChalice.sol
│   ├── deploy/01_deploy_oracles_chalice.ts
│   └── test/OraclesChalice.test.ts
├── web/                        # Vite + TypeScript + Three.js + @zama-fhe/sdk@^3.9.2
│   ├── public/textures/        # Carved Opon Ifa wood, Aso-Oke cloth, Benin mask, terracotta
│   ├── src/fhe/zamaClient.ts   # @zama-fhe/sdk publicDecryptValues & private decryptValues
│   ├── src/chain/              # ethers v6 ContractClient, SepoliaGameEngine, FateRelayer
│   ├── src/scene/              # Three.js sanctum, GLSL shaders, camera rig, particle system
│   ├── src/audio/              # 100% procedural Web Audio API soundscape
│   └── src/ui/                 # Editorial HUD + live FHE Telemetry Drawer
└── docs/
    ├── VISUAL_DIRECTION.md
    ├── TECHNICAL_ARCHITECTURE.md
    └── SUBMISSION_GUIDE.md
```

---

## Developer Quick Start

### Prerequisites
* Node.js `>=20` (even-numbered LTS recommended)
* npm

### 1. Run Smart Contract Tests (Local FHEVM Mock)
```powershell
cd contracts
npm install
npx hardhat compile
npm run typecheck
npx hardhat test
```

### 2. Deploy to Ethereum Sepolia
Copy `contracts/.env.example` to `contracts/.env` and set `PRIVATE_KEY` (or `MNEMONIC`), `SEPOLIA_RPC_URL`, and `ETHERSCAN_API_KEY`:
```powershell
cd contracts
npx hardhat clean
npx hardhat compile --network sepolia
npx hardhat deploy --network sepolia
npx hardhat fhevm check-fhevm-compatibility --network sepolia --address <DEPLOYED_ADDRESS>
npx hardhat verify --network sepolia <DEPLOYED_ADDRESS>
```

### 3. Run Frontend Locally
Copy `web/.env.example` to `web/.env` and set `VITE_CONTRACT_ADDRESS` + `VITE_SEPOLIA_RPC_URL`:
```powershell
cd web
npm install
npm run dev
```
Open `http://127.0.0.1:5173/`. You can play live on **Sepolia** or launch **Offline 3D Preview** immediately without a wallet.

---

## Security & Cryptography Notes
* Uses `@fhevm/solidity` (`ZamaEthereumConfig`) and **`@zama-fhe/sdk`** (replacing deprecated `@zama-fhe/relayer-sdk`).
* `resolveReveal` enforces strict `AWAITING_REVEAL` phase checks to prevent KMS proof replay.
* On-chain shuffle uses `FHE.randEuint8` with branchless `FHE.select` swaps, keeping HCU usage well below 1% of Sepolia's `20,000,000` global / `5,000,000` sequential limits.
