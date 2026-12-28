import { bindings, defineConfig } from "cf/config";

// mode is "development" while "npm run dev" runs on your computer.
export default defineConfig(({ mode }) => ({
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
			// D1: step 04's own sign-in database (learn-mcp-step-04-auth).
			// It holds only auth data (users, companies, sessions), never notes.
			AUTH_DB: bindings.d1({
				id: "386f7fb0-341a-4f24-bb88-1c09321c7b96",
			}),
			// The server's own address: tokens and sign-in links are made for it. Not secret.
			BETTER_AUTH_URL: bindings.text(
				mode === "development" ? "http://localhost:5173" : "https://learn-mcp-step-04.gurumcpapp.workers.dev",
			),
			// Only the NAME of the secret. The value lives in .dev.vars on your
			// computer, and in a Worker secret when deployed.
			BETTER_AUTH_SECRET: bindings.secret(),
		},
	},
}));
