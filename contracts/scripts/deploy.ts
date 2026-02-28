import { ethers } from "hardhat";

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log("Deploying VotingSystem with account:", deployer.address);

  const VotingFactory = await ethers.getContractFactory("VotingSystem");
  const voting = await VotingFactory.deploy();
  await voting.waitForDeployment();

  const address = await voting.getAddress();
  console.log("VotingSystem deployed to:", address);
  console.log(
    "\nSet this in your frontend .env:\n  NEXT_PUBLIC_CONTRACT_ADDRESS=" +
      address
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
