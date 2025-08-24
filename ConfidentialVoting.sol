// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "fhevm/lib/TFHE.sol";
import "fhevm/gateway/GatewayCaller.sol";

/**
 * @title ConfidentialVoting
 * @dev A confidential voting system using Fully Homomorphic Encryption (FHE)
 * Enables private vote casting while maintaining public verifiability of results
 */
contract ConfidentialVoting is GatewayCaller {

    // Encrypted vote tallies
    struct Proposal {
        uint256 id;
        string description;
        uint256 startTime;
        uint256 endTime;
        euint32 votesFor;      // Encrypted count of YES votes
        euint32 votesAgainst;  // Encrypted count of NO votes
        uint32 revealedFor;    // Decrypted final tally (revealed after voting ends)
        uint32 revealedAgainst;
        bool isRevealed;
        bool exists;
        address proposer;
    }

    // Voter eligibility token (simplified - could be linked to actual ERC20)
    mapping(address => bool) public eligibleVoters;
    mapping(uint256 => mapping(address => bool)) public hasVoted;

    mapping(uint256 => Proposal) public proposals;
    uint256 public proposalCount;

    address public admin;

    event ProposalCreated(uint256 indexed proposalId, string description, address proposer);
    event VoteCast(uint256 indexed proposalId, address indexed voter);
    event VotesRevealed(uint256 indexed proposalId, uint32 votesFor, uint32 votesAgainst);

    modifier onlyAdmin() {
        require(msg.sender == admin, "Only admin can perform this action");
        _;
    }

    modifier onlyEligibleVoter() {
        require(eligibleVoters[msg.sender], "Not eligible to vote");
        _;
    }

    modifier proposalExists(uint256 proposalId) {
        require(proposals[proposalId].exists, "Proposal does not exist");
        _;
    }

    modifier votingActive(uint256 proposalId) {
        require(
            block.timestamp >= proposals[proposalId].startTime && 
            block.timestamp <= proposals[proposalId].endTime,
            "Voting period not active"
        );
        _;
    }

    modifier votingEnded(uint256 proposalId) {
        require(block.timestamp > proposals[proposalId].endTime, "Voting still active");
        _;
    }

    constructor() {
        admin = msg.sender;
        eligibleVoters[msg.sender] = true; // Admin is automatically eligible
    }

    /**
     * @dev Add eligible voters (simplified access control)
     */
    function addEligibleVoter(address voter) external onlyAdmin {
        eligibleVoters[voter] = true;
    }

    function removeEligibleVoter(address voter) external onlyAdmin {
        eligibleVoters[voter] = false;
    }

    /**
     * @dev Create a new proposal
     */
    function createProposal(
        string memory description,
        uint256 votingDuration
    ) external onlyEligibleVoter returns (uint256) {
        uint256 proposalId = proposalCount++;

        proposals[proposalId] = Proposal({
            id: proposalId,
            description: description,
            startTime: block.timestamp,
            endTime: block.timestamp + votingDuration,
            votesFor: TFHE.asEuint32(0),      // Initialize encrypted zero
            votesAgainst: TFHE.asEuint32(0),  // Initialize encrypted zero
            revealedFor: 0,
            revealedAgainst: 0,
            isRevealed: false,
            exists: true,
            proposer: msg.sender
        });

        // Allow contract to manipulate encrypted vote counts
        TFHE.allow(proposals[proposalId].votesFor, address(this));
        TFHE.allow(proposals[proposalId].votesAgainst, address(this));

        emit ProposalCreated(proposalId, description, msg.sender);
        return proposalId;
    }

    /**
     * @dev Cast an encrypted vote on a proposal
     * @param proposalId The proposal to vote on
     * @param encryptedVote Encrypted vote (0 = NO, 1 = YES)
     * @param inputProof ZK proof for encrypted input validation
     */
    function castVote(
        uint256 proposalId,
        bytes calldata encryptedVote,
        bytes calldata inputProof
    ) external 
        onlyEligibleVoter 
        proposalExists(proposalId) 
        votingActive(proposalId) 
    {
        require(!hasVoted[proposalId][msg.sender], "Already voted on this proposal");

        // Verify and decrypt the vote input (should be 0 or 1)
        euint32 vote = TFHE.asEuint32(encryptedVote, inputProof);

        // Ensure vote is binary (0 or 1)
        ebool isValidVote = TFHE.le(vote, TFHE.asEuint32(1));
        require(TFHE.decrypt(isValidVote), "Invalid vote: must be 0 or 1");

        // Update encrypted tallies using conditional addition
        // If vote == 1, add to votesFor; if vote == 0, add to votesAgainst
        ebool isYesVote = TFHE.eq(vote, TFHE.asEuint32(1));

        // Conditionally increment vote counts
        proposals[proposalId].votesFor = TFHE.add(
            proposals[proposalId].votesFor,
            TFHE.cmux(isYesVote, TFHE.asEuint32(1), TFHE.asEuint32(0))
        );

        proposals[proposalId].votesAgainst = TFHE.add(
            proposals[proposalId].votesAgainst,
            TFHE.cmux(isYesVote, TFHE.asEuint32(0), TFHE.asEuint32(1))
        );

        // Allow contract to manipulate updated encrypted tallies
        TFHE.allow(proposals[proposalId].votesFor, address(this));
        TFHE.allow(proposals[proposalId].votesAgainst, address(this));

        hasVoted[proposalId][msg.sender] = true;

        emit VoteCast(proposalId, msg.sender);
    }

    /**
     * @dev Request decryption of vote tallies after voting ends
     */
    function revealResults(uint256 proposalId) 
        external 
        proposalExists(proposalId) 
        votingEnded(proposalId) 
    {
        require(!proposals[proposalId].isRevealed, "Results already revealed");

        // Prepare encrypted tallies for decryption
        uint256[] memory cts = new uint256[](2);
        cts[0] = Gateway.toUint256(proposals[proposalId].votesFor);
        cts[1] = Gateway.toUint256(proposals[proposalId].votesAgainst);

        // Request asynchronous decryption
        uint256 requestId = Gateway.requestDecryption(
            cts,
            this.revealCallback.selector,
            0,
            block.timestamp + 100,
            false
        );

        // Store proposal ID for callback
        addParamsUint256(requestId, proposalId);
    }

    /**
     * @dev Callback function executed when votes are decrypted
     */
    function revealCallback(
        uint256 requestId,
        uint32 decryptedVotesFor,
        uint32 decryptedVotesAgainst
    ) public onlyGateway {
        uint256[] memory params = getParamsUint256(requestId);
        uint256 proposalId = params[0];

        proposals[proposalId].revealedFor = decryptedVotesFor;
        proposals[proposalId].revealedAgainst = decryptedVotesAgainst;
        proposals[proposalId].isRevealed = true;

        emit VotesRevealed(proposalId, decryptedVotesFor, decryptedVotesAgainst);
    }

    /**
     * @dev Get proposal details
     */
    function getProposal(uint256 proposalId) external view returns (
        uint256 id,
        string memory description,
        uint256 startTime,
        uint256 endTime,
        uint32 revealedFor,
        uint32 revealedAgainst,
        bool isRevealed,
        address proposer
    ) {
        Proposal memory prop = proposals[proposalId];
        return (
            prop.id,
            prop.description,
            prop.startTime,
            prop.endTime,
            prop.revealedFor,
            prop.revealedAgainst,
            prop.isRevealed,
            prop.proposer
        );
    }

    /**
     * @dev Check if voting is active for a proposal
     */
    function isVotingActive(uint256 proposalId) external view returns (bool) {
        if (!proposals[proposalId].exists) return false;
        return block.timestamp >= proposals[proposalId].startTime && 
               block.timestamp <= proposals[proposalId].endTime;
    }

    /**
     * @dev Get total number of proposals
     */
    function getProposalCount() external view returns (uint256) {
        return proposalCount;
    }
}