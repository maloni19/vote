// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

contract StudentVoting {
  struct Candidate {
    string name;
    string position;
    uint256 votes;
  }

  address public owner;
  bool public electionOpen;
  mapping(address => bool) public hasVoted;
  mapping(address => bool) public eligibleVoters;
  Candidate[] public candidates;
  uint256 public voterCount;

  event VoteCast(address indexed voter, uint256 indexed candidateId);
  event VoterEligibilityChanged(address indexed voter, bool eligible);
  event ElectionStatusChanged(bool isOpen);
  event CandidateAdded(uint256 indexed candidateId, string name, string position);

  modifier onlyOwner() {
    require(msg.sender == owner, "Only owner can call this function");
    _;
  }

  constructor(string[] memory names, string[] memory positions) {
    require(names.length > 0, "At least one candidate is required");
    require(names.length == positions.length, "Candidate data does not match");
    owner = msg.sender;
    for (uint256 i = 0; i < names.length; i++) {
      _addCandidate(names[i], positions[i]);
    }
  }

  function setVoterEligibility(address voter, bool eligible) external onlyOwner {
    require(voter != address(0), "Invalid voter address");
    if (eligible && !eligibleVoters[voter]) voterCount += 1;
    if (!eligible && eligibleVoters[voter]) voterCount -= 1;
    eligibleVoters[voter] = eligible;
    emit VoterEligibilityChanged(voter, eligible);
  }

  function vote(uint256 candidateId) external {
    require(electionOpen, "Election is not open");
    require(eligibleVoters[msg.sender], "Voter is not verified");
    require(!hasVoted[msg.sender], "Already voted");
    require(candidateId < candidates.length, "Invalid candidate");

    hasVoted[msg.sender] = true;
    candidates[candidateId].votes += 1;
    emit VoteCast(msg.sender, candidateId);
  }

  function getCandidates() external view returns (Candidate[] memory) {
    return candidates;
  }

  function candidateCount() external view returns (uint256) {
    return candidates.length;
  }

  function addCandidate(string memory name, string memory position) external onlyOwner {
    require(!electionOpen, "Cannot add candidates while election is open");
    _addCandidate(name, position);
  }

  function openElection() external onlyOwner {
    require(!electionOpen, "Election is already open");
    electionOpen = true;
    emit ElectionStatusChanged(true);
  }

  function closeElection() external onlyOwner {
    require(electionOpen, "Election is already closed");
    electionOpen = false;
    emit ElectionStatusChanged(false);
  }

  function _addCandidate(string memory name, string memory position) internal {
    require(bytes(name).length > 0, "Candidate name is required");
    require(bytes(position).length > 0, "Candidate position is required");
    candidates.push(Candidate({ name: name, position: position, votes: 0 }));
    emit CandidateAdded(candidates.length - 1, name, position);
  }
}
