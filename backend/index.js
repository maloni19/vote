const express = require("express");
const cors = require("cors");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { ethers } = require("ethers");
require("dotenv").config();

const app = express();
app.use(cors());
app.use(express.json());

const addressFile = path.join(__dirname, "contract-address.json");
const abiFile = path.join(__dirname, "contract-abi.json");
if (!fs.existsSync(addressFile) || !fs.existsSync(abiFile)) {
  console.error("Missing contract configuration. Deploy the contract first.");
  process.exit(1);
}

const { address: contractAddress } = require(addressFile);
const contractABI = require(abiFile);
const provider = new ethers.JsonRpcProvider(process.env.RPC_URL || "http://127.0.0.1:8545");
const contract = new ethers.Contract(contractAddress, contractABI, provider);

const dataDirectory = path.join(__dirname, "data");
const voterFile = path.join(dataDirectory, "voters.json");
fs.mkdirSync(dataDirectory, { recursive: true });
if (!fs.existsSync(voterFile)) fs.writeFileSync(voterFile, "[]");

function voters() { return JSON.parse(fs.readFileSync(voterFile, "utf8")); }
function saveVoters(list) { fs.writeFileSync(voterFile, JSON.stringify(list, null, 2)); }
function cleanVoter(voter) {
  const { passwordHash, ...safeVoter } = voter;
  return safeVoter;
}

app.get("/api/candidates", async (_req, res) => {
  try {
    const candidates = await contract.getCandidates();
    res.json(candidates.map((candidate, id) => ({
      id,
      name: candidate.name,
      position: candidate.position,
      votes: Number(candidate.votes)
    })));
  } catch (error) { res.status(500).json({ error: error.message }); }
});

app.get("/api/election", async (_req, res) => {
  try {
    const [network, owner, electionOpen, voterCount, candidateCount] = await Promise.all([
      provider.getNetwork(), contract.owner(), contract.electionOpen(), contract.voterCount(), contract.candidateCount()
    ]);
    res.json({
      title: "GAPOSA Student Union Election 2026",
      network: network.name,
      chainId: network.chainId.toString(),
      contractAddress,
      owner,
      electionOpen,
      voterCount: Number(voterCount),
      candidateCount: Number(candidateCount)
    });
  } catch (error) { res.status(500).json({ error: error.message }); }
});

app.get("/api/results", async (_req, res) => {
  try {
    const [electionOpen, candidates] = await Promise.all([contract.electionOpen(), contract.getCandidates()]);
    const results = candidates.map((candidate, id) => ({ id, name: candidate.name, position: candidate.position, votes: Number(candidate.votes) }));
    res.json({ published: !electionOpen, results: results.sort((a, b) => b.votes - a.votes) });
  } catch (error) { res.status(500).json({ error: error.message }); }
});

app.get("/api/voters", (_req, res) => res.json(voters().map(cleanVoter)));

app.post("/api/voters/register", (req, res) => {
  const { fullName, matricNumber, email, password, walletAddress } = req.body;
  if (![fullName, matricNumber, email, password, walletAddress].every(Boolean) || !ethers.isAddress(walletAddress)) {
    return res.status(400).json({ error: "Provide a name, matric number, email, password, and valid wallet address." });
  }
  const list = voters();
  if (list.some((v) => v.email.toLowerCase() === email.toLowerCase() || v.matricNumber === matricNumber || v.walletAddress.toLowerCase() === walletAddress.toLowerCase())) {
    return res.status(409).json({ error: "A voter with this email, matric number, or wallet already exists." });
  }
  const salt = crypto.randomBytes(16).toString("hex");
  const passwordHash = crypto.scryptSync(password, salt, 64).toString("hex");
  const voter = { id: crypto.randomUUID(), fullName, matricNumber, email, walletAddress, salt, passwordHash, verified: false, createdAt: new Date().toISOString() };
  list.push(voter);
  saveVoters(list);
  res.status(201).json({ voter: cleanVoter(voter), message: "Registration submitted. An administrator must verify your wallet before you can vote." });
});

app.post("/api/voters/login", (req, res) => {
  const { email, password } = req.body;
  const voter = voters().find((item) => item.email.toLowerCase() === String(email || "").toLowerCase());
  if (!voter || !password) return res.status(401).json({ error: "Invalid email or password." });
  const attemptedHash = crypto.scryptSync(password, voter.salt, 64).toString("hex");
  if (!crypto.timingSafeEqual(Buffer.from(attemptedHash, "hex"), Buffer.from(voter.passwordHash, "hex"))) {
    return res.status(401).json({ error: "Invalid email or password." });
  }
  res.json({ voter: cleanVoter(voter), message: "Login successful." });
});

app.patch("/api/voters/:id/verification", (req, res) => {
  const list = voters();
  const voter = list.find((item) => item.id === req.params.id);
  if (!voter) return res.status(404).json({ error: "Voter not found." });
  voter.verified = Boolean(req.body.verified);
  voter.verifiedAt = voter.verified ? new Date().toISOString() : null;
  saveVoters(list);
  res.json({ voter: cleanVoter(voter) });
});

app.get("/api/status", async (_req, res) => {
  try {
    const network = await provider.getNetwork();
    res.json({ network: network.name, chainId: network.chainId.toString(), contractAddress });
  } catch (error) { res.status(500).json({ error: error.message }); }
});

const port = process.env.PORT || 4000;
app.listen(port, () => console.log(`Backend running at http://localhost:${port}`));
