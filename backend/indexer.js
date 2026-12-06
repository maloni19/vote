/*
  indexer.js
  - Connects to blockchain contract and MongoDB
  - Seeds candidates collection from contract.getCandidates()
  - Reindexes historical VoteCast events
  - Listens for new VoteCast events and updates DB in real time

  Usage:
    MONGODB_URI=mongodb://127.0.0.1:27017 node indexer.js
*/

const fs = require('fs');
const path = require('path');
const { ethers } = require('ethers');
const { connect } = require('./mongo');

const contractAddress = require(path.join(__dirname, 'contract-address.json')).address;
const contractABI = require(path.join(__dirname, 'contract-abi.json'));

const RPC = process.env.RPC_URL || 'http://127.0.0.1:8545';
const provider = new ethers.JsonRpcProvider(RPC);
const contract = new ethers.Contract(contractAddress, contractABI, provider);

async function seedCandidates(db) {
  const candidates = await contract.getCandidates();
  const docs = candidates.map((c, idx) => ({
    _id: idx,
    id: idx,
    name: c.name || (c[0] ? c[0] : `candidate-${idx}`),
    votes: Number(c.votes ?? (c[1] ? c[1] : 0)),
  }));

  const col = db.collection('candidates');
  const ops = docs.map(d => ({ replaceOne: { filter: { _id: d._id }, replacement: d, upsert: true } }));
  if (ops.length) await col.bulkWrite(ops);
  console.log(`Seeded ${docs.length} candidates`);
}

async function reindexEvents(db) {
  const votesCol = db.collection('votes');
  // Get last processed block if any
  const metaCol = db.collection('meta');
  const meta = await metaCol.findOne({ _id: 'indexer' }) || { _id: 'indexer', lastBlock: 0 };
  const fromBlock = 0; // for simplicity reindex all events; change to meta.lastBlock+1 to incremental
  const toBlock = await provider.getBlockNumber();

  console.log(`Reindexing events from block ${fromBlock} to ${toBlock}`);
  const filter = contract.filters.VoteCast();
  const events = await contract.queryFilter(filter, fromBlock, toBlock);

  if (events.length) {
    const ops = events.map(ev => {
      const { args, blockNumber, transactionHash } = ev;
      const voter = args[0];
      const candidateId = Number(args[1]);
      return {
        insertOne: {
          document: {
            voter,
            candidateId,
            txHash: transactionHash,
            blockNumber,
            timestamp: new Date(),
          }
        }
      };
    });

    await votesCol.bulkWrite(ops, { ordered: false });
    console.log(`Inserted ${events.length} historical vote events`);

    // update candidate counts based on votes collection aggregation
    const candidatesCol = db.collection('candidates');
    const agg = await votesCol.aggregate([
      { $group: { _id: "$candidateId", votes: { $sum: 1 } } }
    ]).toArray();

    for (const row of agg) {
      await candidatesCol.updateOne({ id: row._id }, { $set: { votes: row.votes } });
    }
  } else {
    console.log('No historical events found');
  }

  await db.collection('meta').updateOne({ _id: 'indexer' }, { $set: { lastBlock: toBlock } }, { upsert: true });
}

async function listenRealtime(db) {
  const votesCol = db.collection('votes');
  const candidatesCol = db.collection('candidates');

  contract.on('VoteCast', async (voter, candidateId, event) => {
    try {
      const doc = {
        voter,
        candidateId: Number(candidateId),
        txHash: event.transactionHash,
        blockNumber: event.blockNumber,
        timestamp: new Date(),
      };
      await votesCol.insertOne(doc);
      await candidatesCol.updateOne({ id: doc.candidateId }, { $inc: { votes: 1 } }, { upsert: true });
      console.log('Processed VoteCast event', doc);
    } catch (err) {
      console.error('Error processing VoteCast event', err);
    }
  });

  console.log('Listening for VoteCast events...');
}

async function main() {
  if (!contractAddress) {
    console.error('Contract address not found. Deploy contract first.');
    process.exit(1);
  }

  const { db } = await connect();
  await seedCandidates(db);
  await reindexEvents(db);
  await listenRealtime(db);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
