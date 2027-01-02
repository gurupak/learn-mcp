-- 0002: how each company's data is kept. A company with no row here is "shared".
-- It sits beside the sign-in tables, because we must read it BEFORE we can choose a sales database.
-- No tool and no sign-in page can write to it. Only we do, by hand, when a contract is signed.
create table "tenant" (
  "orgId" text not null primary key references "organization" ("id") on delete cascade,
  "tier" text not null check ("tier" in ('shared', 'enterprise'))
);
