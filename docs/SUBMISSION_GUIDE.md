# ODÙ: The Oracle's Chalice — Phase D Submission Playbook

> **Submission Form:** https://forms.zama.org/zama-developer-program-mainnet-season-5-confidential-gaming  
> **Deadline:** December 14, 2026 at 23:59 AoE

---

## 1. Mandatory Deliverables Checklist
- [x] **Smart Contract Deployed & Verified on Sepolia** (`OraclesChalice.sol` + `check-fhevm-compatibility`)
- [x] **Live Frontend URL** ([https://web-phi-wine-29.vercel.app](https://web-phi-wine-29.vercel.app) pointing to Sepolia contract)
- [x] **Public GitHub Repo** with full [README.md](../README.md) (player + developer docs)
- [ ] **3-Minute Pitch Video** (**MUST be a real human speaking/presenting** — AI voices or AI-generated avatars/videos are strictly disqualified)
- [ ] **Public X (Twitter) Post** introducing the project + gameplay clip/screenshots

---

## 2. 3-Minute Real-Person Video Pitch Script

Keep your real voice natural and confident. Record `1920x1080` screen capture (OBS / Loom / Windows Game Bar) with mic audio on.

* **0:00 – 0:25 | Hook & Live 3D Sanctum (Title Screen)**
  * *On screen:* Slowly drifting title screen of the candlelit Yoruba sanctum, Benin-bronze chalices, and Masked Oracle.
  * *Speak:* "Hey everyone—this is **ODÙ: The Oracle's Chalice**, a 3D West African–inspired psychological survival game built on **Zama FHEVM** on Ethereum Sepolia. Every public blockchain has one huge limitation for games: anyone can inspect contract storage and cheat. Here, 6 bronze chalices are filled with Venom and Sacred Nectar and shuffled in encrypted FHEVM ciphertext on-chain—so neither the player, the rival, nor the deployer knows what's inside any cup."

* **0:25 – 0:55 | Starting Solo Mode & On-Chain Shuffle**
  * *On screen:* Click **Play Solo on Sepolia**, confirm MetaMask tx, watch the Venom/Nectar beads drop into the chalices and the carousel spin. Open the **FHE Proof Drawer** on the right.
  * *Speak:* "I'm launching Solo mode against the on-chain Oracle Bot—so any judge with a single wallet can play a full match. On creation, `OraclesChalice.sol` executes a branchless Fisher-Yates shuffle using `FHE.randEuint8`, leaving 6 encrypted `ebool` handles you can inspect live right here in the telemetry drawer."

* **0:55 – 1:40 | Private `FHE.allow` Peek (*Oracle's Eye*)**
  * *On screen:* Click the **Oracle's Eye** brass lens directly on the Aso-Oke runner → confirm tx → approve EIP-712 permit → watch the golden X-ray beam reveal Venom or Nectar inside the sealed chalice.
  * *Speak:* "Watch what makes FHE uniquely powerful here. I click the Oracle's Eye on the table, which calls `FHE.allow` solely for my address—without making the chalice public. Using `@zama-fhe/sdk` and an EIP-712 permit, my browser privately X-rays the cup. The rival still knows nothing, enabling real on-chain bluffing."

* **1:40 – 2:25 | Public KMS Reveal & Suspense Loop**
  * *On screen:* Click **Drink Chalice** or **Offer to Rival** → wait through the heartbeat suspense orbit → click **Commit Fate On-Chain** (or show Auto-Settle Fate Relayer) → watch the obsidian seal shatter, Venom/Nectar burst, and Fitila lamp snuff out!
  * *Speak:* "When we commit to drinking, the contract calls `FHE.makePubliclyDecryptable`, the camera orbits while Zama's KMS threshold network decrypts and returns a cryptographic proof, and `FHE.checkSignatures` verifies the cleartext on-chain. Safe Nectar gives an extra turn; Venom snuffs a Fitila life lamp. If it's the Oracle's turn, the bot plays strictly off public odds without ever peeking at ciphertext."

* **2:25 – 3:00 | Architecture, PvP & Wrap-Up**
  * *On screen:* Briefly flash Etherscan Sepolia verified contract link, `OraclesChalice.sol` Fisher-Yates snippet, and the 1v1 PvP Match ID buttons.
  * *Speak:* "We also built full 1v1 PvP with a 5-minute timeout escape hatch, an optional Session Fate Relayer for 1-click turns, procedural Three.js PBR art and Web Audio, and 7 passing Hardhat FHEVM tests. Check out the live link and repo below—thanks!"

---

## 3. X (Twitter) Launch Thread Draft

> **Tweet 1:**  
> Introducing **ODÙ: The Oracle's Chalice** — a 3D West African confidential survival game built for @zama_fhe Season 5 on Sepolia.
>
> 6 Benin-bronze chalices. Encrypted Venom & Nectar shuffled on-chain via `FHE.randEuint8`.
>
> Private `FHE.allow` X-ray peeks. Suspenseful KMS reveals.
>
> Play live: https://web-phi-wine-29.vercel.app  
> 🧵👇
>
> **Tweet 2:**  
> Why does this need FHE?  
> On transparent blockchains, hidden-cup games break instantly—RPC nodes & players can read contract storage.  
> With Zama FHEVM:  
> • Chamber order is shuffled inside `ebool[6]`  
> • Oracle's Eye grants `FHE.allow` strictly to YOU (true bluffing!)  
> • Outcomes are verified via `FHE.checkSignatures`
>
> **Tweet 3:**  
> Built from scratch with:  
> • `@fhevm/solidity` (`ZamaEthereumConfig`) + Hardhat FHEVM test suite  
> • `@zama-fhe/sdk` v3.9 (`decryptPublicValues` + EIP-712 `decryptValues`)  
> • Three.js custom GLSL chiaroscuro sanctum, procedural Web Audio & live FHE Telemetry Drawer  
>
> Repo: https://github.com/Goodyness-dev/odu  
> Sepolia Contract: https://sepolia.etherscan.io/address/0x37925EEf8f81cd8D1DD2FBd4Bf00947b72e2B9A5#code
