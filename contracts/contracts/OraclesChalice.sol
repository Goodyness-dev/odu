// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.24;

import {FHE, ebool, euint8} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/// @title ODÙ: The Oracle's Chalice
/// @notice Turn-based confidential survival game built on Zama FHEVM.
///         Six chalices are shuffled homomorphically on-chain using FHE.randEuint8,
///         supporting private FHE.allow peeks (Oracle's Eye) and 3-step KMS
///         public decryption (FHE.makePubliclyDecryptable + FHE.checkSignatures).
contract OraclesChalice is ZamaEthereumConfig {
    uint8 public constant MAX_HP = 3;
    uint8 public constant CHAMBER_SIZE = 6;
    uint8 public constant MAX_PER_ITEM = 2;
    uint8 public constant MAX_TOTAL_ITEMS = 4;
    uint64 public constant PVP_TIMEOUT = 5 minutes;

    enum Mode {
        SOLO,
        PVP
    }

    enum MatchPhase {
        WAITING_OPPONENT,
        ACTIVE,
        AWAITING_REVEAL,
        FINISHED
    }

    enum PendingAction {
        NONE,
        DRINK,
        SHATTER
    }

    enum SlotState {
        SEALED,
        REVEALED_NECTAR,
        REVEALED_VENOM,
        SHATTERED_NECTAR,
        SHATTERED_VENOM
    }

    struct Inventory {
        uint8 oraclesEye;
        uint8 shatter;
        uint8 bloodOath;
        uint8 antidote;
    }

    struct Match {
        Mode mode;
        MatchPhase phase;
        address player1;
        address player2;
        address activeActor;
        address winner;
        uint8 hp1;
        uint8 hp2;
        uint8 reloadCount;
        uint8 cursor;
        uint8 initialVenom;
        uint8 remainingVenom;
        bool doubleDamageActive;
        PendingAction pendingAction;
        address pendingActor;
        bool pendingTargetSelf;
        uint64 lastActionAt;
        ebool[6] chalices;
        SlotState[6] slotStates;
        Inventory inv1;
        Inventory inv2;
    }

    struct PublicMatchView {
        Mode mode;
        MatchPhase phase;
        address player1;
        address player2;
        address activeActor;
        address winner;
        uint8 hp1;
        uint8 hp2;
        uint8 reloadCount;
        uint8 cursor;
        uint8 initialVenom;
        uint8 remainingVenom;
        bool doubleDamageActive;
        PendingAction pendingAction;
        address pendingActor;
        bool pendingTargetSelf;
        uint64 lastActionAt;
    }

    uint256 public nextMatchId = 1;
    mapping(uint256 => Match) private _matches;
    mapping(uint256 => mapping(uint8 => mapping(uint8 => mapping(address => bool)))) private _peeked;

    error MatchNotFound();
    error InvalidPhase();
    error NotActiveActor();
    error AlreadyJoined();
    error CannotJoinOwnMatch();
    error NoItemAvailable();
    error AlreadyDoubleDamage();
    error HpAlreadyFull();
    error TimeoutNotReached();
    error NotParticipant();
    error AlreadyPeeked();

    event MatchCreated(uint256 indexed matchId, Mode mode, address indexed player1);
    event MatchJoined(uint256 indexed matchId, address indexed player2);
    event ChamberReloaded(uint256 indexed matchId, uint8 reloadCount, uint8 venomCount, uint8 nectarCount);
    event ItemsGranted(uint256 indexed matchId, uint8 reloadCount, Inventory inv1, Inventory inv2);
    event PrivatePeekGranted(
        uint256 indexed matchId,
        address indexed peeker,
        uint8 reloadCount,
        uint8 chaliceIndex,
        bytes32 handle
    );
    event BloodOathActivated(uint256 indexed matchId, address indexed actor);
    event AntidoteUsed(uint256 indexed matchId, address indexed actor, uint8 newHp);
    event RevealRequested(
        uint256 indexed matchId,
        uint8 reloadCount,
        uint8 chaliceIndex,
        PendingAction action,
        address indexed actor,
        bool targetSelf,
        bytes32 handle
    );
    event RevealResolved(
        uint256 indexed matchId,
        uint8 reloadCount,
        uint8 chaliceIndex,
        PendingAction action,
        address indexed actor,
        bool targetSelf,
        bool isVenom,
        uint8 damageDealt,
        uint8 hp1,
        uint8 hp2,
        address nextActor
    );
    event MatchFinished(uint256 indexed matchId, address indexed winner, bool oracleWon);

    /// @notice Starts an immediate Solo match against the on-chain Oracle Bot.
    function createSoloMatch() external returns (uint256 matchId) {
        matchId = nextMatchId++;
        Match storage m = _matches[matchId];
        m.mode = Mode.SOLO;
        m.phase = MatchPhase.ACTIVE;
        m.player1 = msg.sender;
        m.player2 = address(0);
        m.activeActor = msg.sender;
        m.hp1 = MAX_HP;
        m.hp2 = MAX_HP;
        m.lastActionAt = uint64(block.timestamp);

        emit MatchCreated(matchId, Mode.SOLO, msg.sender);
        _reloadChamber(matchId);
    }

    /// @notice Creates a 1v1 PvP match awaiting a second wallet.
    function createPvpMatch() external returns (uint256 matchId) {
        matchId = nextMatchId++;
        Match storage m = _matches[matchId];
        m.mode = Mode.PVP;
        m.phase = MatchPhase.WAITING_OPPONENT;
        m.player1 = msg.sender;
        m.hp1 = MAX_HP;
        m.hp2 = MAX_HP;
        m.lastActionAt = uint64(block.timestamp);

        emit MatchCreated(matchId, Mode.PVP, msg.sender);
    }

    /// @notice Joins an open 1v1 PvP match and shuffles the first chamber.
    function joinPvpMatch(uint256 matchId) external {
        Match storage m = _requireMatch(matchId);
        if (m.mode != Mode.PVP) revert InvalidPhase();
        if (m.player2 != address(0)) revert AlreadyJoined();
        if (m.phase != MatchPhase.WAITING_OPPONENT) revert InvalidPhase();
        if (msg.sender == m.player1) revert CannotJoinOwnMatch();

        m.player2 = msg.sender;
        m.activeActor = m.player1;
        m.phase = MatchPhase.ACTIVE;
        m.lastActionAt = uint64(block.timestamp);

        emit MatchJoined(matchId, msg.sender);
        _reloadChamber(matchId);
    }

    /// @notice Uses Oracle's Eye to grant private ACL decryption access (FHE.allow)
    ///         on the active chalice solely to msg.sender without public reveal.
    function useOraclesEye(uint256 matchId) external {
        Match storage m = _requireActiveActor(matchId);
        if (_peeked[matchId][m.reloadCount][m.cursor][msg.sender]) revert AlreadyPeeked();

        Inventory storage inv = msg.sender == m.player1 ? m.inv1 : m.inv2;
        if (inv.oraclesEye == 0) revert NoItemAvailable();

        inv.oraclesEye--;
        _peeked[matchId][m.reloadCount][m.cursor][msg.sender] = true;
        m.lastActionAt = uint64(block.timestamp);

        ebool target = m.chalices[m.cursor];
        FHE.allow(target, msg.sender);

        emit PrivatePeekGranted(matchId, msg.sender, m.reloadCount, m.cursor, FHE.toBytes32(target));
    }

    /// @notice Shatters the active chalice, publicly revealing its contents and skipping it.
    function useShatter(uint256 matchId) external {
        Match storage m = _requireActiveActor(matchId);
        Inventory storage inv = msg.sender == m.player1 ? m.inv1 : m.inv2;
        if (inv.shatter == 0) revert NoItemAvailable();

        inv.shatter--;
        m.phase = MatchPhase.AWAITING_REVEAL;
        m.pendingAction = PendingAction.SHATTER;
        m.pendingActor = msg.sender;
        m.pendingTargetSelf = false;
        m.lastActionAt = uint64(block.timestamp);

        ebool target = m.chalices[m.cursor];
        FHE.makePubliclyDecryptable(target);

        emit RevealRequested(
            matchId,
            m.reloadCount,
            m.cursor,
            PendingAction.SHATTER,
            msg.sender,
            false,
            FHE.toBytes32(target)
        );
    }

    /// @notice Doubles the damage of the next Venom reveal to 2 HP.
    function useBloodOath(uint256 matchId) external {
        Match storage m = _requireActiveActor(matchId);
        if (m.doubleDamageActive) revert AlreadyDoubleDamage();

        Inventory storage inv = msg.sender == m.player1 ? m.inv1 : m.inv2;
        if (inv.bloodOath == 0) revert NoItemAvailable();

        inv.bloodOath--;
        m.doubleDamageActive = true;
        m.lastActionAt = uint64(block.timestamp);

        emit BloodOathActivated(matchId, msg.sender);
    }

    /// @notice Restores +1 HP up to MAX_HP (3).
    function useAntidote(uint256 matchId) external {
        Match storage m = _requireActiveActor(matchId);
        bool isP1 = msg.sender == m.player1;
        Inventory storage inv = isP1 ? m.inv1 : m.inv2;
        if (inv.antidote == 0) revert NoItemAvailable();

        uint8 currentHp = isP1 ? m.hp1 : m.hp2;
        if (currentHp >= MAX_HP) revert HpAlreadyFull();

        inv.antidote--;
        uint8 newHp = currentHp + 1;
        if (isP1) {
            m.hp1 = newHp;
        } else {
            m.hp2 = newHp;
        }
        m.lastActionAt = uint64(block.timestamp);

        emit AntidoteUsed(matchId, msg.sender, newHp);
    }

    /// @notice Commits to drinking the current chalice (targetSelf=true) or forcing the rival
    ///         to drink it (targetSelf=false), initiating public KMS decryption.
    function drink(uint256 matchId, bool targetSelf) external {
        Match storage m = _requireActiveActor(matchId);

        m.phase = MatchPhase.AWAITING_REVEAL;
        m.pendingAction = PendingAction.DRINK;
        m.pendingActor = msg.sender;
        m.pendingTargetSelf = targetSelf;
        m.lastActionAt = uint64(block.timestamp);

        ebool target = m.chalices[m.cursor];
        FHE.makePubliclyDecryptable(target);

        emit RevealRequested(
            matchId,
            m.reloadCount,
            m.cursor,
            PendingAction.DRINK,
            msg.sender,
            targetSelf,
            FHE.toBytes32(target)
        );
    }

    /// @notice Permissionless 3rd step of public decryption: verifies the Zama KMS proof
    ///         against the active chalice handle and resolves damage, turns, and reloads.
    function resolveReveal(
        uint256 matchId,
        bool clearIsVenom,
        bytes calldata decryptionProof
    ) external {
        Match storage m = _requireMatch(matchId);
        if (m.phase != MatchPhase.AWAITING_REVEAL) revert InvalidPhase();

        uint8 idx = m.cursor;
        _verifyChaliceReveal(m.chalices[idx], clearIsVenom, decryptionProof);

        PendingAction action = m.pendingAction;
        address actor = m.pendingActor;
        bool targetSelf = m.pendingTargetSelf;

        m.pendingAction = PendingAction.NONE;
        m.pendingActor = address(0);
        m.pendingTargetSelf = false;
        m.lastActionAt = uint64(block.timestamp);

        if (clearIsVenom && m.remainingVenom > 0) {
            m.remainingVenom--;
        }

        if (action == PendingAction.DRINK) {
            m.slotStates[idx] = clearIsVenom ? SlotState.REVEALED_VENOM : SlotState.REVEALED_NECTAR;
        } else {
            m.slotStates[idx] = clearIsVenom ? SlotState.SHATTERED_VENOM : SlotState.SHATTERED_NECTAR;
        }

        m.cursor = idx + 1;

        uint8 dmg = _applyRevealOutcome(m, action, actor, targetSelf, clearIsVenom);

        if (m.hp1 == 0 || m.hp2 == 0) {
            m.phase = MatchPhase.FINISHED;
            m.winner = (m.hp2 == 0) ? m.player1 : m.player2;
        } else {
            m.phase = MatchPhase.ACTIVE;
        }

        _emitRevealResolved(matchId, idx, action, actor, targetSelf, clearIsVenom, dmg);

        if (m.phase == MatchPhase.FINISHED) {
            emit MatchFinished(matchId, m.winner, m.mode == Mode.SOLO && m.winner == address(0));
            return;
        }

        if (m.cursor == CHAMBER_SIZE) {
            _reloadChamber(matchId);
        }

        if (m.mode == Mode.SOLO && m.activeActor == address(0)) {
            _executeOracleTurn(matchId);
        }
    }

    function _emitRevealResolved(
        uint256 matchId,
        uint8 idx,
        PendingAction action,
        address actor,
        bool targetSelf,
        bool clearIsVenom,
        uint8 dmg
    ) internal {
        Match storage m = _matches[matchId];
        emit RevealResolved(
            matchId,
            m.reloadCount,
            idx,
            action,
            actor,
            targetSelf,
            clearIsVenom,
            dmg,
            m.hp1,
            m.hp2,
            m.activeActor
        );
    }

    function _verifyChaliceReveal(
        ebool chaliceHandle,
        bool clearIsVenom,
        bytes calldata decryptionProof
    ) internal {
        bytes32[] memory handlesList = new bytes32[](1);
        handlesList[0] = FHE.toBytes32(chaliceHandle);
        FHE.checkSignatures(handlesList, abi.encode(clearIsVenom), decryptionProof);
    }

    function _applyRevealOutcome(
        Match storage m,
        PendingAction action,
        address actor,
        bool targetSelf,
        bool clearIsVenom
    ) internal returns (uint8 dmg) {
        if (action != PendingAction.DRINK) {
            m.activeActor = actor;
            return 0;
        }

        uint8 potentialDmg = m.doubleDamageActive ? 2 : 1;
        m.doubleDamageActive = false;

        if (clearIsVenom) {
            dmg = potentialDmg;
            bool hitPlayer1 = (actor == m.player1) ? targetSelf : !targetSelf;
            if (hitPlayer1) {
                m.hp1 = dmg >= m.hp1 ? 0 : m.hp1 - dmg;
            } else {
                m.hp2 = dmg >= m.hp2 ? 0 : m.hp2 - dmg;
            }
        }

        if (!clearIsVenom && targetSelf) {
            m.activeActor = actor;
        } else {
            m.activeActor = (actor == m.player1) ? m.player2 : m.player1;
        }
    }

    /// @notice Allows the waiting PvP participant to claim a win if the active player stalls.
    function claimTimeoutWin(uint256 matchId) external {
        Match storage m = _requireMatch(matchId);
        if (m.mode != Mode.PVP || m.phase != MatchPhase.ACTIVE) revert InvalidPhase();
        if (msg.sender != m.player1 && msg.sender != m.player2) revert NotParticipant();
        if (msg.sender == m.activeActor) revert NotActiveActor();
        if (block.timestamp < m.lastActionAt + PVP_TIMEOUT) revert TimeoutNotReached();

        m.phase = MatchPhase.FINISHED;
        m.winner = msg.sender;

        emit MatchFinished(matchId, msg.sender, false);
    }

    /// @notice Returns the public summary state of a match.
    function getMatchPublicState(uint256 matchId) external view returns (PublicMatchView memory) {
        Match storage m = _requireMatch(matchId);
        return PublicMatchView({
            mode: m.mode,
            phase: m.phase,
            player1: m.player1,
            player2: m.player2,
            activeActor: m.activeActor,
            winner: m.winner,
            hp1: m.hp1,
            hp2: m.hp2,
            reloadCount: m.reloadCount,
            cursor: m.cursor,
            initialVenom: m.initialVenom,
            remainingVenom: m.remainingVenom,
            doubleDamageActive: m.doubleDamageActive,
            pendingAction: m.pendingAction,
            pendingActor: m.pendingActor,
            pendingTargetSelf: m.pendingTargetSelf,
            lastActionAt: m.lastActionAt
        });
    }

    /// @notice Returns both sides' tactical artifact inventories.
    function getInventories(uint256 matchId) external view returns (Inventory memory inv1, Inventory memory inv2) {
        Match storage m = _requireMatch(matchId);
        return (m.inv1, m.inv2);
    }

    /// @notice Returns the 6 encrypted chalice handles for telemetry & inspection.
    function getChaliceHandles(uint256 matchId) external view returns (bytes32[6] memory handles) {
        Match storage m = _requireMatch(matchId);
        for (uint8 i = 0; i < CHAMBER_SIZE; i++) {
            handles[i] = FHE.toBytes32(m.chalices[i]);
        }
    }

    /// @notice Returns the currently targeted chalice handle at `cursor`.
    function getActiveChaliceHandle(uint256 matchId) external view returns (bytes32) {
        Match storage m = _requireMatch(matchId);
        if (m.cursor >= CHAMBER_SIZE) return bytes32(0);
        return FHE.toBytes32(m.chalices[m.cursor]);
    }

    /// @notice Returns the revealed/sealed slot states for all 6 chambers in the current reload.
    function getSlotStates(uint256 matchId) external view returns (SlotState[6] memory) {
        Match storage m = _requireMatch(matchId);
        return m.slotStates;
    }

    /// @notice Returns whether `account` has already peeked the active chalice in the current reload.
    function hasPeekedActive(uint256 matchId, address account) external view returns (bool) {
        Match storage m = _requireMatch(matchId);
        if (m.cursor >= CHAMBER_SIZE) return false;
        return _peeked[matchId][m.reloadCount][m.cursor][account];
    }

    /// @dev Homomorphically shuffles 6 chalices using FHE.randEuint8 + branchless Fisher-Yates
    ///      and grants fresh tactical items to both sides.
    function _reloadChamber(uint256 matchId) internal {
        Match storage m = _matches[matchId];
        m.reloadCount += 1;
        m.cursor = 0;
        m.doubleDamageActive = false;

        uint8 venomCount = m.reloadCount == 1 ? 2 : (m.reloadCount == 2 ? 3 : 4);
        m.initialVenom = venomCount;
        m.remainingVenom = venomCount;

        ebool[6] memory arr;
        for (uint8 k = 0; k < CHAMBER_SIZE; k++) {
            arr[k] = FHE.asEbool(k < venomCount);
            m.slotStates[k] = SlotState.SEALED;
        }

        // Branchless 5-step Fisher-Yates shuffle over ebool[6]
        for (uint8 i = 5; i >= 1; i--) {
            euint8 j;
            if (i == 3) {
                j = FHE.randEuint8(4);
            } else if (i == 1) {
                j = FHE.randEuint8(2);
            } else {
                j = FHE.rem(FHE.randEuint8(), uint8(i + 1));
            }

            // Cache each encrypted equality once per step (saves ~10 FHE.eq per reload)
            ebool[6] memory isJ;
            for (uint8 k = 0; k <= i; k++) {
                isJ[k] = FHE.eq(j, k);
            }

            ebool valI = arr[i];
            ebool valJ = arr[0];
            for (uint8 k = 1; k <= i; k++) {
                valJ = FHE.select(isJ[k], arr[k], valJ);
            }
            for (uint8 k = 0; k < i; k++) {
                arr[k] = FHE.select(isJ[k], valI, arr[k]);
            }
            arr[i] = valJ;
        }

        for (uint8 k = 0; k < CHAMBER_SIZE; k++) {
            m.chalices[k] = arr[k];
            FHE.allowThis(m.chalices[k]);
        }

        _grantItemsForReload(m, matchId);

        emit ChamberReloaded(matchId, m.reloadCount, venomCount, CHAMBER_SIZE - venomCount);
        emit ItemsGranted(matchId, m.reloadCount, m.inv1, m.inv2);
    }

    function _grantItemsForReload(Match storage m, uint256 matchId) internal {
        uint256 seed = uint256(
            keccak256(abi.encodePacked(block.prevrandao, block.timestamp, matchId, m.reloadCount, m.player1, m.player2))
        );

        // Guarantee player1 at least 1 Oracle's Eye on Reload 1 so private FHE.allow peeking
        // can always be experienced immediately on the opening round.
        if (m.reloadCount == 1) {
            _addItem(m.inv1, 0);
            _addItem(m.inv1, uint8(seed & 3));
        } else {
            _addItem(m.inv1, uint8(seed & 3));
            _addItem(m.inv1, uint8((seed >> 4) & 3));
        }

        if (m.mode == Mode.SOLO) {
            // The blind Oracle Bot only spends Blood Oath (2) and Antidote (3);
            // never fill its bag with items it cannot use.
            _addItem(m.inv2, uint8(2 + ((seed >> 8) & 1)));
            _addItem(m.inv2, uint8(2 + ((seed >> 9) & 1)));
        } else {
            _addItem(m.inv2, uint8((seed >> 8) & 3));
            _addItem(m.inv2, uint8((seed >> 12) & 3));
        }
    }

    function _addItem(Inventory storage inv, uint8 preferredType) internal {
        uint8 total = inv.oraclesEye + inv.shatter + inv.bloodOath + inv.antidote;
        if (total >= MAX_TOTAL_ITEMS) return;

        for (uint8 offset = 0; offset < 4; offset++) {
            uint8 t = (preferredType + offset) & 3;
            if (t == 0 && inv.oraclesEye < MAX_PER_ITEM) {
                inv.oraclesEye++;
                return;
            }
            if (t == 1 && inv.shatter < MAX_PER_ITEM) {
                inv.shatter++;
                return;
            }
            if (t == 2 && inv.bloodOath < MAX_PER_ITEM) {
                inv.bloodOath++;
                return;
            }
            if (t == 3 && inv.antidote < MAX_PER_ITEM) {
                inv.antidote++;
                return;
            }
        }
    }

    /// @dev Executes the Solo Oracle Bot's turn strictly using public odds — never peeks ciphertext.
    function _executeOracleTurn(uint256 matchId) internal {
        Match storage m = _matches[matchId];

        if (m.hp2 < MAX_HP && m.inv2.antidote > 0) {
            m.inv2.antidote--;
            m.hp2++;
            emit AntidoteUsed(matchId, address(0), m.hp2);
        }

        uint8 totalLeft = CHAMBER_SIZE - m.cursor;
        bool targetSelf;

        if (m.remainingVenom == 0) {
            targetSelf = true;
        } else if (uint16(m.remainingVenom) * 2 >= uint16(totalLeft)) {
            targetSelf = false;
            if (
                !m.doubleDamageActive &&
                m.inv2.bloodOath > 0 &&
                (m.remainingVenom == totalLeft || uint16(m.remainingVenom) * 3 >= uint16(totalLeft) * 2)
            ) {
                m.inv2.bloodOath--;
                m.doubleDamageActive = true;
                emit BloodOathActivated(matchId, address(0));
            }
        } else {
            targetSelf = true;
        }

        m.phase = MatchPhase.AWAITING_REVEAL;
        m.pendingAction = PendingAction.DRINK;
        m.pendingActor = address(0);
        m.pendingTargetSelf = targetSelf;
        m.lastActionAt = uint64(block.timestamp);

        ebool target = m.chalices[m.cursor];
        FHE.makePubliclyDecryptable(target);

        emit RevealRequested(
            matchId,
            m.reloadCount,
            m.cursor,
            PendingAction.DRINK,
            address(0),
            targetSelf,
            FHE.toBytes32(target)
        );
    }

    function _requireMatch(uint256 matchId) internal view returns (Match storage m) {
        m = _matches[matchId];
        if (m.player1 == address(0)) revert MatchNotFound();
    }

    function _requireActiveActor(uint256 matchId) internal view returns (Match storage m) {
        m = _requireMatch(matchId);
        if (m.phase != MatchPhase.ACTIVE) revert InvalidPhase();
        if (msg.sender != m.activeActor) revert NotActiveActor();
    }
}
