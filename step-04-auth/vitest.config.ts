import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

// Runs the tests inside the real Workers runtime (workerd).
// config: true reads cloudflare.config.ts, the same config as the deployed Worker.
export default defineConfig({
  // The first request loads Better Auth, which takes a few seconds on a slow computer.
  test: { testTimeout: 20_000 },
  plugins: [
    cloudflareTest({
      config: true,
      // Tests use their own throwaway secret, never the real one.
      miniflare: { bindings: { BETTER_AUTH_SECRET: "a-test-only-secret-of-32-characters!" } },
    }),
  ],
});
