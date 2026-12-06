# SUGVote — Blockchain Student Union Voting

A student-union election prototype built with a React frontend, Express API, Solidity smart contract, and Hardhat local blockchain.

## Included modules

- Voter registration and login
- MetaMask wallet connection
- Administrator voter verification on the blockchain
- Candidate management and election open/close controls
- One verified wallet, one immutable vote
- Live on-chain counts and a final results view

## Start the application

Open three CMD windows and keep the first and third windows running.

```cmd
cd /d C:\Users\Dell\Documents\SUGVOTE\gaposa-voting\blockchain
npm install
npm run node
```

```cmd
cd /d C:\Users\Dell\Documents\SUGVOTE\gaposa-voting\blockchain
npm run deploy
```

```cmd
cd /d C:\Users\Dell\Documents\SUGVOTE\gaposa-voting\backend
npm install
npm run dev
```

```cmd
cd /d C:\Users\Dell\Documents\SUGVOTE\gaposa-voting\frontend
npm install --legacy-peer-deps
npm run dev
```

Open the frontend address shown by Vite, normally `http://localhost:5173`.

## MetaMask local network

Add a custom network with these values:

- RPC URL: `http://127.0.0.1:8545`
- Chain ID: `31337`
- Currency symbol: `ETH`

Import a test private key printed by `npm run node`; it has test ETH only.

## Demonstration workflow

1. Connect a voter wallet and submit the registration form.
2. Connect MetaMask account `#0` from the Hardhat node output. This is the contract administrator after deployment.
3. Open **Admin**, select **Verify wallet** for the voter, then open the election.
4. Reconnect the voter wallet and cast the vote.
5. Close the election from the administrator account and open **Results**.

The backend stores registration records in `backend/data/voters.json` for the local demonstration. Production use requires protected administrator authentication, a managed database, HTTPS, and a public testnet or production blockchain deployment.
