import 'dotenv/config';
import { MongoClient } from 'mongodb';

const uri = process.env.DATABASE_URL || process.env.MONGO_URI || process.env.MONGODB_URI;
const client = new MongoClient(uri);

try {
  await client.connect();
  await client.db().admin().ping();
  console.log('Connected');
} catch (err) {
  console.error('Failed:', err.message);
} finally {
  await client.close();
}