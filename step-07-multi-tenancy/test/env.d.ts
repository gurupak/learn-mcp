// Values that exist only in the tests (see vitest.config.ts), never in the real Worker.
declare namespace Cloudflare {
  interface Env {
    OWNER_DATABASE_URL: string;
    OPEN_OWNER_DATABASE_URL: string;
    ENTERPRISE_OWNER_DATABASE_URL: string;
    OPEN_HYPERDRIVE: Hyperdrive;
  }
}
