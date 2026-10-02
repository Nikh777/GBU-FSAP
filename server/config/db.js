import mongoose from 'mongoose';
import { config } from './index.js';

let supportsTransactions = false;

export const connectDB = async () => {
  try {
    const conn = await mongoose.connect(config.mongoUri);
    console.log(`[MongoDB] Connected: ${conn.connection.host}/${conn.connection.name}`);

    // Check if MongoDB deployment supports replica set transactions
    try {
      const admin = conn.connection.db.admin();
      const status = await admin.command({ replSetGetStatus: 1 }).catch(() => null);
      supportsTransactions = !!status;
      console.log(`[MongoDB] Multi-document transactions supported: ${supportsTransactions}`);
    } catch {
      supportsTransactions = false;
      console.log(`[MongoDB] Running in standalone mode; atomic collection guarantees active.`);
    }

    // Ensure deprecated 1-subject-per-faculty index is removed to support up to 4 subjects
    try {
      const collections = await conn.connection.db.listCollections({ name: 'allocations' }).toArray();
      if (collections.length > 0) {
        const indexes = await conn.connection.db.collection('allocations').indexes();
        if (indexes.some((idx) => idx.name === 'facultyId_1_status_1')) {
          await conn.connection.db.collection('allocations').dropIndex('facultyId_1_status_1');
          console.log('[MongoDB] Dropped legacy single-allocation index: facultyId_1_status_1');
        }
      }
    } catch (dropErr) {
      console.warn('[MongoDB] Index migration notice:', dropErr.message);
    }

    return conn;
  } catch (error) {
    console.error(`[MongoDB Error] Failed to connect:`, error.message);
    process.exit(1);
  }
};

export const getTransactionSupport = () => supportsTransactions;
