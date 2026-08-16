const DEFAULT_CORS_ORIGINS = ["http://localhost:5173"];

export const env = {
  port: Number(process.env.PORT) || 3000,
  // Must point at a replica set (even single-node) — event processing uses
  // multi-document transactions, which standalone MongoDB cannot run.
  mongoUri: process.env.MONGO_URI || "mongodb://127.0.0.1:27017/food-donation-matching?replicaSet=rs0",
  /** Comma-separated list of allowed browser origins for the dashboard, e.g. "http://localhost:5173,http://localhost:4173". */
  corsOrigins: process.env.CORS_ORIGIN
    ? process.env.CORS_ORIGIN.split(",").map((origin) => origin.trim()).filter(Boolean)
    : DEFAULT_CORS_ORIGINS,
};
