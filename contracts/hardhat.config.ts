import "dotenv/config";
import "@fhevm/hardhat-plugin";
import "@nomicfoundation/hardhat-ethers";
import "@nomicfoundation/hardhat-chai-matchers";
import "@nomicfoundation/hardhat-verify";
import "hardhat-deploy";
import "@typechain/hardhat";
import { vars, type HardhatUserConfig } from "hardhat/config";

const DEFAULT_MNEMONIC = "test test test test test test test test test test test junk";

const MNEMONIC = process.env.MNEMONIC?.trim() || vars.get("MNEMONIC", DEFAULT_MNEMONIC);
const RAW_PRIVATE_KEY = (process.env.PRIVATE_KEY || "").trim();
const NORMALIZED_PRIVATE_KEY = RAW_PRIVATE_KEY
  ? RAW_PRIVATE_KEY.startsWith("0x")
    ? RAW_PRIVATE_KEY
    : `0x${RAW_PRIVATE_KEY}`
  : "";

const INFURA_API_KEY = vars.get("INFURA_API_KEY", "zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz");
const SEPOLIA_RPC_URL =
  process.env.SEPOLIA_RPC_URL?.trim() ||
  vars.get("SEPOLIA_RPC_URL", "") ||
  `https://sepolia.infura.io/v3/${INFURA_API_KEY}`;

const ETHERSCAN_API_KEY =
  process.env.ETHERSCAN_API_KEY?.trim() || vars.get("ETHERSCAN_API_KEY", "");

const config: HardhatUserConfig = {
  defaultNetwork: "hardhat",
  namedAccounts: {
    deployer: 0,
  },
  etherscan: {
    apiKey: ETHERSCAN_API_KEY,
  },
  networks: {
    hardhat: {
      chainId: 31337,
      accounts: {
        mnemonic: MNEMONIC,
      },
    },
    sepolia: {
      chainId: 11155111,
      url: SEPOLIA_RPC_URL,
      accounts: NORMALIZED_PRIVATE_KEY
        ? [NORMALIZED_PRIVATE_KEY]
        : {
            mnemonic: MNEMONIC,
            path: "m/44'/60'/0'/0/",
            count: 10,
          },
    },
  },
  paths: {
    artifacts: "./artifacts",
    cache: "./cache",
    sources: "./contracts",
    tests: "./test",
    deploy: "./deploy",
  },
  solidity: {
    version: "0.8.27",
    settings: {
      metadata: {
        bytecodeHash: "none",
      },
      optimizer: {
        enabled: true,
        runs: 800,
      },
      evmVersion: "cancun",
    },
  },
  typechain: {
    outDir: "typechain-types",
    target: "ethers-v6",
  },
};

export default config;
