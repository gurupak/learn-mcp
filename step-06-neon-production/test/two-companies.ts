import { env } from "cloudflare:workers";
import { Client } from "pg";
import copyDemo from "../db/copy_demo_company.sql?raw";
import { connect, createTables } from "./sign-in";

export type Person = Awaited<ReturnType<typeof connect>>;

// Signs in two people from two companies, and gives each company its own sales.
export async function twoCompanies() {
  await createTables();
  const aisha = await connect("aisha"); // her company has the demo sales
  const bilal = await connect("bilal"); // his company has one sale of its own
  const companyOf = async (person: Person) =>
    (await env.AUTH_DB.prepare("SELECT organizationId FROM member WHERE userId = ?").bind(person.userId).first<string>("organizationId"))!;

  // The connector may not add customers or products, so the owner adds the test data.
  const db = new Client({ connectionString: env.OWNER_DATABASE_URL });
  db.on("error", (error) => console.error("Test connection:", error.message));
  await db.connect();
  const statements = copyDemo.replace(/--.*/g, "").split(";").map((sql) => sql.trim()).filter(Boolean);
  for (const sql of statements) await db.query(sql, [await companyOf(aisha)]);

  const org = await companyOf(bilal);
  await db.query("INSERT INTO customers VALUES ($1, 1, 'Bilal Shop', 'shop@bilal.example', 'Sialkot')", [org]);
  await db.query("INSERT INTO categories VALUES ($1, 1, 'Sports')", [org]);
  await db.query("INSERT INTO products VALUES ($1, 1, 1, 'Football', 1500)", [org]);
  await db.query("INSERT INTO orders VALUES ($1, 1, 1, '2026-12-01')", [org]);
  await db.query("INSERT INTO order_items VALUES ($1, 1, 1, 2, 1500)", [org]);
  await db.end();
  return { aisha, bilal };
}
