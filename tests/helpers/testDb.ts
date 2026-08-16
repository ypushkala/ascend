import { MongoMemoryReplSet } from "mongodb-memory-server";
import mongoose from "mongoose";

let mongoReplSet: MongoMemoryReplSet | undefined;

/**
 * A single-node replica set, not a standalone instance: DonationState,
 * VolunteerState, and AuditLog writes are wrapped in a MongoDB transaction
 * (see src/services/eventProcessingService.ts), and transactions require a
 * replica set even with one member.
 */
export async function connectTestDb(): Promise<void> {
  mongoReplSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(mongoReplSet.getUri());
}

export async function disconnectTestDb(): Promise<void> {
  await mongoose.disconnect();
  if (mongoReplSet) {
    await mongoReplSet.stop();
    mongoReplSet = undefined;
  }
}
