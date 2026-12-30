import { requireMcpAuth } from "@better-auth/mcp";
import { McpServer } from "@modelcontextprotocol/server";
import { createMcpHandler } from "agents/mcp/server";
import { env } from "cloudflare:workers";
import { z } from "zod";
import { createAuth } from "./auth";
import { COMPARISON_NAMES, compareDesigns, comparisonSchema } from "./compare";
import { type Caller, findCaller, listMembers } from "./identity";
import { renderPage } from "./pages";
import { QUESTION_NAMES, answerQuestion, rowSchema } from "./questions";
import { describeTables, tableSchema } from "./schema";

// The shape of one person in list_company_members' structuredContent.
const memberSchema = z.object({ name: z.string(), email: z.string(), role: z.string() });

// A tool error the model can act on: what went wrong and what to do next.
// isError: true tells the client the call failed, without crashing anything.
function toolError(text: string) {
  return { isError: true as const, content: [{ type: "text" as const, text }] };
}

// Neon is a network service, so a query can fail (a timeout, an outage).
// The full error goes to our logs for us; the model gets a short, safe message
// with no SQL, address or internal details in it.
function databaseError(action: string, err: unknown) {
  console.error(`Neon failed while trying to ${action}:`, err);
  return toolError(`Couldn't ${action} because the sales database didn't respond. Try again in a moment.`);
}

