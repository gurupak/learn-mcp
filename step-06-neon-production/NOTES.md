# Step 06 notes: Production data tools on Neon

Live server: https://learn-mcp-step-06.gurumcpapp.workers.dev/mcp
Route: FDE Hackathon
Hours: in class ___ · at home ___ · total ___

## What I built and how to run it

<!-- In your words: what this step added to the server, and the commands to run, migrate, test and deploy it. -->
Hyperdrive: setup the CF hyperdrive to connect with the DB, which keep the connection open and ready. No Cache of connection in it, every one gets new connection and nothing from cache is exposed
Added two 2 reading tools: list_orders and get_sales_summary. list_orders has cursor to get next record as well, first time it returns 10 records. 
Added 1 create_order tool: this saves new order in the DB
Added security on Row Level. If query doesn't send any org level cheeck in it, the DB will refuse it.
npm run dev
npm run typecheck && npm test
npm test -- test/matrix.test.ts
npm run migrate
npm run migrate:live
npm run typecheck && npm run deploy
npm ci
npx cf d1 create --name learn-mcp-step-06-auth
npx cf d1 migrations apply cac6a3c9-768c-406d-aaa8-cc0b67a7a0f9 --local
npx cf d1 migrations apply cac6a3c9-768c-406d-aaa8-cc0b67a7a0f9
npm run connector
npm run connector:live
npx cf hyperdrive create --body "$(cat hyperdrive.json)"
npx cf deploy --secrets-file .dev.vars.secrets
npx cf d1 query cac6a3c9-768c-406d-aaa8-cc0b67a7a0f9 --sql "SELECT id, name FROM organization"
npm run copy-demo:live -- YOUR-COMPANY-ID
git restore db src

## Hyperdrive and the two database roles

<!-- In your words: what pooling changes, why query caching is off, and what the owner and the connector may do. -->
Hyperdrive removes the problem where old connection to DB have caching in it. The opens direct and constant open connection with DB. 
The Owner and Connector is implemneted. The owner can perform FORCE DB level add, delete and policy update functions on DB.
The Connector can only performs the list order and only create order functions.

## Which check catches which bug

<!-- For each planted bug: which file failed, and why. -->

**Bug 1, the policy's WITH CHECK is true:**
INSERT into db is checked against the Org_id. If its true then it will try to save in DB, but row level db security will not allow to save it.

**Bug 2, a query with no company set:**
The return will not get any rows when no company is set in query.

**Bug 3, a query with no org_id filter (and why the data matrix can't see it):**
The user will gets his company record. So when it return company data, the test didn't fail.

## My decisions

<!-- For example: no update or delete for the connector, 10 orders on a page with a cursor, no price input in create_order. -->
The connector can't delete and update any previous record
Added pagination cursor on record return, so not thousands of records are sent first time.
The connector can't send price in request, the product own current price will be used when creating new order.

## Practice

Practice: 1 A, 2 C, 3 D, 4 B, 5 D, 6 C, 7 D, 8 C, 9 B, 10 B, 11 C, 12 D, 13 A, 14 B, 15 B


## Reflection

- What I learned: List order and save order, with row level security and DB level security using company id. hyperdrive keep the connection open. 
- What was hard, and how I got past it: the bug 3, where org_id is not set. where all my rows are returning, but query test blocks due to row level security in test. 
- What I will learn next on my own: will learn the matrix level checks.
