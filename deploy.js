const { ethers } = require("hardhat");

async function main() {
  console.log("Deploying ConfidentialVoting contract...");

  const ConfidentialVoting = await ethers.getContractFactory("ConfidentialVoting");
  const voting = await ConfidentialVoting.deploy();

  await voting.waitForDeployment();

  const address = await voting.getAddress();
  console.log(`ConfidentialVoting deployed to: ${address}`);

  // Add some initial eligible voters for demo
  const [deployer, voter1, voter2] = await ethers.getSigners();

  console.log("Adding eligible voters...");
  await voting.addEligibleVoter(voter1.address);
  await voting.addEligibleVoter(voter2.address);

  console.log("Deployment complete!");
  console.log(`Contract address: ${address}`);
  console.log(`Admin: ${deployer.address}`);
  console.log(`Eligible voters: ${deployer.address}, ${voter1.address}, ${voter2.address}`);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });