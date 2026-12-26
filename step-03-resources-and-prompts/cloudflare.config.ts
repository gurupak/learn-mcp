import { bindings, defineConfig } from "cf/config";

export default defineConfig({
	worker: {
		// One Worker per step, so earlier steps stay live while they are graded.
		name: "learn-mcp-step-03",
		// Today's date in UTC. No Node.js compatibility flag: Node.js compatibility
		// is on by default for dates from 2026-08-04.
		compatibilityDate: "2026-12-16",
		entrypoint: "src/index.ts",
		observability: {
			enabled: true,
		},
		env: {
			// Workers KV: step 03's own notes namespace (learn-mcp-step-03-notes),
			// so step 02's notes stay untouched while step 02 is graded.
			NOTES: bindings.kv({
				id: "e37a93225b4f4691934ba5bf86c224ad",
			}),
		},
	},
});
