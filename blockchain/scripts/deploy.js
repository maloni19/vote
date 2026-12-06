import hre from "hardhat";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function main() {
  const candidateNames = ["Adebayo Adekunle", "Chioma Okafor", "Ibrahim Musa", "Esther Williams"];
  const candidatePositions = ["SUG President", "SUG Vice President", "General Secretary", "Treasurer"];
  const StudentVoting = await hre.ethers.getContractFactory("StudentVoting");
  const voting = await StudentVoting.deploy(candidateNames, candidatePositions);

  await voting.waitForDeployment();
  console.log("StudentVoting deployed to:", voting.target);

  const addressPayload = {
    address: voting.target,
    chainId: (await hre.ethers.provider.getNetwork()).chainId.toString()
  };

  const frontendAddressFile = path.join(__dirname, "../../frontend/src/contract-address.json");
  const backendAddressFile = path.join(__dirname, "../../backend/contract-address.json");
  const artifact = await hre.artifacts.readArtifact("StudentVoting");
  const frontendAbiFile = path.join(__dirname, "../../frontend/src/contract-abi.json");
  const backendAbiFile = path.join(__dirname, "../../backend/contract-abi.json");

  fs.writeFileSync(frontendAddressFile, JSON.stringify(addressPayload, null, 2));
  fs.writeFileSync(backendAddressFile, JSON.stringify(addressPayload, null, 2));
  fs.writeFileSync(frontendAbiFile, JSON.stringify(artifact.abi, null, 2));
  fs.writeFileSync(backendAbiFile, JSON.stringify(artifact.abi, null, 2));

  console.log("Saved contract address and ABI to frontend and backend configurations.");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
