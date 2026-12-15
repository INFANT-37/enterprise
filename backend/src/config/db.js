const mongoose = require('mongoose');

let memoryServer = null;
let isInMemory = false;

async function connectDB() {
  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/proflow';
  const mode = (process.env.USE_IN_MEMORY_DB || 'auto').toLowerCase();

  if (mode === 'true') {
    return startInMemoryMongo();
  }

  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: mode === 'auto' ? 2500 : 10000,
    });
    isInMemory = false;
    console.log(`MongoDB connected: ${mongoose.connection.host}`);
    return { uri, isInMemory: false };
  } catch (err) {
    if (mode === 'auto') {
      console.warn(`Local MongoDB unavailable (${err.message}). Starting embedded MongoDB instance...`);
      return startInMemoryMongo();
    }
    throw err;
  }
}

async function startInMemoryMongo() {
  const { MongoMemoryServer } = require('mongodb-memory-server');
  memoryServer = await MongoMemoryServer.create({
    instance: { dbName: 'proflow' },
  });
  const memUri = memoryServer.getUri();
  await mongoose.connect(memUri);
  isInMemory = true;
  console.log(`Embedded MongoDB started at ${memUri}`);
  return { uri: memUri, isInMemory: true };
}

async function disconnectDB() {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}

function getDBStatus() {
  return {
    readyState: mongoose.connection.readyState,
    isInMemory,
    name: mongoose.connection.name,
  };
}

module.exports = {
  connectDB,
  disconnectDB,
  getDBStatus,
};
