// ABI for VotingSystem.sol — only the functions/events we need
export const VOTING_ABI = [
  "function createElection(uint256 electionId, uint64 startTime, uint64 endTime, uint32 candidateCount) external",
  "function setEligibleVoters(uint256 electionId, address[] voters, bool eligible) external",
  "function vote(uint256 electionId, uint32 candidateId) external",
  "function getElection(uint256 electionId) view returns (uint64 startTime, uint64 endTime, uint32 candidateCount)",
  "function getVotes(uint256 electionId, uint32 candidateId) view returns (uint256)",
  "function getAllVotes(uint256 electionId) view returns (uint256[])",
  "function hasVoted(uint256 electionId, address voter) view returns (bool)",
  "function isEligible(uint256 electionId, address voter) view returns (bool)",
  "event ElectionCreated(uint256 indexed electionId, uint64 startTime, uint64 endTime, uint32 candidateCount)",
  "event VoteCast(uint256 indexed electionId, address indexed voter, uint32 candidateId)",
] as const;
