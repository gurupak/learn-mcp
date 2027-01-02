import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";
import { ENTERPRISE_DATABASE, OPEN_DATABASE, testDatabaseUrl } from "./test/database.ts";

// Runs the tests inside the real Workers runtime (workerd).
// config: true reads cloudflare.config.ts, the same config as the deployed Worker.
export default defineConfig({
  test: {
    globalSetup: "./test/database.ts", // makes the test database, and removes it at the end
    // Neon is far away, and each tool call makes many short trips to it. A slow test isn't a wrong one.
    testTimeout: 120_000,
    hookTimeout: 120_000,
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
          // The copy without row-level security, for test/queries.test.ts.
          OPEN_OWNER_DATABASE_URL: testDatabaseUrl("DATABASE_URL", OPEN_DATABASE),
          ENTERPRISE_OWNER_DATABASE_URL: testDatabaseUrl("ENTERPRISE_DATABASE_URL", ENTERPRISE_DATABASE),
        },
        // The Worker under test logs in as the connector, to the test database.
        hyperdrives: {
          HYPERDRIVE: testDatabaseUrl("CONNECTOR_DATABASE_URL"),
          HYPERDRIVE_ENTERPRISE: testDatabaseUrl("CONNECTOR_ENTERPRISE_DATABASE_URL", ENTERPRISE_DATABASE),
          OPEN_HYPERDRIVE: testDatabaseUrl("CONNECTOR_DATABASE_URL", OPEN_DATABASE),
        },
      },
    }),
  ],
});
