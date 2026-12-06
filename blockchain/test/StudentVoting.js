import { expect } from "chai";
import hre from "hardhat";

describe("StudentVoting", function () {
  async function deployVoting() {
    const [owner, voter] = await hre.ethers.getSigners();
    const Voting = await hre.ethers.getContractFactory("StudentVoting");
    const voting = await Voting.deploy(["Ada", "Tunde"], ["President", "Secretary"]);
    await voting.waitForDeployment();
    return { voting, owner, voter };
  }

  it("only accepts votes while the election is open and once per wallet", async function () {
    const { voting, voter } = await deployVoting();
    await expect(voting.connect(voter).vote(0)).to.be.revertedWith("Election is not open");

    await voting.setVoterEligibility(voter.address, true);
    await voting.openElection();
    await voting.connect(voter).vote(0);
    expect(await voting.hasVoted(voter.address)).to.equal(true);
    expect((await voting.getCandidates())[0].votes).to.equal(1n);
    await expect(voting.connect(voter).vote(1)).to.be.revertedWith("Already voted");
  });

  it("restricts election administration to the owner", async function () {
    const { voting, voter } = await deployVoting();
    await expect(voting.connect(voter).openElection()).to.be.revertedWith("Only owner can call this function");
    await voting.openElection();
    await expect(voting.addCandidate("Grace", "Treasurer")).to.be.revertedWith("Cannot add candidates while election is open");
  });
});
