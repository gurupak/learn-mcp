import { requireMcpAuth } from "@better-auth/mcp";
import { McpServer } from "@modelcontextprotocol/server";
import { createMcpHandler } from "agents/mcp/server";
import { env } from "cloudflare:workers";
import { z } from "zod";
import { createAuth } from "./auth";
import { COMPARISON_NAMES, compareDesigns, comparisonSchema } from "./compare";
import { createOrder, createdOrderSchema, newOrderSchema, OrderProblem } from "./create-order";
import { listMembers } from "./members";
import { cursorSchema, listOrders, orderSchema } from "./orders";
import { renderPage } from "./pages";
import { QUESTION_NAMES, answerQuestion, rowSchema } from "./questions";
import { DatabaseNotReady } from "./router";
import { describeTables, tableSchema } from "./schema";
import { GROUP_NAMES, summarizeSales, summaryRowSchema } from "./summary";
import { findTenant, type TenantContext } from "./tenant";

// The shape of one person in list_company_members' structuredContent.
const memberSchema = z.object({ name: z.string(), email: z.string(), role: z.string() });

// A tool error the model can act on: what went wrong and what to do next.
// isError: true tells the client the call failed, without crashing anything.
function toolError(text: string) {
  return { isError: true as const, content: [{ type: "text" as const, text }] };
}

// A Postgres error can quote a whole row ("Failing row contains ..."), and a customer's data
// doesn't belong in our logs. So we log only its code and the name of the rule that failed.
function logDatabaseError(action: string, err: unknown) {
  const { code, constraint, message } = err as { code?: string; constraint?: string; message?: string };
  console.error(`Neon failed while trying to ${action}: ${code ?? message} ${constraint ?? ""}`);
}

// An enterprise company whose own database isn't connected yet. Trying again won't help, so we say what will.
function notReady(err: DatabaseNotReady) {
  console.error(err.message);
  return toolError("This company's own database isn't connected yet, so nothing was read or saved. Ask Stockroom support to finish the setup.");
}

// Neon is a network service, so a query can fail (a timeout, an outage).
// The model gets a short, safe message with no SQL, address or internal details in it.
function databaseError(action: string, err: unknown) {
  if (err instanceof DatabaseNotReady) return notReady(err);
  logDatabaseError(action, err);
  return toolError(`Couldn't ${action} because the sales database didn't respond. Try again in a moment.`);
}

// Two inputs that several tools share. Leaving them out means all time.
const fromDate = z.iso.date().default("2000-01-01").describe("First day to include, like 2026-11-01. Leave out for all time.");
const toDate = z.iso.date().default("2099-12-31").describe("Last day to include, like 2026-11-30. Leave out for all time.");
const wrongDates = (from: string, to: string) => toolError(`The first day (${from}) is after the last day (${to}). Swap them and try again.`);

