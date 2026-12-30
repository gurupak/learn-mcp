// A value that exists only in the tests (see vitest.config.ts), never in the real Worker.
declare namespace Cloudflare {
  interface Env {
    OWNER_DATABASE_URL: string;
  }
}
