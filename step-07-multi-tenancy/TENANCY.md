# Tenancy: how companies are kept apart

A **tenant** is a customer company. One server serves all of them.

## The three models

| | Shared tables with row-level security | A schema per company | A database per company |
| --- | --- | --- | --- |
| **Isolation** | Good, if every table has a forced policy. Postgres hides other companies' rows | Good, but the connection must be set to the right schema | Strongest: the data is not even in the same place |
| **A forgotten `WHERE`** | Returns only the current company's rows | Reads whichever schema is set | Reads only that company's database |
| **Cost of one more company** | A few rows | One more set of tables | Its own database, and its own compute when it is a separate Neon project |
| **Migrations** | Run once | Run once for each schema | Run once for each database |
| **Noisy neighbour** | One heavy company can slow the others | The same: one database, one compute | None, when it has its own compute |
| **Backup and restore** | For everyone together. Restoring one company means picking out its rows | Hard to restore one schema alone | For one company, without touching the others |
| **Compliance** | All companies in one place and one region | The same | Can be in its own region, with its own rules |

Sources: [Neon: multitenancy](https://neon.com/docs/guides/multitenancy) and book lesson
[19.7](https://agentfactory.panaversity.org/building-ai-workers/business-data-and-retrieval/three-ways-to-keep-data-apart/).
Neon's guide itself prefers a project for each customer. The book starts every company in shared tables,
and we follow the book, because our companies are many and small.

## Decision

- **Shared tier (the default):** shared tables with row-level security.
- **Enterprise tier:** a dedicated Neon database, in its own Neon project, so that it also has its own compute.
- **Not used:** a schema per company. It has the migration work of separate databases, but still shares one compute.

A company moves to the enterprise tier only for a reason we can write down: a contract, a region,
its own backups, or a size that slows the others.

### Why, in my own words

<!-- Irfan: two or three sentences. Who shares, who doesn't, and what each choice costs. -->

## Where this server touches company data

The company always comes from the verified token. No tool takes a company or user ID.

| Place | Today (copied from step 06) | Plan for step 07 |
| --- | --- | --- |
| Every request | `findCaller()` reads the membership and role from D1 | The tenant module returns `{ orgId, userId, role, tier }` |
| Sales tools (7 in all with the schema and comparison tools) | `forTenant()` opens the one shared database | The same call, but the tenant router picks the database |
| `list_company_members` | D1, filtered by the caller's company, admin only | Takes the tenant context. `invite_member` and `remove_member` join it |
| Company settings | None | Neon table with row-level security, cached in KV under `org:<orgId>:settings` |
| KV, Durable Objects | None | Names only from `tenantKey()` and `tenantObjectName()` |
| Queues, Workflows, tasks, events (later steps) | None | Every message carries a `TenantEnvelope` |
| Logs | Error code and rule name, no company | Add the company ID, and never customer data |
| Resources and prompts | None on this server | Would receive the same tenant context |

## Results

<!-- Filled in when the cross-tenant tests in test/tenancy/ have run. -->
