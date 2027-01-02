import { cimd } from "@better-auth/cimd";
import { mcp } from "@better-auth/mcp";
import { APIError, betterAuth, type BetterAuthOptions } from "better-auth";
import { jwt, organization } from "better-auth/plugins";
import { fetchClientDocument } from "./client-document";

// What Better Auth needs from outside. We pass these in, so the same setup works
// in the Worker (real D1) and in the command-line tool (a throwaway database).
export type AuthSettings = {
  database: BetterAuthOptions["database"];
  baseURL: string; // e.g. "https://learn-mcp-step-07.<you>.workers.dev"
  secret: string; // signs cookies and encrypts keys: never in the code
};

// Builds the sign-in server. On Workers we call this once per request.
export function createAuth({ database, baseURL, secret }: AuthSettings) {
  const auth = betterAuth({
    database,
    baseURL,
    secret,

    // How people prove who they are.
    emailAndPassword: { enabled: true },

    // Slows down password guessing. Counted in D1, because a Worker's memory
    // isn't shared between its copies.
    rateLimit: { enabled: true, storage: "database" },
    advanced: { ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] } },

    // mcp() issues the tokens, so we switch off jwt()'s own /token route.
    disabledPaths: ["/token"],

    plugins: [
      // Signs each token, so nobody can fake one.
      jwt({ disableSettingJwtHeader: true }),

      // Companies, members and roles. Whoever creates a company is its admin.
      organization({ creatorRole: "admin" }),

      // The OAuth server that Claude and ChatGPT talk to.
      mcp({
        loginPage: "/sign-in",
        consentPage: "/consent",
        // Tokens are made for this address only, and refused anywhere else.
        resource: `${baseURL}/mcp`,

        // After sign-in: which company is this connection for?
        postLogin: {
          page: "/select-company",
          shouldRedirect: async ({ user, session, isContinuation }): Promise<boolean> => {
            const memberships = await findMemberships(user.id);
            const chosen = memberships.some((m) => m.organizationId === session.activeOrganizationId);
            if (!chosen) return true;
            // With one company there is nothing to pick. With more, ask once.
            return memberships.length > 1 && !isContinuation;
          },
          // Remember the chosen company together with the person's approval.
          consentReferenceId: ({ session }) => {
            const orgId = session.activeOrganizationId;
            if (typeof orgId !== "string") throw new APIError("BAD_REQUEST", { message: "Choose a company first." });
            return orgId;
          },
        },

        // Write the company into the token. The role is NOT written here,
        // because it can change while a token is still valid.
        customAccessTokenClaims: ({ referenceId }) => ({ org_id: referenceId }),

        // The older way for an app to register. Only a fallback for clients
        // that don't support cimd() below.
        allowDynamicClientRegistration: true,
        allowUnauthenticatedClientRegistration: true,
      }),

      // The preferred way: an app's ID is a web address that describes the app.
      cimd({ fetchClientMetadataResource: fetchClientDocument, metadataProfile: "mcp-2026-07-28" }),
    ],

    databaseHooks: {
      session: {
        create: {
          // Runs at every sign-in, just before the session is saved.
          before: async (session): Promise<{ data: typeof session & { activeOrganizationId: string } }> => {
            const [first] = await findMemberships(session.userId);
            // First sign-in: this person has no company yet, so make a personal one.
            const orgId = first?.organizationId ?? (await createPersonalCompany(session.userId));
            return { data: { ...session, activeOrganizationId: orgId } };
          },
        },
      },
    },
  });

  // Which companies does this person belong to? Read from D1 every time.
  async function findMemberships(userId: string): Promise<{ organizationId: string; role: string }[]> {
    const { adapter } = await auth.$context;
    return adapter.findMany({ model: "member", where: [{ field: "userId", value: userId }] });
  }

  async function createPersonalCompany(userId: string): Promise<string> {
    const company = await auth.api.createOrganization({
      body: { userId, name: "Personal", slug: `personal-${crypto.randomUUID()}` },
    });
    return company.id;
  }

  return auth;
}
