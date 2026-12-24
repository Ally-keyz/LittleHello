import { afterAll, afterEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { MongoClient } from "mongodb";
import { healthResponseSchema } from "@littlehello/shared";
import { buildApp } from "../src/app.js";
import { parseEnv } from "../src/config/env.js";

const dbName = `littlehello_test_app_${process.pid}_${Date.now()}`;
const mongoUri = `mongodb://127.0.0.1:27017/${dbName}`;
const baseEnv = {
  NODE_ENV: "test",
  WEB_ORIGIN: "http://localhost:5173",
  MONGODB_URI: mongoUri,
  PURGE_INTERVAL_MINUTES: "0",
};

let app: FastifyInstance | undefined;

afterEach(async () => {
  await app?.close();
  app = undefined;
});

afterAll(async () => {
  const client = new MongoClient(mongoUri);
  await client.connect();
  await client.db(dbName).dropDatabase();
  await client.close();
});

describe("API app", () => {
  it("serves a typed health response, request id and allows the configured web origin", async () => {
    app = await buildApp({ env: parseEnv(baseEnv), logger: false });

    const response = await app.inject({
      method: "GET",
      url: "/api/v1/health",
      headers: { origin: baseEnv.WEB_ORIGIN },
    });

    expect(response.statusCode).toBe(200);
    expect(response.headers["access-control-allow-origin"]).toBe(baseEnv.WEB_ORIGIN);
    expect(response.headers["x-content-type-options"]).toBe("nosniff");
    expect(response.headers["x-request-id"]).toBeTruthy();

    const body = healthResponseSchema.parse(response.json());
    expect(body.status).toBe("ok");
    expect(body.service).toBe("littlehello-api");
    expect(Number.isNaN(Date.parse(body.timestamp))).toBe(false);
  });

  it("reports readiness only when MongoDB answers", async () => {
    app = await buildApp({ env: parseEnv(baseEnv), logger: false });
    const response = await app.inject({ method: "GET", url: "/api/v1/ready" });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ status: "ready", service: "littlehello-api", mongo: "up" });
  });

  it("allows localhost development origins outside production but not unrelated origins", async () => {
    app = await buildApp({ env: parseEnv(baseEnv), logger: false });

    const local = await app.inject({
      method: "GET",
      url: "/api/v1/health",
      headers: { origin: "http://127.0.0.1:5173" },
    });
    expect(local.headers["access-control-allow-origin"]).toBe("http://127.0.0.1:5173");

    const disallowed = await app.inject({
      method: "GET",
      url: "/api/v1/health",
      headers: { origin: "https://not-littlehello.example" },
    });
    expect(disallowed.statusCode).toBe(200);
    expect(disallowed.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("rate limits repeated requests using the shared MongoDB store", async () => {
    const rateLimitDbName = `${dbName}_rl`;
    const rateLimitUri = `mongodb://127.0.0.1:27017/${rateLimitDbName}`;
    app = await buildApp({
      env: parseEnv({
        ...baseEnv,
        MONGODB_URI: rateLimitUri,
        RATE_LIMIT_MAX: "2",
        RATE_LIMIT_WINDOW: "1 minute",
      }),
      logger: false,
    });

    const first = await app.inject({ method: "GET", url: "/api/v1/health" });
    const second = await app.inject({ method: "GET", url: "/api/v1/health" });
    const third = await app.inject({ method: "GET", url: "/api/v1/health" });

    expect(first.statusCode).toBe(200);
    expect(second.statusCode).toBe(200);
    expect(third.statusCode).toBe(429);

    // The counter lives in MongoDB, not process memory.
    const client = new MongoClient(rateLimitUri);
    await client.connect();
    const counters = await client.db(rateLimitDbName).collection("rate_limits").countDocuments();
    await client.db(rateLimitDbName).dropDatabase();
    await client.close();
    expect(counters).toBeGreaterThan(0);
  });

  it("returns 404 for unknown routes", async () => {
    app = await buildApp({ env: parseEnv(baseEnv), logger: false });
    const response = await app.inject({ method: "GET", url: "/api/v1/unknown" });
    expect(response.statusCode).toBe(404);
  });
});
