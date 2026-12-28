import { DatabaseSync } from "node:sqlite";
import { createAuth } from "./auth";

// Only for Better Auth's command-line tool, which reads our setup to work out
// which tables it needs. The deployed Worker never uses this file.
// The database is empty and lives in memory, and the secret protects nothing.
export const auth = createAuth({
  database: new DatabaseSync(":memory:"),
  baseURL: "http://localhost:5173",
  secret: "only-for-generating-tables-not-a-real-secret",
});
