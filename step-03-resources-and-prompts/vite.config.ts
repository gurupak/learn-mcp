import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite";

// cf dev, cf build and cf deploy build the Worker with Vite.
// Cloudflare's Vite plugin reads cloudflare.config.ts to know the Worker's
// name, entry point and bindings, and runs it in the real Workers runtime.
export default defineConfig({
  plugins: [cloudflare()],
});
