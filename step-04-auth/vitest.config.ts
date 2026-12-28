import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

// Runs the tests inside the real Workers runtime (workerd).
// config: true reads cloudflare.config.ts, the same config as the deployed Worker.
export default defineConfig({
  plugins: [cloudflareTest({ config: true })],
});
