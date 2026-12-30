import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";
import { testDatabaseUrl } from "./test/database.ts";

// Runs the tests inside the real Workers runtime (workerd).
// config: true reads cloudflare.config.ts, the same config as the deployed Worker.
export default defineConfig({
  test: {
    globalSetup: "./test/database.ts", // makes the test database, and removes it at the end
    // The first request loads Better Auth, which takes a few seconds on a slow computer.
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
  plugins: [
    cloudflareTest({
      config: true,
      miniflare: {
        bindings: {
          // Tests use a new random secret on every run, never the real one.
          BETTER_AUTH_SECRET: crypto.randomUUID(),
          // Only the tests know the owner. They use it to add test data.
          OWNER_DATABASE_URL: testDatabaseUrl("DATABASE_URL"),
        },
        // The Worker under test logs in as the connector, to the test database.
        hyperdrives: {
          HYPERDRIVE: testDatabaseUrl("CONNECTOR_DATABASE_URL"),
        },
      },
    }),
  ],
});
