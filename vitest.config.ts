import { defineConfig } from "vitest/config";
export default defineConfig({
  test: {
    environment: "jsdom",
    // tests/ holds tests for the serverless functions in api/. They cannot
    // live in api/ because Vercel would deploy them as functions.
    include: ["src/platform/**/*.test.tsx", "tests/**/*.test.ts"],
    restoreMocks: true,
    setupFiles: ["src/platform/test-setup.ts"],
  },
});
