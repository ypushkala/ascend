import request from "supertest";
import type { Express } from "express";
import { createApp } from "../../src/app";
import { connectTestDb, disconnectTestDb } from "../helpers/testDb";

let app: Express;

beforeAll(async () => {
  await connectTestDb();
  app = createApp();
});

afterAll(async () => {
  await disconnectTestDb();
});

describe("CORS", () => {
  it("reflects an allowed origin (default localhost:5173)", async () => {
    const response = await request(app).get("/health").set("Origin", "http://localhost:5173");
    expect(response.headers["access-control-allow-origin"]).toBe("http://localhost:5173");
  });

  it("does not send a CORS header for an unlisted origin", async () => {
    const response = await request(app).get("/health").set("Origin", "http://evil.example.com");
    expect(response.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("responds to preflight OPTIONS requests for an allowed origin", async () => {
    const response = await request(app)
      .options("/events")
      .set("Origin", "http://localhost:5173")
      .set("Access-Control-Request-Method", "POST");
    expect(response.status).toBe(204);
    expect(response.headers["access-control-allow-origin"]).toBe("http://localhost:5173");
  });
});