// The factory: builds a brand-new MCP server for ONE request.
// No data lives here between requests: the sales data lives in Neon.
// `tenant` says who is calling and for which company, and every tool below can use it.
function createServer(tenant: TenantContext): McpServer {
  const server = new McpServer({ name: "learn-mcp-step-07", version: "1.0.0" });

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
        const tables = await describeTables(tenant);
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
        "Answer a question about the signed-in user's own company's sales, such as prices, quiet customers or the average order. Pick the closest question:\n" +
        "- revenue_by_category, revenue_by_city: revenue split by category, or by the customer's current city\n" +
        "- average_order_value: number of orders and their average value\n" +
        "- recent_orders: the newest orders\n" +
        "- quiet_customers: customers with no order in the last 60 days of the period\n" +
        "- price_changes: products sold at more than one price\n" +
        "- product_prices: today's price list, most expensive first (ignores the dates)\n" +
        "For totals by month, product or customer use get_sales_summary. To look through orders use list_orders. " +
        "Amounts are in Pakistani rupees. Stock levels are not in this database.",
      inputSchema: z.object({
        question: z.enum(QUESTION_NAMES).describe("Which question to answer"),
        from: fromDate,
        to: toDate,
        limit: z.number().int().min(1).max(50).default(20).describe("How many rows to return (1 to 50)"),
      }),
      outputSchema: z.object({ question: z.enum(QUESTION_NAMES), rows: z.array(rowSchema), hasMore: z.boolean() }),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async ({ question, from, to, limit }) => {
      if (from > to) return wrongDates(from, to);
      try {
        const { rows, hasMore } = await answerQuestion(tenant, question, from, to, limit);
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

  // list_orders: the orders themselves, one page at a time.
  server.registerTool(
    "list_orders",
    {
      title: "List orders",
      description:
        "List the orders of the signed-in user's own company, newest first, 10 at a time. " +
        "Filter by dates, customer or product when the user names them. " +
        "If the answer has a nextCursor there are more orders: to get the next page, call again with that cursor and the same filters. " +
        "For totals use get_sales_summary instead of adding up pages. Amounts are in Pakistani rupees.",
      inputSchema: z.object({
        from: fromDate,
        to: toDate,
        customer: z.string().trim().min(1).max(100).optional().describe("Part of the customer's name, like 'ali'"),
        product: z.string().trim().min(1).max(100).optional().describe("Part of a product's name, like 'sugar'"),
        limit: z.number().int().min(1).max(50).default(10).describe("Orders on one page (1 to 50)"),
        cursor: z.string().max(30).optional().describe("The nextCursor from the last answer. Leave out for the first page."),
      }),
      outputSchema: z.object({ orders: z.array(orderSchema), nextCursor: z.string().nullable() }),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async ({ cursor, ...filters }) => {
      if (filters.from > filters.to) return wrongDates(filters.from, filters.to);
      if (cursor && !cursorSchema.safeParse(cursor).success) {
        return toolError("That cursor is not valid. Use the nextCursor from the last answer exactly, or leave it out to start at the first page.");
      }
      try {
        const { orders, nextCursor } = await listOrders(tenant, filters, cursor);
        const lines = orders.map((o) => `#${o.order_id}, ${o.order_date}, ${o.customer}: ${o.items}. Total ${o.total}`);
        if (orders.length === 0) lines.push("No orders match.");
        if (nextCursor) lines.push(`There are more orders. Next page: cursor ${nextCursor}`);
        return { content: [{ type: "text", text: lines.join("\n") }], structuredContent: { orders, nextCursor } };
      } catch (err) {
        return databaseError("list the orders", err);
      }
    },
  );

  // get_sales_summary: Postgres does the adding up, so the answer stays small.
  server.registerTool(
    "get_sales_summary",
    {
      title: "Summarize sales",
      description:
        "Total the signed-in user's own company's sales by month, product or customer, with orders, units and revenue for each. " +
        "Use it for questions about revenue, best-selling products or best customers. " +
        "totalRevenue covers the whole period, even when not every row is shown. " +
        "A month with no sales is left out. Amounts are in Pakistani rupees.",
      inputSchema: z.object({
        group_by: z.enum(GROUP_NAMES).describe("One row for each month (newest first), or each product or customer (highest revenue first)"),
        from: fromDate,
        to: toDate,
        limit: z.number().int().min(1).max(50).default(20).describe("How many rows to return (1 to 50)"),
      }),
      outputSchema: z.object({ totalRevenue: z.number(), rows: z.array(summaryRowSchema), hasMore: z.boolean() }),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async ({ group_by, from, to, limit }) => {
      if (from > to) return wrongDates(from, to);
      try {
        const summary = await summarizeSales(tenant, group_by, from, to, limit);
        const lines = summary.rows.map((r) => `${r.name}: revenue ${r.revenue}, ${r.orders} orders, ${r.units} units`);
        lines.unshift(`Total revenue: ${summary.totalRevenue}`);
        if (summary.hasMore) lines.push("There are more rows. Raise the limit to see them.");
        return { content: [{ type: "text", text: lines.join("\n") }], structuredContent: summary };
      } catch (err) {
        return databaseError("summarize the sales", err);
      }
    },
  );

  // create_order: the only tool that writes. The prices come from the price list, never from the model.
  server.registerTool(
    "create_order",
    {
      title: "Create an order",
      description:
        "Save a new order for a customer of the signed-in user's own company. " +
        "Call it only when the user has clearly asked for the order and named the customer, the products and the quantities. " +
        "Each product is saved at today's price from the company's price list. If the user names another price or a discount, " +
        "don't call the tool yet: tell them that prices come from the price list, and ask whether to go on. " +
        "The customer and the products must already exist. Nothing is saved if any part of the order is wrong.",
      inputSchema: newOrderSchema,
      outputSchema: createdOrderSchema,
      // It adds and never changes or deletes, so it isn't destructive. Calling it twice makes two orders.
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    async (newOrder) => {
      try {
        const order = await createOrder(tenant, newOrder);
        const lines = order.items.map((i) => `- ${i.product}: ${i.quantity} x ${i.unit_price}`);
        const text = `Saved order #${order.order_id} for ${order.customer}, ${order.order_date}:\n${lines.join("\n")}\nTotal: ${order.total} rupees`;
        return { content: [{ type: "text", text }], structuredContent: order };
      } catch (err) {
        if (err instanceof OrderProblem) return toolError(`Nothing was saved. ${err.message}`);
        if (err instanceof DatabaseNotReady) return notReady(err);
        logDatabaseError("create an order", err);
        // The connection may have broken just after saving, so a blind retry could make a second order.
        return toolError("The sales database didn't answer, so it isn't sure that the order was saved. Check with list_orders before you try again.");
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
        const result = await compareDesigns(tenant, question);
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
      if (tenant.role !== "admin") {
        return toolError("403 Forbidden: only a company admin can list the members. Ask an admin of your company.");
      }
      const members = await listMembers(tenant, env.AUTH_DB);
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
  ({ authInfo }) => createServer(authInfo?.extra?.tenant as TenantContext),
  { route: "/mcp" },
);

// Runs only after requireMcpAuth has checked the token: signed by us, not
// expired, and made for this server. `claims` is what the token says.
async function serveMcp(request: Request, claims: Record<string, unknown>): Promise<Response> {
  const tenant = await findTenant(claims, env.AUTH_DB);
  if (!tenant) {
    return Response.json(
      { jsonrpc: "2.0", id: null, error: { code: -32000, message: "You are not a member of this company. Connect again to choose another one." } },
      { status: 403 }, // 403: we know who you are, but you may not do this
    );
  }
  return handler.fetch(request, {
    // The token itself stays out: tools need to know who is calling, not hold the key.
    authInfo: { token: "", clientId: String(claims.azp), scopes: [], extra: { tenant } },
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
