import { bindings, defineConfig } from "cf/config";

export default defineConfig({
	worker: {
		// One Worker per step, so earlier steps stay live while they are graded.
		name: "learn-mcp-step-04",
		// The newest date our installed local runtime (workerd) supports. No Node.js compatibility flag: Node.js compatibility
		// is on by default for dates from 2026-08-04.
		compatibilityDate: "2026-12-22",
		entrypoint: "src/index.ts",
		observability: {
			enabled: true,
		},
		env: {
			// Workers KV: step 04's own notes namespace (learn-mcp-step-04-notes),
			// so step 03's notes stay untouched while step 03 is graded.
			NOTES: bindings.kv({
				id: "8d308afccce14136b7a0b2aa75a5d1e2",
			}),
		},
	},
});
