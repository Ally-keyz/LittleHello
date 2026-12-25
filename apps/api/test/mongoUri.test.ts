import { describe, expect, it } from "vitest";
import { databaseNameFromUri, parseDnsServerList } from "../src/db/mongo.js";

describe("MongoDB URI helpers", () => {
  it("reads the database name from standard and SRV URIs and defaults to littlehello", () => {
    expect(
      databaseNameFromUri(
        "mongodb+srv://user:pass@cluster0.example.mongodb.net/littlehello?retryWrites=true&w=majority",
      ),
    ).toBe("littlehello");
    expect(
      databaseNameFromUri(
        "mongodb+srv://user:pass@cluster0.example.mongodb.net?retryWrites=true&w=majority",
      ),
    ).toBe("littlehello");
    expect(databaseNameFromUri("mongodb://user:pass@host:27017/gift_db?authSource=admin")).toBe(
      "gift_db",
    );
    expect(databaseNameFromUri("mongodb://127.0.0.1:27017/")).toBe("littlehello");
    expect(databaseNameFromUri("not a uri")).toBe("littlehello");
  });

  it("parses comma-separated DNS server lists for SRV lookups", () => {
    expect(parseDnsServerList("8.8.8.8, 1.1.1.1")).toEqual(["8.8.8.8", "1.1.1.1"]);
    expect(parseDnsServerList(" 8.8.8.8 , ,1.1.1.1 ")).toEqual(["8.8.8.8", "1.1.1.1"]);
    expect(parseDnsServerList(undefined)).toEqual([]);
    expect(parseDnsServerList("  ")).toEqual([]);
  });
});
