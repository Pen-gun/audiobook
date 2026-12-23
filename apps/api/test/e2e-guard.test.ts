import { describe, expect, it } from "vitest";
import { fixtureGuardError } from "../scripts/e2e-guard";

const ok = {
  E2E_ALLOW_FIXTURES: "1",
  NODE_ENV: "development",
  DATABASE_URL: "postgresql://u:p@localhost:5432/audiobook?schema=public",
};

describe("fixtureGuardError", () => {
  it("allows the opt-in on a local database", () => {
    expect(fixtureGuardError(ok)).toBeNull();
    expect(fixtureGuardError({ ...ok, NODE_ENV: undefined })).toBeNull();
    expect(fixtureGuardError({ ...ok, DATABASE_URL: "postgresql://u:p@127.0.0.1:5432/x" })).toBeNull();
    expect(fixtureGuardError({ ...ok, DATABASE_URL: "postgresql://u:p@database:5432/x" })).toBeNull();
  });

  it("requires E2E_ALLOW_FIXTURES=1", () => {
    expect(fixtureGuardError({ ...ok, E2E_ALLOW_FIXTURES: undefined })).toMatch(/E2E_ALLOW_FIXTURES/);
    expect(fixtureGuardError({ ...ok, E2E_ALLOW_FIXTURES: "true" })).toMatch(/E2E_ALLOW_FIXTURES/);
  });

  it("refuses production", () => {
    expect(fixtureGuardError({ ...ok, NODE_ENV: "production" })).toMatch(/production/);
  });

  it("refuses a non-local database host", () => {
    expect(fixtureGuardError({ ...ok, DATABASE_URL: "postgresql://u:p@db.prod.example.com:5432/x" })).toMatch(
      /db\.prod\.example\.com/,
    );
  });

  it("refuses a missing or malformed DATABASE_URL", () => {
    expect(fixtureGuardError({ ...ok, DATABASE_URL: undefined })).toMatch(/DATABASE_URL/);
    expect(fixtureGuardError({ ...ok, DATABASE_URL: "not a url" })).toMatch(/DATABASE_URL/);
  });
});
