// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/access/AccessControl.sol";

/// @title VotingSystem — on-chain election registry and vote tallying
/// @notice Admin creates elections with a time window and candidate count.
///         Only eligible voters (set by admin) may cast exactly one vote per election.
contract VotingSystem is AccessControl {
    bytes32 public constant ADMIN_ROLE = keccak256("ADMIN_ROLE");

    struct Election {
        uint64 startTime;
        uint64 endTime;
        bool exists;
        uint32 candidateCount;
    }

    // electionId => Election metadata
    mapping(uint256 => Election) public elections;

    // electionId => candidateId => vote count
    mapping(uint256 => mapping(uint32 => uint256)) public electionCandidateVotes;

    // electionId => voter => has voted
    mapping(uint256 => mapping(address => bool)) public hasVoted;

    // electionId => voter => is eligible
    mapping(uint256 => mapping(address => bool)) public isEligible;

    // ── Events ──────────────────────────────────────────────────────────
    event ElectionCreated(
        uint256 indexed electionId,
        uint64 startTime,
        uint64 endTime,
        uint32 candidateCount
    );

    event EligibleVoterSet(
        uint256 indexed electionId,
        address indexed voter,
        bool eligible
    );

    event VoteCast(
        uint256 indexed electionId,
        address indexed voter,
        uint32 candidateId
    );

    // ── Constructor ─────────────────────────────────────────────────────
    constructor() {
        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
        _grantRole(ADMIN_ROLE, msg.sender);
    }

    // ── Admin functions ─────────────────────────────────────────────────

    /// @notice Create a new election (must not already exist).
    function createElection(
        uint256 electionId,
        uint64 startTime,
        uint64 endTime,
        uint32 candidateCount
    ) external onlyRole(ADMIN_ROLE) {
        require(!elections[electionId].exists, "Election already exists");
        require(endTime > startTime, "End must be after start");
        require(candidateCount > 1, "Need at least 2 candidates");

        elections[electionId] = Election({
            startTime: startTime,
            endTime: endTime,
            exists: true,
            candidateCount: candidateCount
        });

        emit ElectionCreated(electionId, startTime, endTime, candidateCount);
    }

    /// @notice Bulk-set voter eligibility for an election.
    function setEligibleVoters(
        uint256 electionId,
        address[] calldata voters,
        bool eligible
    ) external onlyRole(ADMIN_ROLE) {
        require(elections[electionId].exists, "Election does not exist");

        for (uint256 i = 0; i < voters.length; i++) {
            isEligible[electionId][voters[i]] = eligible;
            emit EligibleVoterSet(electionId, voters[i], eligible);
        }
    }

    // ── Voter functions ─────────────────────────────────────────────────

    /// @notice Cast a vote for a candidate in an active election.
    function vote(uint256 electionId, uint32 candidateId) external {
        Election storage e = elections[electionId];
        require(e.exists, "Election does not exist");
        require(
            block.timestamp >= e.startTime,
            "Election has not started"
        );
        require(block.timestamp <= e.endTime, "Election has ended");
        require(
            isEligible[electionId][msg.sender],
            "Not eligible to vote"
        );
        require(!hasVoted[electionId][msg.sender], "Already voted");
        require(candidateId < e.candidateCount, "Invalid candidate");

        hasVoted[electionId][msg.sender] = true;
        electionCandidateVotes[electionId][candidateId] += 1;

        emit VoteCast(electionId, msg.sender, candidateId);
    }

    // ── View functions ──────────────────────────────────────────────────

    /// @notice Get election metadata.
    function getElection(uint256 electionId)
        external
        view
        returns (uint64 startTime, uint64 endTime, uint32 candidateCount)
    {
        Election storage e = elections[electionId];
        require(e.exists, "Election does not exist");
        return (e.startTime, e.endTime, e.candidateCount);
    }

    /// @notice Get vote count for a specific candidate.
    function getVotes(uint256 electionId, uint32 candidateId)
        external
        view
        returns (uint256)
    {
        require(elections[electionId].exists, "Election does not exist");
        require(
            candidateId < elections[electionId].candidateCount,
            "Invalid candidate"
        );
        return electionCandidateVotes[electionId][candidateId];
    }

    /// @notice Get all vote counts for an election.
    function getAllVotes(uint256 electionId)
        external
        view
        returns (uint256[] memory)
    {
        Election storage e = elections[electionId];
        require(e.exists, "Election does not exist");

        uint256[] memory votes = new uint256[](e.candidateCount);
        for (uint32 i = 0; i < e.candidateCount; i++) {
            votes[i] = electionCandidateVotes[electionId][i];
        }
        return votes;
    }
}
