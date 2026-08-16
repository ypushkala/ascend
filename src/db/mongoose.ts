import mongoose from "mongoose";
import { env } from "../config/env";

export async function connectDatabase(uri: string = env.mongoUri): Promise<typeof mongoose> {
  mongoose.set("strictQuery", true);
  return mongoose.connect(uri);
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
}
