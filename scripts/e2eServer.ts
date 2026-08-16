/* eslint-disable no-console */
import http from "http";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import mongoose from "mongoose";
import { createApp } from "../src/app";

/**
 * A long-running backend server backed by an in-memory MongoDB replica set,
 * for the frontend's Playwright end-to-end test. Not part of the automated
 * test/benchmark scripts — those start and stop their own instance per run.
 */
async function main(): Promise<void> {
  const replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(replSet.getUri());

  const app = createApp();
  const port = Number(process.env.PORT) || 3000;
  const server = http.createServer(app);

  await new Promise<void>((resolve) => server.listen(port, resolve));
  console.log(`E2E backend listening on http://localhost:${port}`);

  const shutdown = async (): Promise<void> => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await mongoose.disconnect();
    await replSet.stop();
    process.exit(0);
  };

  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
