import { useEffect, useState } from "react";
import { ethers } from "ethers";
import axios from "axios";
import contractAddress from "./contract-address.json";
import contractABI from "./contract-abi.json";

const API = import.meta.env.VITE_BACKEND_URL || "http://localhost:4000";
const shorten = (value = "") => value ? `${value.slice(0, 6)}…${value.slice(-4)}` : "Not connected";
const readableError = (error) => error?.shortMessage || error?.info?.error?.message || error?.response?.data?.error || error?.message || "Something went wrong.";

function App() {
  const [page, setPage] = useState("home");
  const [wallet, setWallet] = useState("");
  const [election, setElection] = useState(null);
  const [candidates, setCandidates] = useState([]);
  const [voters, setVoters] = useState([]);
  const [selected, setSelected] = useState(null);
  const [hasVoted, setHasVoted] = useState(false);
  const [verified, setVerified] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [authMode, setAuthMode] = useState("register");
  const [authForm, setAuthForm] = useState({ fullName: "", matricNumber: "", email: "", password: "" });
  const [candidateForm, setCandidateForm] = useState({ name: "", position: "" });

  useEffect(() => {
    refresh();
    if (!window.ethereum) return undefined;
    const accountsChanged = (accounts) => { setWallet(accounts[0] || ""); if (accounts[0]) refresh(); };
    window.ethereum.on("accountsChanged", accountsChanged);
    return () => window.ethereum.removeListener("accountsChanged", accountsChanged);
  }, []);

  async function provider() {
    if (!window.ethereum) throw new Error("MetaMask is required to use this application.");
    return new ethers.BrowserProvider(window.ethereum);
  }

  async function contract(write = false) {
    const browserProvider = await provider();
    if (!write) return new ethers.Contract(contractAddress.address, contractABI, browserProvider);
    await browserProvider.send("eth_requestAccounts", []);
    return new ethers.Contract(contractAddress.address, contractABI, await browserProvider.getSigner());
  }

  async function refresh() {
    try {
      const [electionResponse, candidatesResponse] = await Promise.all([axios.get(`${API}/api/election`), axios.get(`${API}/api/candidates`)]);
      setElection(electionResponse.data);
      setCandidates(candidatesResponse.data);
      if (window.ethereum) {
        const accounts = await window.ethereum.request({ method: "eth_accounts" });
        if (accounts[0]) { setWallet(accounts[0]); await refreshWallet(accounts[0], electionResponse.data); }
      }
    } catch (err) { setError("Cannot reach the backend. Start the Hardhat node and backend API."); }
  }

  async function refreshWallet(address, electionData = election) {
    try {
      const voting = await contract();
      const [voted, eligible] = await Promise.all([voting.hasVoted(address), voting.eligibleVoters(address)]);
      setHasVoted(voted);
      setVerified(eligible);
      setIsAdmin(Boolean(electionData?.owner && address.toLowerCase() === electionData.owner.toLowerCase()));
    } catch (_) { /* wallet may be on a different network */ }
  }

  async function connectWallet() {
    try {
      setError("");
      const accounts = await window.ethereum.request({ method: "eth_requestAccounts" });
      setWallet(accounts[0]);
      await refreshWallet(accounts[0]);
      setNotice("Wallet connected.");
    } catch (err) { setError(readableError(err)); }
  }

  async function submitAuth(event) {
    event.preventDefault();
    setBusy(true); setError("");
    try {
      if (authMode === "register") {
        if (!wallet) throw new Error("Connect MetaMask first so your wallet can be registered.");
        const response = await axios.post(`${API}/api/voters/register`, { ...authForm, walletAddress: wallet });
        setNotice(response.data.message);
      } else {
        const response = await axios.post(`${API}/api/voters/login`, { email: authForm.email, password: authForm.password });
        setNotice(`${response.data.message} ${response.data.voter.verified ? "Your wallet is verified." : "Your wallet is awaiting verification."}`);
      }
      setAuthForm({ fullName: "", matricNumber: "", email: "", password: "" });
    } catch (err) { setError(readableError(err)); }
    finally { setBusy(false); }
  }

  async function castVote() {
    if (selected === null) return setError("Select a candidate first.");
    setBusy(true); setError(""); setNotice("Confirm the transaction in MetaMask.");
    try {
      const tx = await (await contract(true)).vote(selected);
      await tx.wait();
      setNotice("Vote recorded on the blockchain.");
      await refresh();
    } catch (err) { setError(readableError(err)); }
    finally { setBusy(false); }
  }

  async function adminTransaction(action, success) {
    setBusy(true); setError("");
    try {
      const tx = await action(await contract(true));
      await tx.wait();
      setNotice(success);
      await refresh();
    } catch (err) { setError(readableError(err)); }
    finally { setBusy(false); }
  }

  async function addCandidate(event) {
    event.preventDefault();
    await adminTransaction((voting) => voting.addCandidate(candidateForm.name, candidateForm.position), "Candidate added.");
    setCandidateForm({ name: "", position: "" });
  }

  async function verifyVoter(voter) {
    setBusy(true); setError("");
    try {
      const tx = await (await contract(true)).setVoterEligibility(voter.walletAddress, true);
      await tx.wait();
      await axios.patch(`${API}/api/voters/${voter.id}/verification`, { verified: true });
      setNotice(`${voter.fullName} is verified and eligible to vote.`);
      const response = await axios.get(`${API}/api/voters`); setVoters(response.data);
      await refresh();
    } catch (err) { setError(readableError(err)); }
    finally { setBusy(false); }
  }

  async function openAdmin() {
    setPage("admin");
    try { const response = await axios.get(`${API}/api/voters`); setVoters(response.data); } catch (_) { setError("Unable to load voter records."); }
  }

  const canVote = wallet && election?.electionOpen && verified && !hasVoted && selected !== null && !busy;
  const totalVotes = candidates.reduce((sum, candidate) => sum + candidate.votes, 0);

  return <div className="app-shell">
    <header className="topbar">
      <button className="brand" onClick={() => setPage("home")}>SUG<span>Vote</span></button>
      <nav>{["home", "register", "vote", "results"].map((item) => <button key={item} className={page === item ? "nav-active" : ""} onClick={() => setPage(item)}>{item === "register" ? "Register / Login" : item}</button>)}{isAdmin && <button className={page === "admin" ? "nav-active" : ""} onClick={openAdmin}>Admin</button>}</nav>
      <button className="wallet-button" onClick={connectWallet}>{shorten(wallet)}</button>
    </header>

    {(notice || error) && <div className={`flash ${error ? "flash-error" : ""}`}>{error || notice}<button onClick={() => { setNotice(""); setError(""); }}>×</button></div>}

    {page === "home" && <main className="hero">
      <div><p className="eyebrow">GATEWAY ICT POLYTECHNIC, SAAPADE</p><h1>Secure student elections, <em>verified on-chain.</em></h1><p className="hero-copy">A transparent Student Union voting platform. Register your wallet, get verified by an electoral officer, and cast one immutable vote.</p><div className="hero-actions"><button className="primary" onClick={() => setPage("register")}>Register to vote</button><button className="secondary" onClick={() => setPage("results")}>View results</button></div></div>
      <aside className="election-card"><span className={`status-dot ${election?.electionOpen ? "open" : "closed"}`}>{election?.electionOpen ? "Voting is open" : "Voting is closed"}</span><h2>{election?.title || "Loading election…"}</h2><dl><div><dt>Eligible voters</dt><dd>{election?.voterCount ?? "—"}</dd></div><div><dt>Candidates</dt><dd>{election?.candidateCount ?? "—"}</dd></div><div><dt>Votes recorded</dt><dd>{totalVotes}</dd></div></dl></aside>
    </main>}

    {page === "register" && <main className="content narrow"><p className="eyebrow">VOTER PORTAL</p><h1>{authMode === "register" ? "Create your voter profile" : "Welcome back"}</h1><p className="muted">{authMode === "register" ? "Your details are stored by the election office; your vote stays on the blockchain." : "Log in to check your voter registration status."}</p><div className="auth-tabs"><button className={authMode === "register" ? "tab-active" : ""} onClick={() => setAuthMode("register")}>Register</button><button className={authMode === "login" ? "tab-active" : ""} onClick={() => setAuthMode("login")}>Login</button></div><form className="form-card" onSubmit={submitAuth}>{authMode === "register" && <><label>Full name<input required value={authForm.fullName} onChange={(e) => setAuthForm({ ...authForm, fullName: e.target.value })} /></label><label>Matric number<input required value={authForm.matricNumber} onChange={(e) => setAuthForm({ ...authForm, matricNumber: e.target.value })} /></label></>}<label>Email address<input required type="email" value={authForm.email} onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })} /></label><label>Password<input required minLength="6" type="password" value={authForm.password} onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })} /></label>{authMode === "register" && <p className="wallet-note">Registered wallet: <strong>{shorten(wallet)}</strong></p>}<button className="primary full" disabled={busy}>{busy ? "Please wait…" : authMode === "register" ? "Submit registration" : "Log in"}</button></form></main>}

    {page === "vote" && <main className="content"><div className="page-heading"><div><p className="eyebrow">VOTING DASHBOARD</p><h1>Choose your representative</h1><p className="muted">One verified wallet can cast one vote.</p></div><span className={`status-dot ${election?.electionOpen ? "open" : "closed"}`}>{election?.electionOpen ? "Election open" : "Election closed"}</span></div><div className="eligibility">{!wallet ? "Connect MetaMask to begin." : !verified ? "Your wallet is awaiting administrator verification." : hasVoted ? "Your vote has been recorded." : "You are verified and eligible to vote."}</div><div className="candidate-grid">{candidates.map((candidate) => <button className={`candidate-card ${selected === candidate.id ? "selected" : ""}`} key={candidate.id} onClick={() => setSelected(candidate.id)} disabled={!election?.electionOpen || hasVoted}><span className="candidate-initial">{candidate.name[0]}</span><span><strong>{candidate.name}</strong><small>{candidate.position}</small></span><span className="radio" /></button>)}</div><button className="primary vote-button" onClick={castVote} disabled={!canVote}>{busy ? "Submitting vote…" : "Cast secure vote"}</button></main>}

    {page === "results" && <main className="content"><p className="eyebrow">ELECTION RESULTS</p><h1>{election?.electionOpen ? "Live vote count" : "Final election results"}</h1><p className="muted">Every count is read directly from the deployed smart contract.</p><div className="results-list">{[...candidates].sort((a, b) => b.votes - a.votes).map((candidate, index) => <div className="result-row" key={candidate.id}><b>#{index + 1}</b><div><strong>{candidate.name}</strong><small>{candidate.position}</small><div className="bar"><i style={{ width: `${totalVotes ? (candidate.votes / totalVotes) * 100 : 0}%` }} /></div></div><strong>{candidate.votes} <small>votes</small></strong></div>)}</div></main>}

    {page === "admin" && <main className="content">{!isAdmin ? <div className="form-card"><h2>Administrator access required</h2><p>Connect the wallet that deployed this election contract to manage the election.</p></div> : <><div className="page-heading"><div><p className="eyebrow">ADMINISTRATOR DASHBOARD</p><h1>Manage election operations</h1></div><button className={election?.electionOpen ? "danger" : "primary"} disabled={busy} onClick={() => adminTransaction((voting) => election?.electionOpen ? voting.closeElection() : voting.openElection(), election?.electionOpen ? "Election closed. Results are now final." : "Election opened for verified voters.")}>{election?.electionOpen ? "Close election" : "Open election"}</button></div><section className="admin-grid"><form className="form-card" onSubmit={addCandidate}><h2>Add candidate</h2><label>Candidate name<input required value={candidateForm.name} onChange={(e) => setCandidateForm({ ...candidateForm, name: e.target.value })} /></label><label>Position<input required value={candidateForm.position} onChange={(e) => setCandidateForm({ ...candidateForm, position: e.target.value })} /></label><button className="secondary full" disabled={busy || election?.electionOpen}>Add candidate</button></form><div className="form-card"><h2>Election summary</h2><p><strong>{election?.voterCount ?? 0}</strong> verified wallets</p><p><strong>{candidates.length}</strong> candidates</p><p><strong>{totalVotes}</strong> votes on-chain</p></div></section><section className="voters"><h2>Voter verification</h2>{voters.length ? voters.map((voter) => <div className="voter-row" key={voter.id}><div><strong>{voter.fullName}</strong><small>{voter.matricNumber} · {shorten(voter.walletAddress)}</small></div>{voter.verified ? <span className="verified">Verified</span> : <button className="secondary" disabled={busy} onClick={() => verifyVoter(voter)}>Verify wallet</button>}</div>) : <p className="muted">No voter registrations yet.</p>}</section></>}</main>}
  </div>;
}

export default App;
