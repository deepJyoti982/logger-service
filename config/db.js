import { MongoClient } from 'mongodb';
import env from './env.js';

const client = new MongoClient(env.dbUrl);

export async function connectDB() {
  if (!client.isConnected?.()){
    await client.connect();
  }
  return client.db(env.dbName);
}