export const SEPOLIA_CHAIN_ID = 11155111;
export const SEPOLIA_CHAIN_HEX = "0xaa36a7";
/** OraclesChalice v2 (verified on Sepolia). */
export const ODU_V2_CONTRACT_ADDRESS = "0x37925EEf8f81cd8D1DD2FBd4Bf00947b72e2B9A5";
/** Superseded v1 deployment — auto-migrated away from if found in localStorage. */
export const ODU_V1_CONTRACT_ADDRESS = "0x8c46e29D3bFbb876878D3CD9605E3D68be81c7c3";
export const DEFAULT_CONTRACT_ADDRESS = import.meta.env.VITE_CONTRACT_ADDRESS || ODU_V2_CONTRACT_ADDRESS;
export const DEFAULT_SEPOLIA_RPC =
  import.meta.env.VITE_SEPOLIA_RPC_URL || "https://ethereum-sepolia-rpc.publicnode.com";

export const ORACLES_CHALICE_ABI = [
    {
        "inputs":  [

                   ],
        "name":  "AlreadyDoubleDamage",
        "type":  "error"
    },
    {
        "inputs":  [

                   ],
        "name":  "AlreadyJoined",
        "type":  "error"
    },
    {
        "inputs":  [

                   ],
        "name":  "AlreadyPeeked",
        "type":  "error"
    },
    {
        "inputs":  [

                   ],
        "name":  "CannotJoinOwnMatch",
        "type":  "error"
    },
    {
        "inputs":  [

                   ],
        "name":  "HpAlreadyFull",
        "type":  "error"
    },
    {
        "inputs":  [

                   ],
        "name":  "InvalidKMSSignatures",
        "type":  "error"
    },
    {
        "inputs":  [

                   ],
        "name":  "InvalidPhase",
        "type":  "error"
    },
    {
        "inputs":  [

                   ],
        "name":  "MatchNotFound",
        "type":  "error"
    },
    {
        "inputs":  [

                   ],
        "name":  "NoItemAvailable",
        "type":  "error"
    },
    {
        "inputs":  [

                   ],
        "name":  "NotActiveActor",
        "type":  "error"
    },
    {
        "inputs":  [

                   ],
        "name":  "NotParticipant",
        "type":  "error"
    },
    {
        "inputs":  [

                   ],
        "name":  "TimeoutNotReached",
        "type":  "error"
    },
    {
        "inputs":  [

                   ],
        "name":  "ZamaProtocolUnsupported",
        "type":  "error"
    },
    {
        "anonymous":  false,
        "inputs":  [
                       {
                           "indexed":  true,
                           "internalType":  "uint256",
                           "name":  "matchId",
                           "type":  "uint256"
                       },
                       {
                           "indexed":  true,
                           "internalType":  "address",
                           "name":  "actor",
                           "type":  "address"
                       },
                       {
                           "indexed":  false,
                           "internalType":  "uint8",
                           "name":  "newHp",
                           "type":  "uint8"
                       }
                   ],
        "name":  "AntidoteUsed",
        "type":  "event"
    },
    {
        "anonymous":  false,
        "inputs":  [
                       {
                           "indexed":  true,
                           "internalType":  "uint256",
                           "name":  "matchId",
                           "type":  "uint256"
                       },
                       {
                           "indexed":  true,
                           "internalType":  "address",
                           "name":  "actor",
                           "type":  "address"
                       }
                   ],
        "name":  "BloodOathActivated",
        "type":  "event"
    },
    {
        "anonymous":  false,
        "inputs":  [
                       {
                           "indexed":  true,
                           "internalType":  "uint256",
                           "name":  "matchId",
                           "type":  "uint256"
                       },
                       {
                           "indexed":  false,
                           "internalType":  "uint8",
                           "name":  "reloadCount",
                           "type":  "uint8"
                       },
                       {
                           "indexed":  false,
                           "internalType":  "uint8",
                           "name":  "venomCount",
                           "type":  "uint8"
                       },
                       {
                           "indexed":  false,
                           "internalType":  "uint8",
                           "name":  "nectarCount",
                           "type":  "uint8"
                       }
                   ],
        "name":  "ChamberReloaded",
        "type":  "event"
    },
    {
        "anonymous":  false,
        "inputs":  [
                       {
                           "indexed":  true,
                           "internalType":  "uint256",
                           "name":  "matchId",
                           "type":  "uint256"
                       },
                       {
                           "indexed":  false,
                           "internalType":  "uint8",
                           "name":  "reloadCount",
                           "type":  "uint8"
                       },
                       {
                           "components":  [
                                              {
                                                  "internalType":  "uint8",
                                                  "name":  "oraclesEye",
                                                  "type":  "uint8"
                                              },
                                              {
                                                  "internalType":  "uint8",
                                                  "name":  "shatter",
                                                  "type":  "uint8"
                                              },
                                              {
                                                  "internalType":  "uint8",
                                                  "name":  "bloodOath",
                                                  "type":  "uint8"
                                              },
                                              {
                                                  "internalType":  "uint8",
                                                  "name":  "antidote",
                                                  "type":  "uint8"
                                              }
                                          ],
                           "indexed":  false,
                           "internalType":  "struct OraclesChalice.Inventory",
                           "name":  "inv1",
                           "type":  "tuple"
                       },
                       {
                           "components":  [
                                              {
                                                  "internalType":  "uint8",
                                                  "name":  "oraclesEye",
                                                  "type":  "uint8"
                                              },
                                              {
                                                  "internalType":  "uint8",
                                                  "name":  "shatter",
                                                  "type":  "uint8"
                                              },
                                              {
                                                  "internalType":  "uint8",
                                                  "name":  "bloodOath",
                                                  "type":  "uint8"
                                              },
                                              {
                                                  "internalType":  "uint8",
                                                  "name":  "antidote",
                                                  "type":  "uint8"
                                              }
                                          ],
                           "indexed":  false,
                           "internalType":  "struct OraclesChalice.Inventory",
                           "name":  "inv2",
                           "type":  "tuple"
                       }
                   ],
        "name":  "ItemsGranted",
        "type":  "event"
    },
    {
        "anonymous":  false,
        "inputs":  [
                       {
                           "indexed":  true,
                           "internalType":  "uint256",
                           "name":  "matchId",
                           "type":  "uint256"
                       },
                       {
                           "indexed":  false,
                           "internalType":  "enum OraclesChalice.Mode",
                           "name":  "mode",
                           "type":  "uint8"
                       },
                       {
                           "indexed":  true,
                           "internalType":  "address",
                           "name":  "player1",
                           "type":  "address"
                       }
                   ],
        "name":  "MatchCreated",
        "type":  "event"
    },
    {
        "anonymous":  false,
        "inputs":  [
                       {
                           "indexed":  true,
                           "internalType":  "uint256",
                           "name":  "matchId",
                           "type":  "uint256"
                       },
                       {
                           "indexed":  true,
                           "internalType":  "address",
                           "name":  "winner",
                           "type":  "address"
                       },
                       {
                           "indexed":  false,
                           "internalType":  "bool",
                           "name":  "oracleWon",
                           "type":  "bool"
                       }
                   ],
        "name":  "MatchFinished",
        "type":  "event"
    },
    {
        "anonymous":  false,
        "inputs":  [
                       {
                           "indexed":  true,
                           "internalType":  "uint256",
                           "name":  "matchId",
                           "type":  "uint256"
                       },
                       {
                           "indexed":  true,
                           "internalType":  "address",
                           "name":  "player2",
                           "type":  "address"
                       }
                   ],
        "name":  "MatchJoined",
        "type":  "event"
    },
    {
        "anonymous":  false,
        "inputs":  [
                       {
                           "indexed":  true,
                           "internalType":  "uint256",
                           "name":  "matchId",
                           "type":  "uint256"
                       },
                       {
                           "indexed":  true,
                           "internalType":  "address",
                           "name":  "peeker",
                           "type":  "address"
                       },
                       {
                           "indexed":  false,
                           "internalType":  "uint8",
                           "name":  "reloadCount",
                           "type":  "uint8"
                       },
                       {
                           "indexed":  false,
                           "internalType":  "uint8",
                           "name":  "chaliceIndex",
                           "type":  "uint8"
                       },
                       {
                           "indexed":  false,
                           "internalType":  "bytes32",
                           "name":  "handle",
                           "type":  "bytes32"
                       }
                   ],
        "name":  "PrivatePeekGranted",
        "type":  "event"
    },
    {
        "anonymous":  false,
        "inputs":  [
                       {
                           "indexed":  false,
                           "internalType":  "bytes32[]",
                           "name":  "handlesList",
                           "type":  "bytes32[]"
                       },
                       {
                           "indexed":  false,
                           "internalType":  "bytes",
                           "name":  "abiEncodedCleartexts",
                           "type":  "bytes"
                       }
                   ],
        "name":  "PublicDecryptionVerified",
        "type":  "event"
    },
    {
        "anonymous":  false,
        "inputs":  [
                       {
                           "indexed":  true,
                           "internalType":  "uint256",
                           "name":  "matchId",
                           "type":  "uint256"
                       },
                       {
                           "indexed":  false,
                           "internalType":  "uint8",
                           "name":  "reloadCount",
                           "type":  "uint8"
                       },
                       {
                           "indexed":  false,
                           "internalType":  "uint8",
                           "name":  "chaliceIndex",
                           "type":  "uint8"
                       },
                       {
                           "indexed":  false,
                           "internalType":  "enum OraclesChalice.PendingAction",
                           "name":  "action",
                           "type":  "uint8"
                       },
                       {
                           "indexed":  true,
                           "internalType":  "address",
                           "name":  "actor",
                           "type":  "address"
                       },
                       {
                           "indexed":  false,
                           "internalType":  "bool",
                           "name":  "targetSelf",
                           "type":  "bool"
                       },
                       {
                           "indexed":  false,
                           "internalType":  "bytes32",
                           "name":  "handle",
                           "type":  "bytes32"
                       }
                   ],
        "name":  "RevealRequested",
        "type":  "event"
    },
    {
        "anonymous":  false,
        "inputs":  [
                       {
                           "indexed":  true,
                           "internalType":  "uint256",
                           "name":  "matchId",
                           "type":  "uint256"
                       },
                       {
                           "indexed":  false,
                           "internalType":  "uint8",
                           "name":  "reloadCount",
                           "type":  "uint8"
                       },
                       {
                           "indexed":  false,
                           "internalType":  "uint8",
                           "name":  "chaliceIndex",
                           "type":  "uint8"
                       },
                       {
                           "indexed":  false,
                           "internalType":  "enum OraclesChalice.PendingAction",
                           "name":  "action",
                           "type":  "uint8"
                       },
                       {
                           "indexed":  true,
                           "internalType":  "address",
                           "name":  "actor",
                           "type":  "address"
                       },
                       {
                           "indexed":  false,
                           "internalType":  "bool",
                           "name":  "targetSelf",
                           "type":  "bool"
                       },
                       {
                           "indexed":  false,
                           "internalType":  "bool",
                           "name":  "isVenom",
                           "type":  "bool"
                       },
                       {
                           "indexed":  false,
                           "internalType":  "uint8",
                           "name":  "damageDealt",
                           "type":  "uint8"
                       },
                       {
                           "indexed":  false,
                           "internalType":  "uint8",
                           "name":  "hp1",
                           "type":  "uint8"
                       },
                       {
                           "indexed":  false,
                           "internalType":  "uint8",
                           "name":  "hp2",
                           "type":  "uint8"
                       },
                       {
                           "indexed":  false,
                           "internalType":  "address",
                           "name":  "nextActor",
                           "type":  "address"
                       }
                   ],
        "name":  "RevealResolved",
        "type":  "event"
    },
    {
        "inputs":  [

                   ],
        "name":  "CHAMBER_SIZE",
        "outputs":  [
                        {
                            "internalType":  "uint8",
                            "name":  "",
                            "type":  "uint8"
                        }
                    ],
        "stateMutability":  "view",
        "type":  "function"
    },
    {
        "inputs":  [

                   ],
        "name":  "MAX_HP",
        "outputs":  [
                        {
                            "internalType":  "uint8",
                            "name":  "",
                            "type":  "uint8"
                        }
                    ],
        "stateMutability":  "view",
        "type":  "function"
    },
    {
        "inputs":  [

                   ],
        "name":  "MAX_PER_ITEM",
        "outputs":  [
                        {
                            "internalType":  "uint8",
                            "name":  "",
                            "type":  "uint8"
                        }
                    ],
        "stateMutability":  "view",
        "type":  "function"
    },
    {
        "inputs":  [

                   ],
        "name":  "MAX_TOTAL_ITEMS",
        "outputs":  [
                        {
                            "internalType":  "uint8",
                            "name":  "",
                            "type":  "uint8"
                        }
                    ],
        "stateMutability":  "view",
        "type":  "function"
    },
    {
        "inputs":  [

                   ],
        "name":  "PVP_TIMEOUT",
        "outputs":  [
                        {
                            "internalType":  "uint64",
                            "name":  "",
                            "type":  "uint64"
                        }
                    ],
        "stateMutability":  "view",
        "type":  "function"
    },
    {
        "inputs":  [
                       {
                           "internalType":  "uint256",
                           "name":  "matchId",
                           "type":  "uint256"
                       }
                   ],
        "name":  "claimTimeoutWin",
        "outputs":  [

                    ],
        "stateMutability":  "nonpayable",
        "type":  "function"
    },
    {
        "inputs":  [

                   ],
        "name":  "confidentialProtocolId",
        "outputs":  [
                        {
                            "internalType":  "uint256",
                            "name":  "",
                            "type":  "uint256"
                        }
                    ],
        "stateMutability":  "view",
        "type":  "function"
    },
    {
        "inputs":  [

                   ],
        "name":  "createPvpMatch",
        "outputs":  [
                        {
                            "internalType":  "uint256",
                            "name":  "matchId",
                            "type":  "uint256"
                        }
                    ],
        "stateMutability":  "nonpayable",
        "type":  "function"
    },
    {
        "inputs":  [

                   ],
        "name":  "createSoloMatch",
        "outputs":  [
                        {
                            "internalType":  "uint256",
                            "name":  "matchId",
                            "type":  "uint256"
                        }
                    ],
        "stateMutability":  "nonpayable",
        "type":  "function"
    },
    {
        "inputs":  [
                       {
                           "internalType":  "uint256",
                           "name":  "matchId",
                           "type":  "uint256"
                       },
                       {
                           "internalType":  "bool",
                           "name":  "targetSelf",
                           "type":  "bool"
                       }
                   ],
        "name":  "drink",
        "outputs":  [

                    ],
        "stateMutability":  "nonpayable",
        "type":  "function"
    },
    {
        "inputs":  [
                       {
                           "internalType":  "uint256",
                           "name":  "matchId",
                           "type":  "uint256"
                       }
                   ],
        "name":  "getActiveChaliceHandle",
        "outputs":  [
                        {
                            "internalType":  "bytes32",
                            "name":  "",
                            "type":  "bytes32"
                        }
                    ],
        "stateMutability":  "view",
        "type":  "function"
    },
    {
        "inputs":  [
                       {
                           "internalType":  "uint256",
                           "name":  "matchId",
                           "type":  "uint256"
                       }
                   ],
        "name":  "getChaliceHandles",
        "outputs":  [
                        {
                            "internalType":  "bytes32[6]",
                            "name":  "handles",
                            "type":  "bytes32[6]"
                        }
                    ],
        "stateMutability":  "view",
        "type":  "function"
    },
    {
        "inputs":  [
                       {
                           "internalType":  "uint256",
                           "name":  "matchId",
                           "type":  "uint256"
                       }
                   ],
        "name":  "getInventories",
        "outputs":  [
                        {
                            "components":  [
                                               {
                                                   "internalType":  "uint8",
                                                   "name":  "oraclesEye",
                                                   "type":  "uint8"
                                               },
                                               {
                                                   "internalType":  "uint8",
                                                   "name":  "shatter",
                                                   "type":  "uint8"
                                               },
                                               {
                                                   "internalType":  "uint8",
                                                   "name":  "bloodOath",
                                                   "type":  "uint8"
                                               },
                                               {
                                                   "internalType":  "uint8",
                                                   "name":  "antidote",
                                                   "type":  "uint8"
                                               }
                                           ],
                            "internalType":  "struct OraclesChalice.Inventory",
                            "name":  "inv1",
                            "type":  "tuple"
                        },
                        {
                            "components":  [
                                               {
                                                   "internalType":  "uint8",
                                                   "name":  "oraclesEye",
                                                   "type":  "uint8"
                                               },
                                               {
                                                   "internalType":  "uint8",
                                                   "name":  "shatter",
                                                   "type":  "uint8"
                                               },
                                               {
                                                   "internalType":  "uint8",
                                                   "name":  "bloodOath",
                                                   "type":  "uint8"
                                               },
                                               {
                                                   "internalType":  "uint8",
                                                   "name":  "antidote",
                                                   "type":  "uint8"
                                               }
                                           ],
                            "internalType":  "struct OraclesChalice.Inventory",
                            "name":  "inv2",
                            "type":  "tuple"
                        }
                    ],
        "stateMutability":  "view",
        "type":  "function"
    },
    {
        "inputs":  [
                       {
                           "internalType":  "uint256",
                           "name":  "matchId",
                           "type":  "uint256"
                       }
                   ],
        "name":  "getMatchPublicState",
        "outputs":  [
                        {
                            "components":  [
                                               {
                                                   "internalType":  "enum OraclesChalice.Mode",
                                                   "name":  "mode",
                                                   "type":  "uint8"
                                               },
                                               {
                                                   "internalType":  "enum OraclesChalice.MatchPhase",
                                                   "name":  "phase",
                                                   "type":  "uint8"
                                               },
                                               {
                                                   "internalType":  "address",
                                                   "name":  "player1",
                                                   "type":  "address"
                                               },
                                               {
                                                   "internalType":  "address",
                                                   "name":  "player2",
                                                   "type":  "address"
                                               },
                                               {
                                                   "internalType":  "address",
                                                   "name":  "activeActor",
                                                   "type":  "address"
                                               },
                                               {
                                                   "internalType":  "address",
                                                   "name":  "winner",
                                                   "type":  "address"
                                               },
                                               {
                                                   "internalType":  "uint8",
                                                   "name":  "hp1",
                                                   "type":  "uint8"
                                               },
                                               {
                                                   "internalType":  "uint8",
                                                   "name":  "hp2",
                                                   "type":  "uint8"
                                               },
                                               {
                                                   "internalType":  "uint8",
                                                   "name":  "reloadCount",
                                                   "type":  "uint8"
                                               },
                                               {
                                                   "internalType":  "uint8",
                                                   "name":  "cursor",
                                                   "type":  "uint8"
                                               },
                                               {
                                                   "internalType":  "uint8",
                                                   "name":  "initialVenom",
                                                   "type":  "uint8"
                                               },
                                               {
                                                   "internalType":  "uint8",
                                                   "name":  "remainingVenom",
                                                   "type":  "uint8"
                                               },
                                               {
                                                   "internalType":  "bool",
                                                   "name":  "doubleDamageActive",
                                                   "type":  "bool"
                                               },
                                               {
                                                   "internalType":  "enum OraclesChalice.PendingAction",
                                                   "name":  "pendingAction",
                                                   "type":  "uint8"
                                               },
                                               {
                                                   "internalType":  "address",
                                                   "name":  "pendingActor",
                                                   "type":  "address"
                                               },
                                               {
                                                   "internalType":  "bool",
                                                   "name":  "pendingTargetSelf",
                                                   "type":  "bool"
                                               },
                                               {
                                                   "internalType":  "uint64",
                                                   "name":  "lastActionAt",
                                                   "type":  "uint64"
                                               }
                                           ],
                            "internalType":  "struct OraclesChalice.PublicMatchView",
                            "name":  "",
                            "type":  "tuple"
                        }
                    ],
        "stateMutability":  "view",
        "type":  "function"
    },
    {
        "inputs":  [
                       {
                           "internalType":  "uint256",
                           "name":  "matchId",
                           "type":  "uint256"
                       }
                   ],
        "name":  "getSlotStates",
        "outputs":  [
                        {
                            "internalType":  "enum OraclesChalice.SlotState[6]",
                            "name":  "",
                            "type":  "uint8[6]"
                        }
                    ],
        "stateMutability":  "view",
        "type":  "function"
    },
    {
        "inputs":  [
                       {
                           "internalType":  "uint256",
                           "name":  "matchId",
                           "type":  "uint256"
                       },
                       {
                           "internalType":  "address",
                           "name":  "account",
                           "type":  "address"
                       }
                   ],
        "name":  "hasPeekedActive",
        "outputs":  [
                        {
                            "internalType":  "bool",
                            "name":  "",
                            "type":  "bool"
                        }
                    ],
        "stateMutability":  "view",
        "type":  "function"
    },
    {
        "inputs":  [
                       {
                           "internalType":  "uint256",
                           "name":  "matchId",
                           "type":  "uint256"
                       }
                   ],
        "name":  "joinPvpMatch",
        "outputs":  [

                    ],
        "stateMutability":  "nonpayable",
        "type":  "function"
    },
    {
        "inputs":  [

                   ],
        "name":  "nextMatchId",
        "outputs":  [
                        {
                            "internalType":  "uint256",
                            "name":  "",
                            "type":  "uint256"
                        }
                    ],
        "stateMutability":  "view",
        "type":  "function"
    },
    {
        "inputs":  [
                       {
                           "internalType":  "uint256",
                           "name":  "matchId",
                           "type":  "uint256"
                       },
                       {
                           "internalType":  "bool",
                           "name":  "clearIsVenom",
                           "type":  "bool"
                       },
                       {
                           "internalType":  "bytes",
                           "name":  "decryptionProof",
                           "type":  "bytes"
                       }
                   ],
        "name":  "resolveReveal",
        "outputs":  [

                    ],
        "stateMutability":  "nonpayable",
        "type":  "function"
    },
    {
        "inputs":  [
                       {
                           "internalType":  "uint256",
                           "name":  "matchId",
                           "type":  "uint256"
                       }
                   ],
        "name":  "useAntidote",
        "outputs":  [

                    ],
        "stateMutability":  "nonpayable",
        "type":  "function"
    },
    {
        "inputs":  [
                       {
                           "internalType":  "uint256",
                           "name":  "matchId",
                           "type":  "uint256"
                       }
                   ],
        "name":  "useBloodOath",
        "outputs":  [

                    ],
        "stateMutability":  "nonpayable",
        "type":  "function"
    },
    {
        "inputs":  [
                       {
                           "internalType":  "uint256",
                           "name":  "matchId",
                           "type":  "uint256"
                       }
                   ],
        "name":  "useOraclesEye",
        "outputs":  [

                    ],
        "stateMutability":  "nonpayable",
        "type":  "function"
    },
    {
        "inputs":  [
                       {
                           "internalType":  "uint256",
                           "name":  "matchId",
                           "type":  "uint256"
                       }
                   ],
        "name":  "useShatter",
        "outputs":  [

                    ],
        "stateMutability":  "nonpayable",
        "type":  "function"
    }
] as const;
