const { MongoClient } = require('mongodb');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017';
const MONGODB_DB = process.env.MONGODB_DB || 'gaposa_voting';

const client = new MongoClient(MONGODB_URI, {
  useNewUrlParser: true,
  useUnifiedTopology: true,
});

async function connect() {
  if (!client.isConnected && client.topology == null) {
    await client.connect();
  }
  const db = client.db(MONGODB_DB);
  return { client, db };
}

module.exports = { connect };
