import { ethers } from "hardhat";

async function main() {
  const [admin, voter1, voter2, voter3] = await ethers.getSigners();
  const contractAddress = process.env.CONTRACT_ADDRESS;

  if (!contractAddress) {
    console.error("Set CONTRACT_ADDRESS env var first");
    process.exit(1);
  }

  const voting = await ethers.getContractAt("VotingSystem", contractAddress);

  // Create a demo election: starts now, ends in 1 hour
  const now = Math.floor(Date.now() / 1000);
  const electionId = 1001n;
  const startTime = now;
  const endTime = now + 3600;
  const candidateCount = 3;

  console.log("Creating demo election...");
  const tx1 = await voting.createElection(
    electionId,
    startTime,
    endTime,
    candidateCount
  );
  await tx1.wait();
  console.log("Election created:", electionId.toString());

  // Set eligibility for voters
  console.log("Setting eligible voters...");
  const tx2 = await voting.setEligibleVoters(
    electionId,
    [voter1.address, voter2.address, voter3.address],
    true
  );
  await tx2.wait();
  console.log(
    "Eligible voters set:",
    voter1.address,
    voter2.address,
    voter3.address
  );

  console.log("\nSeed complete! Election is active and ready for voting.");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
