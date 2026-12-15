# ODÙ: The Oracle's Chalice

> **Zama Developer Program Season 5 — Confidential Gaming Special Bounty**  
> A 3D West African–inspired psychological survival game powered by **Three.js**, **Zama FHEVM (`@fhevm/solidity`)**, and **`@zama-fhe/sdk`** on Ethereum Sepolia.

![ODÙ: The Oracle's Chalice Sanctum](docs/concept_art.jpg)

---

## Live Deployment (Sepolia)
| Deliverable | Live Link / On-Chain Identifier |
| :--- | :--- |
| **Live Playable App** | [https://web-phi-wine-29.vercel.app](https://web-phi-wine-29.vercel.app) |
| **Verified Sepolia Contract (v2)** | [`0x37925EEf8f81cd8D1DD2FBd4Bf00947b72e2B9A5`](https://sepolia.etherscan.io/address/0x37925EEf8f81cd8D1DD2FBd4Bf00947b72e2B9A5#code) |
| **Sepolia v2 Deployment Tx** | [`0x9fc67a7cd792d5fec3d210cd008c5fed02c1189f2663cb3581dab8fdf2108d73`](https://sepolia.etherscan.io/tx/0x9fc67a7cd792d5fec3d210cd008c5fed02c1189f2663cb3581dab8fdf2108d73) (`21,806,638` gas) |
| **Read Live `ebool` Handles on Etherscan** | [`getChaliceHandles(matchId)` on Sepolia Etherscan ↗](https://sepolia.etherscan.io/address/0x37925EEf8f81cd8D1DD2FBd4Bf00947b72e2B9A5#readContract) |
| **Previous Verified Deployment (v1)** | [`0x8c46e29D3bFbb876878D3CD9605E3D68be81c7c3`](https://sepolia.etherscan.io/address/0x8c46e29D3bFbb876878D3CD9605E3D68be81c7c3#code) (tx [`0x6b7b8ba4...35db3142`](https://sepolia.etherscan.io/tx/0x6b7b8ba47a1313a16f31be9c17dc53a55c588db94fd0443d9674aadb35db3142)) |

---

## Verifiable On-Chain & Cryptographic Proof (Judge Verification Guide)

### 1. Verified Zama Sepolia FHEVM Coprocessor Configuration
Verified directly via `npx hardhat fhevm check-fhevm-compatibility --network sepolia --address 0x37925EEf8f81cd8D1DD2FBd4Bf00947b72e2B9A5`:
```json
{
  "Contract": "0x37925EEf8f81cd8D1DD2FBd4Bf00947b72e2B9A5",
  "ACLAddress": "0xf0Ffdc93b7E186bC2f8CB3dAA75D86d1930A433D",
  "CoprocessorAddress": "0x92C920834Ec8941d2C77D188936E1f7A6f49c127",
  "KMSVerifierAddress": "0xbE0E383937d564D7FF0BC3b46c51f0bF8d5C311A"
}
```

### 2. Verify Live Ciphertexts Yourself in 30 Seconds
1. Play a round on [https://web-phi-wine-29.vercel.app](https://web-phi-wine-29.vercel.app) — the **bottom-left Live FHEVM Proof Ribbon** and top-right **FHE Proof** drawer stream your match ID, live `bytes32` `ebool` handles, ACL transitions (`LOCKED` → `PRIVATE PEEK (FHE.allow)` → `KMS PROOF VERIFIED`), and clickable Sepolia transaction hashes in real time.
2. Open [`OraclesChalice` Read Contract on Sepolia Etherscan](https://sepolia.etherscan.io/address/0x37925EEf8f81cd8D1DD2FBd4Bf00947b72e2B9A5#readContract) and query `getChaliceHandles(matchId)` to inspect the 6 live encrypted `ebool` handles stored on-chain while `getSlotStates(matchId)` shows unplayed cups remain `0` (`SEALED`).

### 3. Hardhat FHEVM Cryptographic Test Suite Receipt (`8/8 Passing`)
```text
  OraclesChalice (Zama FHEVM)
    ✔ creates a Solo match with 3 HP, 2V/4N chamber, and guaranteed Oracle's Eye (118ms)
    ✔ enforces ACL isolation on Oracle's Eye private FHE.allow peek (562ms)
    ✔ rejects tampered cleartexts in FHE.checkSignatures and blocks proof replay (257ms)
    ✔ preserves exact 2V/4N distribution across Reload 1 and escalates to 3V/3N on Reload 2 (519ms)
    ✔ handles Nectar extra turn, Blood Oath 2x damage, Antidote heal, and Shatter (896ms)
    ✔ enforces PvP turn rules, rejects self-join, and supports 5-minute timeout win (80ms)
    ✔ only grants the Solo Oracle Bot items it can spend (Blood Oath / Antidote) (1153ms)
    ✔ plays a complete Solo match vs. Oracle Bot all the way to FINISHED (1083ms)

  8 passing (5s)
```

---

## Disclaimer
> This project is not audited, endorsed or operated by Zama. Use at your own risk.

---

## Why Ethereum Alone Cannot Host This Game

On a transparent chain, hidden-cup games break in two fatal ways:
1. **Pre-signing simulation:** a player can read contract storage or run `drink()` through a local `eth_call` to see whether the active cup is Venom *before* signing. Commit-reveal does not help in Solo mode, because the contract itself would have to hold the secret.
2. **Private peeks are impossible:** revealing a commitment exposes it to everyone. There is no way to let *one* player see a cup while the rival stays blind, which kills bluffing.

Zama FHEVM fixes both:

1. **Trustless Solo Mode (`FHE.randEuint8`):** In Solo mode against The Oracle, the smart contract performs a **branchless 5-step Fisher-Yates shuffle** over `ebool[6]` directly in encrypted memory. Everyone knows the round's ratio (e.g., *2 Venom, 4 Nectar*), but **nobody—not the player, not the deployer, and not an RPC/MEV observer—knows which chalice holds Venom.**
2. **Asymmetric Private Peeking (`FHE.allow`):** Invoking the **Oracle's Eye** artifact calls `FHE.allow(chalices[cursor], msg.sender)` without calling `makePubliclyDecryptable`. Only the acting player can decrypt that `ebool` handle via an EIP-712 permit—leaving the rival completely blind so true bluffing remains intact.
3. **Verifiable Public Unsealing (`FHE.makePubliclyDecryptable` + `FHE.checkSignatures`):** When a chalice is drunk or shattered, only that single `ebool` handle is decrypted off-chain via Zama's Threshold KMS and verified on-chain with `FHE.checkSignatures`.

---

## FHE Architecture Breakdown

### Encrypted shuffle (`_reloadChamber`)
* Seeds `ebool[6]` with exactly `venomCount` encrypted `true` values (2 / 3 / 4 by reload), so the Venom count is **always exact**.
* Runs 5 Fisher-Yates steps (`i = 5..1`). Each step draws an encrypted index `j`:
  * `FHE.randEuint8(4)` for `i = 3` and `FHE.randEuint8(2)` for `i = 1` (power-of-two bounds, no bias),
  * `FHE.rem(FHE.randEuint8(), i + 1)` for `i = 5, 4, 2`.
* Swaps obliviously: `FHE.eq(j, k)` is computed **once** per `k` and cached (v2), then reused by both `FHE.select` loops.
* Per reload: **5** `randEuint8`, **3** `rem`, **20** `eq` (down from 30 in v1), **30** `select`.
* **Known, documented bias:** `FHE.rem` over a uniform `uint8` has a slight modulo bias (e.g. `256 % 6 = 4`, so indices 0–3 come up ~16.8% vs ~16.4% for 4–5 at `i = 5`). It is negligible for gameplay, and we call it out here on purpose.

### Private ACL peek (`useOraclesEye`)
* `FHE.allow(chalices[cursor], msg.sender)` gives decryption rights to the caller only. The cup is **never** made publicly decryptable.
* The `_peeked[matchId][reload][cursor][player]` guard blocks repeat peeks.
* The frontend decrypts through `@zama-fhe/sdk` `decryptValues` with an EIP-712 permit.

### Permissionless 3-step KMS settlement
1. `drink()` / `useShatter()` → `FHE.makePubliclyDecryptable(activeCup)` → phase `AWAITING_REVEAL`.
2. Off-chain `decryptPublicValues([handle])` returns the cleartext plus a threshold KMS proof. The frontend retries automatically with **2s / 4s / 6s backoff**.
3. Anyone can call `resolveReveal(matchId, clearIsVenom, proof)`. It runs `FHE.checkSignatures`, then applies damage, turn order and reloads. The `AWAITING_REVEAL` phase guard stops proof replay.

### Strictly blind Solo Oracle
* `_executeOracleTurn` only reads **public** state (`remainingVenom`, `CHAMBER_SIZE - cursor`, its HP and items). It never touches ciphertext.
* It runs inside the same `resolveReveal` transaction, so the player never signs a "bot turn".
* v2: the bot is only dealt items it can actually spend (Blood Oath, Antidote).

### Soft-lock protection & Zero-Popup UX (frontend)
* **1-Click Session Wallet (Zero-Popup Gameplay):** Enabled by default via `FateRelayer`. Players approve a **single** MetaMask deposit (`0.025 SepoliaETH`) into an ephemeral local browser Session Wallet with an EIP-1193 provider shim (`eth_signTypedData_v4` for `@zama-fhe/sdk` EIP-712 permits), eliminating wallet popup spam on every turn. Includes 1-click **Sweep Back** to return unused testnet ETH and **Disconnect & Fresh Slate** (`wallet_revokePermissions`).
* **Low-Latency Sepolia Tuning:** Uses `staticNetwork` RPC caching, `3 gwei` priority gas tips, and background EIP-712 permit pre-warming so Sepolia turns confirm faster.
* **KMS Recovery:** If KMS stays unreachable after every retry, the HUD shows **Retry KMS Proof & Resolve**. The match waits safely on-chain in `AWAITING_REVEAL`.
* **Resume Match #N** re-attaches after a refresh and re-runs any pending KMS settlement.
* **1-Click PvP Sharing:** 1v1 duels can be shared as `/?match=ID` links. Opening one prefills **Accept Duel**, and a wallet that is already seated resumes instead of re-joining.
* **Faucet Guard:** Low SepoliaETH balances trigger a friendly faucet link instead of a raw gas error.
* **3D Storm Altar & Suspense HUD:** Built with Three.js (`Auto / High / Medium / Low` quality tiers) featuring instanced diagonal storm rain, jagged lightning bolts, hammered-gold chalices with floating 4×4 Odù Ifá Encrypted Cipher Rings, a monumental Ife bronze mask & rotating halo, a high-suspense **Venom Risk % Odds Meter**, explicit **Turn Indicator**, and an always-visible **Live FHEVM Proof Ribbon**.

---

## How to Play (Player Guide)

### Game Modes
* **Solo vs. Masked Oracle (1 Wallet):** Immediately playable solo. The on-chain Oracle Bot makes decisions strictly from public remaining odds (`remainingVenom / chalicesLeft`)—never reading encrypted state.
* **1v1 PvP:** Create a match, click **Copy Duel Link** (`/?match=ID`) and send it to a second wallet, then duel turn by turn. A 5-minute inactivity timeout claim keeps the match from stalling.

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
| **Blood Oath Seal** | Public round modifier | If the next drink is Venom it deals **2 Life Candles**. It is consumed on the next drink even if that cup is Nectar. |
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
│   ├── public/assets/          # Storm Altar concept art & PBR albedos (basalt, gold, bronze, mask)
│   ├── src/core/               # Global time scale (slow-motion) & Auto/High/Med/Low quality tiers
│   ├── src/fhe/zamaClient.ts   # @zama-fhe/sdk publicDecryptValues & private decryptValues
│   ├── src/chain/              # ethers v6 ContractClient, SepoliaGameEngine, 1-click FateRelayer
│   ├── src/scene/              # Three.js Storm Altar, rain, lightning, Odù cipher rings, camera rig
│   ├── src/audio/              # 100% procedural Web Audio API storm, thunder & ritual soundscape
│   └── src/ui/                 # High-suspense HUD, Odds Meter, Live Proof Ribbon & FHE Drawer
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
* `resolveReveal` enforces strict `AWAITING_REVEAL` phase checks to prevent KMS proof replay. Tampered cleartexts are rejected by `FHE.checkSignatures` (covered by tests).
* The shuffle uses `FHE.randEuint8` with branchless `FHE.select` swaps and executes successfully within Sepolia's per-transaction HCU limits.
* **Known limitation (by design):** artifact drops use a public `keccak256(prevrandao, …)` seed. Items are public the moment they are dealt, so they don't need encryption, but they can be predicted within a block. Only chalice contents are confidential.

---

## v2 Changelog
* **Fix:** the Solo Oracle Bot is now only dealt Blood Oath / Antidote. In v1 its 4-slot bag could fill up with Oracle's Eyes and Daggers it never spends, which silently blocked useful drops later in the match.
* **Optimization:** each step of `_reloadChamber` caches `FHE.eq(j, k)` once and reuses it in both swap loops, cutting 10 encrypted comparisons per reload (30 → 20).
* **Tests:** 8 Hardhat FHEVM mock tests, including a new one that checks the Solo bot inventory across reloads.
* **Frontend:** 1-click Session Wallet (`FateRelayer`) with zero-popup turns & Sweep Back, Sàngó's Storm Altar 3D visuals (rain, lightning, Odù cipher rings, quality tiers), Live FHEVM Proof Ribbon, high-suspense Venom Risk % Odds Meter, explicit Turn Indicator, KMS auto-retry (2s/4s/6s), Retry KMS Proof recovery, Resume Match, `/?match=ID` duel links, Disconnect & Fresh Slate, low-balance faucet guard, and Blood Oath copy that matches the contract.
