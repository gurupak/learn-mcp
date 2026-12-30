import { existsSync } from "node:fs";
import { bindings, defineConfig } from "cf/config";

// Makes the values in .dev.vars available below as process.env.NAME.
if (existsSync(".dev.vars")) process.loadEnvFile(".dev.vars");

// mode is "development" while "npm run dev" runs on your computer.
export default defineConfig(({ mode }) => ({
	worker: {
		// One Worker per step, so earlier steps stay live while they are graded.
		name: "learn-mcp-step-06",
		// The newest date our installed local runtime (workerd) supports. No Node.js compatibility flag: Node.js compatibility
		// is on by default for dates from 2026-08-04.
		compatibilityDate: "2026-12-22",
		entrypoint: "src/index.ts",
		observability: {
			enabled: true,
		},
		env: {
			// D1: step 06's own sign-in database (learn-mcp-step-06-auth).
			// It holds only auth data (users, companies, sessions), never sales.
			AUTH_DB: bindings.d1({
				id: "cac6a3c9-768c-406d-aaa8-cc0b67a7a0f9",
			}),
			// The server's own address: tokens and sign-in links are made for it. Not secret.
			BETTER_AUTH_URL: bindings.text(
				mode === "development" ? "http://localhost:5173" : "https://learn-mcp-step-06.gurumcpapp.workers.dev",
			),
			// Only the NAME of the secret. The value lives in .dev.vars on your
			// computer, and in a Worker secret when deployed.
			BETTER_AUTH_SECRET: bindings.secret(),
			// Hyperdrive: the pool of open connections to Neon. Only its ID is here,
			// and an ID is not secret. Neon's password is stored inside Hyperdrive.
			HYPERDRIVE: bindings.hyperdrive({
				id: "00000000000000000000000000000000", // filled in when we create it
				dev: {
					// On your computer there is no pool: this connects straight to step-06-dev.
					connectionString: process.env.CONNECTOR_DATABASE_URL,
				},
			}),
		},
	},
}));
