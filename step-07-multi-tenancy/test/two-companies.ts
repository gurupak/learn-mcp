import { env } from "cloudflare:workers";
import { Client } from "pg";
import copyDemo from "../db/copy_demo_company.sql?raw";
import { copyDemoInto } from "../scripts/run-copy";
import { connect, createTables } from "./sign-in";

export type Person = Awaited<ReturnType<typeof connect>>;

// Signs in two people from two companies, and gives each company its own sales.
export async function twoCompanies() {
  await createTables();
  const aisha = await connect("aisha"); // her company has the demo sales
  const bilal = await connect("bilal"); // his company has one sale of its own
  const companyOf = async (person: Person) =>
    (await env.AUTH_DB.prepare("SELECT organizationId FROM member WHERE userId = ?").bind(person.userId).first<string>("organizationId"))!;

  const aishasCompany = await companyOf(aisha);
  const bilalsCompany = await companyOf(bilal);

  // The connector may not add customers or products, so the owner adds the test data.
  const db = new Client({ connectionString: env.OWNER_DATABASE_URL });
  db.on("error", () => {}); // closing reports "socket closed", which is not a problem
  await db.connect();
  await copyDemoInto(db, copyDemo, aishasCompany);
  await addOneSale(db, bilalsCompany);
  await db.end();
  return { aisha, bilal, aishasCompany, bilalsCompany };
}

// One customer, one product and one order of 3000 rupees.
export async function addOneSale(db: Client, company: string) {
  // false: keep this company for the whole connection, because only the test uses it.
  await db.query("SELECT set_config('app.tenant_id', $1, false)", [company]);
  await db.query("INSERT INTO customers VALUES ($1, 1, 'Bilal Shop', 'shop@bilal.example', 'Sialkot')", [company]);
  await db.query("INSERT INTO categories VALUES ($1, 1, 'Sports')", [company]);
  await db.query("INSERT INTO products VALUES ($1, 1, 1, 'Football', 1500)", [company]);
  await db.query("INSERT INTO orders VALUES ($1, 1, 1, '2026-12-01')", [company]);
  await db.query("INSERT INTO order_items VALUES ($1, 1, 1, 2, 1500)", [company]);
}
