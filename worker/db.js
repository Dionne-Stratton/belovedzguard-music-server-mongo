const { MongoClient, ObjectId } = require("mongodb");

/**
 * Per-request client: Workers isolates do not reliably reuse MongoDB pooled
 * sockets across requests the way a long-lived Node process does.
 */
async function getDb(uri) {
  if (!uri) {
    throw new Error("Missing MONGODB_URL");
  }

  const client = new MongoClient(uri, {
    maxPoolSize: 1,
    serverSelectionTimeoutMS: 8000,
    connectTimeoutMS: 8000,
  });
  await client.connect();
  const db = client.db();
  // Attach client so callers can close after the response is built.
  db.__client = client;
  return db;
}

async function withMongo(uri, fn) {
  const db = await getDb(uri);
  try {
    return await fn(db);
  } finally {
    try {
      await db.__client.close();
    } catch {
      /* ignore */
    }
  }
}

function toObjectId(id) {
  if (!id) return null;
  if (id instanceof ObjectId) return id;
  if (!ObjectId.isValid(String(id))) return null;
  return new ObjectId(String(id));
}

module.exports = { getDb, withMongo, toObjectId, ObjectId };
