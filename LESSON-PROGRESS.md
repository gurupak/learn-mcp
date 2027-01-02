# Lesson progress (my teacher's bookmark, not graded)

- **Step:** 07, multi-tenancy (`step-07-multi-tenancy/`), opened 2027-01-02
- **Last finished:** tenant module built (`src/tenant.ts`, `src/members.ts`, D1 migration `0002_tenants.sql`), replacing `src/identity.ts`; copy committed
- **Next:** learner deletes `src/identity.ts`, applies the D1 migration (local, live), runs the tests (expect 117), commits; answers why the envelope has no role; then the tenant router and the dedicated Neon database. `TENANCY.md` still needs "Why, in my own words"
- **Check again in step 07:** other companies can see nothing of a big import except slowness (noisy neighbour)
- **Still open in step 06:** `NOTES.md`: Hyperdrive reuses connections (the cache is a separate thing), name the failing test for bugs 1 to 3, FORCE, hours; practice 1, 4, 11, 15 explained
- **Still open in step 05:** in `NOTES.md`, "My decisions" says the order table keeps the city, but it does not; two reflection lines are thin
- **Still open in step 04:** defence video and its link in `NOTES.md` (the tag is already pushed)
- **Check again later:** why two checks are needed (row-level security hides a forgotten `WHERE` from the matrix), telling 2NF from 3NF, why quantity needs order and product together, what a primary key does (explained, not yet answered), where secrets live (`.dev.vars` or a deployed secret), `async`/`await`, who picks tools, resources and prompts, finding the deciding fact in a case question, 401 or 403
