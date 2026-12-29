import { bindings, defineConfig } from "cf/config";

// mode is "development" while "npm run dev" runs on your computer.
export default defineConfig(({ mode }) => ({
	worker: {
		// One Worker per step, so earlier steps stay live while they are graded.
		name: "learn-mcp-step-05",
		// The newest date our installed local runtime (workerd) supports. No Node.js compatibility flag: Node.js compatibility
		// is on by default for dates from 2026-08-04.
		compatibilityDate: "2026-12-22",
		entrypoint: "src/index.ts",
		observability: {
			enabled: true,
		},
		env: {
			// Workers KV for the old notes tools. Sales data replaces them later in
			// this step, so this id is only a placeholder for local runs.
			NOTES: bindings.kv({
				id: "notes-kv-removed-later-in-step-05",
			}),
			// D1: step 05's own sign-in database (learn-mcp-step-05-auth).
			// It holds only auth data (users, companies, sessions), never notes.
			AUTH_DB: bindings.d1({
				id: "90e98bd7-f668-4bdc-995d-5210aa415974",
			}),
			// The server's own address: tokens and sign-in links are made for it. Not secret.
			BETTER_AUTH_URL: bindings.text(
				mode === "development" ? "http://localhost:5173" : "https://learn-mcp-step-05.gurumcpapp.workers.dev",
			),
			// Only the NAME of the secret. The value lives in .dev.vars on your
			// computer, and in a Worker secret when deployed.
			BETTER_AUTH_SECRET: bindings.secret(),
		},
	},
}));
