import { expect } from "chai";
import { ethers } from "hardhat";
import { time } from "@nomicfoundation/hardhat-network-helpers";
import { VotingSystem } from "../typechain-types";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";

describe("VotingSystem", () => {
  let voting: VotingSystem;
  let admin: SignerWithAddress;
  let voter1: SignerWithAddress;
  let voter2: SignerWithAddress;
  let nonVoter: SignerWithAddress;

  const ELECTION_ID = 1n;
  let startTime: number;
  let endTime: number;
  const CANDIDATE_COUNT = 3;

  beforeEach(async () => {
    [admin, voter1, voter2, nonVoter] = await ethers.getSigners();

    const VotingFactory = await ethers.getContractFactory("VotingSystem");
    voting = await VotingFactory.deploy();
    await voting.waitForDeployment();

    const now = await time.latest();
    startTime = now + 60; // starts in 1 min
    endTime = now + 3600; // ends in 1 hour
  });

  describe("createElection", () => {
    it("should allow admin to create an election", async () => {
      await expect(
        voting.createElection(ELECTION_ID, startTime, endTime, CANDIDATE_COUNT)
      )
        .to.emit(voting, "ElectionCreated")
        .withArgs(ELECTION_ID, startTime, endTime, CANDIDATE_COUNT);

      const [s, e, c] = await voting.getElection(ELECTION_ID);
      expect(s).to.equal(startTime);
      expect(e).to.equal(endTime);
      expect(c).to.equal(CANDIDATE_COUNT);
    });

    it("should reject non-admin", async () => {
      await expect(
        voting
          .connect(voter1)
          .createElection(ELECTION_ID, startTime, endTime, CANDIDATE_COUNT)
      ).to.be.reverted;
    });

    it("should reject duplicate election id", async () => {
      await voting.createElection(
        ELECTION_ID,
        startTime,
        endTime,
        CANDIDATE_COUNT
      );
      await expect(
        voting.createElection(ELECTION_ID, startTime, endTime, CANDIDATE_COUNT)
      ).to.be.revertedWith("Election already exists");
    });

    it("should reject end <= start", async () => {
      await expect(
        voting.createElection(ELECTION_ID, endTime, startTime, CANDIDATE_COUNT)
      ).to.be.revertedWith("End must be after start");
    });

    it("should reject candidateCount <= 1", async () => {
      await expect(
        voting.createElection(ELECTION_ID, startTime, endTime, 1)
      ).to.be.revertedWith("Need at least 2 candidates");
    });
  });

  describe("setEligibleVoters", () => {
    beforeEach(async () => {
      await voting.createElection(
        ELECTION_ID,
        startTime,
        endTime,
        CANDIDATE_COUNT
      );
    });

    it("should set voters as eligible", async () => {
      await voting.setEligibleVoters(
        ELECTION_ID,
        [voter1.address, voter2.address],
        true
      );
      expect(await voting.isEligible(ELECTION_ID, voter1.address)).to.be.true;
      expect(await voting.isEligible(ELECTION_ID, voter2.address)).to.be.true;
    });

    it("should toggle eligibility off", async () => {
      await voting.setEligibleVoters(ELECTION_ID, [voter1.address], true);
      await voting.setEligibleVoters(ELECTION_ID, [voter1.address], false);
      expect(await voting.isEligible(ELECTION_ID, voter1.address)).to.be.false;
    });

    it("should reject non-admin", async () => {
      await expect(
        voting
          .connect(voter1)
          .setEligibleVoters(ELECTION_ID, [voter1.address], true)
      ).to.be.reverted;
    });
  });

  describe("vote", () => {
    beforeEach(async () => {
      await voting.createElection(
        ELECTION_ID,
        startTime,
        endTime,
        CANDIDATE_COUNT
      );
      await voting.setEligibleVoters(
        ELECTION_ID,
        [voter1.address, voter2.address],
        true
      );
    });

    it("should not allow voting before start", async () => {
      await expect(
        voting.connect(voter1).vote(ELECTION_ID, 0)
      ).to.be.revertedWith("Election has not started");
    });

    it("should allow eligible voter to vote during window", async () => {
      await time.increaseTo(startTime);

      await expect(voting.connect(voter1).vote(ELECTION_ID, 0))
        .to.emit(voting, "VoteCast")
        .withArgs(ELECTION_ID, voter1.address, 0);

      expect(await voting.getVotes(ELECTION_ID, 0)).to.equal(1);
      expect(await voting.hasVoted(ELECTION_ID, voter1.address)).to.be.true;
    });

    it("should not allow voting after end", async () => {
      await time.increaseTo(endTime + 1);
      await expect(
        voting.connect(voter1).vote(ELECTION_ID, 0)
      ).to.be.revertedWith("Election has ended");
    });

    it("should not allow ineligible voter", async () => {
      await time.increaseTo(startTime);
      await expect(
        voting.connect(nonVoter).vote(ELECTION_ID, 0)
      ).to.be.revertedWith("Not eligible to vote");
    });

    it("should not allow double voting", async () => {
      await time.increaseTo(startTime);
      await voting.connect(voter1).vote(ELECTION_ID, 0);
      await expect(
        voting.connect(voter1).vote(ELECTION_ID, 1)
      ).to.be.revertedWith("Already voted");
    });

    it("should reject invalid candidateId", async () => {
      await time.increaseTo(startTime);
      await expect(
        voting.connect(voter1).vote(ELECTION_ID, CANDIDATE_COUNT)
      ).to.be.revertedWith("Invalid candidate");
    });

    it("should tally votes correctly across candidates", async () => {
      await time.increaseTo(startTime);

      await voting.connect(voter1).vote(ELECTION_ID, 0);
      await voting.connect(voter2).vote(ELECTION_ID, 2);

      const allVotes = await voting.getAllVotes(ELECTION_ID);
      expect(allVotes[0]).to.equal(1);
      expect(allVotes[1]).to.equal(0);
      expect(allVotes[2]).to.equal(1);
    });
  });

  describe("view functions", () => {
    it("should revert getElection for nonexistent election", async () => {
      await expect(voting.getElection(999)).to.be.revertedWith(
        "Election does not exist"
      );
    });

    it("should revert getVotes for nonexistent election", async () => {
      await expect(voting.getVotes(999, 0)).to.be.revertedWith(
        "Election does not exist"
      );
    });

    it("should revert getAllVotes for nonexistent election", async () => {
      await expect(voting.getAllVotes(999)).to.be.revertedWith(
        "Election does not exist"
      );
    });
  });
});
