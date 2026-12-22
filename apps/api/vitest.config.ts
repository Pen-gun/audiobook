import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    fileParallelism: false,
    testTimeout: 20000,
    // Minimal env so importing the app doesn't trip env.ts (a real .env.test arrives later).
    env: {
      DATABASE_URL: "postgresql://user:password@localhost:5432/audiobook_test?schema=public",
      BETTER_AUTH_SECRET: "test-secret-test-secret-test-secret",
      BETTER_AUTH_URL: "http://localhost:3000",
    },
  },
});
