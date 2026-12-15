import mongoose from 'mongoose';
import { env } from './env.js';

const READY_STATE_MAP = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

export function getDatabaseStatus() {
  const readyState = mongoose.connection.readyState;
  const configured = Boolean(env.MONGO_URI);

  return {
    configured,
    connected: readyState === 1,
    state: configured ? READY_STATE_MAP[readyState] ?? 'unknown' : 'unconfigured',
  };
}

export async function connectDatabase(uri = env.MONGO_URI) {
  if (!uri) {
    if (env.NODE_ENV !== 'test') {
      console.warn(
        '[DB] MONGO_URI is not set. Running without a MongoDB connection; configure server/.env to connect to MongoDB Atlas.'
      );
    }
    return null;
  }

  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  mongoose.set('strictQuery', true);

  const connection = await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 5000,
  });

  console.info(`[DB] Connected to MongoDB (${connection.connection.host})`);
  return connection.connection;
}

export async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    console.info('[DB] Disconnected from MongoDB');
  }
}