// The factory: builds a brand-new MCP server for ONE request.
// No data lives here between requests: the sales data lives in Neon.
// `caller` is the signed-in person, and every tool below can use it.
function createServer(caller: Caller): McpServer {
  const server = new McpServer({ name: "learn-mcp-step-06", version: "1.0.0" });

  // describe_schema: how the sales data is organised. It shows only the design,
  // never a row of data, so the answer is the same for every company.
  server.registerTool(
    "describe_schema",
    {
      title: "Describe the sales database",
      description:
        "Show how the Stockroom sales database is designed: its tables, their columns, and the primary and foreign keys that link them. " +
        "Use it when the user asks what data exists or how it is organised. " +
        "It returns the design only, no sales figures.",
      inputSchema: z.object({}),
      outputSchema: z.object({ tables: z.array(tableSchema) }),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async () => {
      try {
        const tables = await describeTables();
        const lines = tables.map(
          (t) => `${t.table}\n  columns: ${t.columns.map((c) => `${c.name} (${c.type})`).join(", ")}\n  keys: ${t.keys.join("; ")}`,
        );
        return { content: [{ type: "text", text: lines.join("\n") }], structuredContent: { tables } };
      } catch (err) {
        return databaseError("describe the database", err);
      }
    },
  );

  // answer_business_question: the model chooses a question by name and we run the
  // SQL we wrote for it, always for the signed-in user's own company.
  server.registerTool(
    "answer_business_question",
    {
      title: "Answer a sales question",
      description:
        "Answer a question about the signed-in user's own company's sales, such as revenue, best customers or prices. Pick the closest question:\n" +
        "- monthly_revenue: revenue for each month (a month with no sales is left out)\n" +
        "- top_products: products by revenue, with units sold\n" +
        "- best_customers: who bought the most\n" +
        "- revenue_by_category, revenue_by_city: revenue split by category, or by the customer's current city\n" +
        "- average_order_value: number of orders and their average value\n" +
        "- recent_orders: the newest orders\n" +
        "- quiet_customers: customers with no order in the last 60 days of the period\n" +
        "- price_changes: products sold at more than one price\n" +
        "- product_prices: today's price list, most expensive first (ignores the dates)\n" +
        "Amounts are in Pakistani rupees. Stock levels are not in this database.",
      inputSchema: z.object({
        question: z.enum(QUESTION_NAMES).describe("Which question to answer"),
        from: z.iso.date().default("2000-01-01").describe("First day to include, like 2026-11-01. Leave out for all time."),
        to: z.iso.date().default("2099-12-31").describe("Last day to include, like 2026-11-30. Leave out for all time."),
        limit: z.number().int().min(1).max(50).default(20).describe("How many rows to return (1 to 50)"),
      }),
      outputSchema: z.object({ question: z.enum(QUESTION_NAMES), rows: z.array(rowSchema), hasMore: z.boolean() }),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async ({ question, from, to, limit }) => {
      if (from > to) return toolError(`The first day (${from}) is after the last day (${to}). Swap them and try again.`);
      try {
        const { rows, hasMore } = await answerQuestion(caller, question, from, to, limit);
        // "Nothing found" is a real answer, so say clearly that the query worked.
        const text = rows.length
          ? rows.map((row) => Object.entries(row).map(([name, value]) => `${name}: ${value}`).join(", ")).join("\n") +
            (hasMore ? "\nThere are more rows. Raise the limit to see them." : "")
          : "The question ran correctly and found nothing for this period.";
        return { content: [{ type: "text", text }], structuredContent: { question, rows, hasMore } };
      } catch (err) {
        return databaseError("answer the question", err);
      }
    },
  );

  // compare_designs: shows why the spreadsheet was split into tables.
  server.registerTool(
    "compare_designs",
    {
      title: "Compare the old spreadsheet with the database",
      description:
        "Ask one question of both the company's old flat sales spreadsheet and the current database tables, and explain why the answers differ. " +
        "Use it when the user asks why the old spreadsheet was wrong or contradicted itself, for example two different cities for one customer, " +
        "or why the data was split into tables. For normal sales questions use answer_business_question instead.",
      inputSchema: z.object({
        question: z
          .enum(COMPARISON_NAMES)
          .describe("units_sold: units sold of each product. customer_city: the city of each customer."),
      }),
      outputSchema: comparisonSchema,
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async ({ question }) => {
      try {
        const result = await compareDesigns(caller, question);
        const different = result.answers.filter((answer) => !answer.same);
        const text =
          result.answers.length === 0
            ? "This company has no spreadsheet or sales to compare."
            : [
                `${different.length} of ${result.answers.length} answers differ:`,
                ...different.map((a) => `- ${a.name}: spreadsheet says ${a.spreadsheet ?? "nothing"}, tables say ${a.tables ?? "nothing"}`),
                "Problems in the spreadsheet:",
                ...result.problems.map((problem) => `- ${problem}`),
              ].join("\n");
        return { content: [{ type: "text", text }], structuredContent: result };
      } catch (err) {
        return databaseError("compare the designs", err);
      }
    },
  );

  // list_company_members: only for admins.
  // It takes no input: a company ID typed by the model could be anyone's.
  server.registerTool(
    "list_company_members",
    {
      title: "List company members",
      description:
        "List the people in the signed-in user's company, with their name, email and role. " +
        "Only a company admin may use this.",
      inputSchema: z.object({}),
      outputSchema: z.object({ members: z.array(memberSchema) }),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async () => {
      // Check the role here, inside the tool. Hiding a tool from a list
      // doesn't stop someone from calling it by name.
      if (caller.role !== "admin") {
        return toolError("403 Forbidden: only a company admin can list the members. Ask an admin of your company.");
      }
      const members = await listMembers(caller, env.AUTH_DB);
      const lines = members.map((m) => `- ${m.name} (${m.email}): ${m.role}`);
      return {
        content: [{ type: "text", text: `${members.length} member(s):\n${lines.join("\n")}` }],
        structuredContent: { members },
      };
    },
  );

  return server;
}

// The handler: created ONCE when the Worker starts. It holds no request
// data; it only knows to answer /mcp by calling the factory above.
const handler = createMcpHandler(
  // authInfo.extra carries what serveMcp() below found out about the caller.
  ({ authInfo }) => createServer(authInfo?.extra?.caller as Caller),
  { route: "/mcp" },
);

// Runs only after requireMcpAuth has checked the token: signed by us, not
// expired, and made for this server. `claims` is what the token says.
async function serveMcp(request: Request, claims: Record<string, unknown>): Promise<Response> {
  const caller = await findCaller(claims, env.AUTH_DB);
  if (!caller) {
    return Response.json(
      { jsonrpc: "2.0", id: null, error: { code: -32000, message: "You are not a member of this company. Connect again to choose another one." } },
      { status: 403 }, // 403: we know who you are, but you may not do this
    );
  }
  return handler.fetch(request, {
    // The token itself stays out: tools need to know who is calling, not hold the key.
    authInfo: { token: "", clientId: String(claims.azp), scopes: [], extra: { caller } },
  });
}

// Every HTTP request to the Worker arrives here.
export default {
  async fetch(request) {
    const { pathname } = new URL(request.url);

    // 1. The pages a person sees: /sign-in, /select-company and /consent.
    const page = renderPage(pathname);
    if (page) return page;

    const auth = createAuth({
      database: env.AUTH_DB,
      baseURL: env.BETTER_AUTH_URL,
      secret: env.BETTER_AUTH_SECRET,
    });

    // 2. The sign-in server, and the /.well-known/ documents that tell
    //    Claude and ChatGPT where to find it.
    if (pathname.startsWith("/api/auth/") || pathname.startsWith("/.well-known/")) return auth.handler(request);

    // 3. The MCP server, behind the lock. Without a valid token, requireMcpAuth
    //    answers 401 and says where to sign in, and serveMcp never runs.
    if (pathname === "/mcp") {
      const locked = requireMcpAuth(auth, (req, claims) => serveMcp(req, claims), {
        resource: `${env.BETTER_AUTH_URL}/mcp`,
      });
      return locked(request);
    }

    return new Response("Not Found", { status: 404 });
  },
} satisfies ExportedHandler<Env>;
