// When Claude or ChatGPT connects, its client ID is a web address, such as
// https://chatgpt.com/oauth/client.json. Better Auth calls this function to read it.

// We only read documents from apps we support, so nobody can make our server
// fetch an address of their choice.
const ALLOWED_HOSTS = ["claude.ai", "claude.com", "chatgpt.com"];

export async function fetchClientDocument(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const request = new Request(input, init);
  const url = new URL(request.url);
  if (url.protocol !== "https:" || !ALLOWED_HOSTS.includes(url.hostname)) {
    throw new TypeError(`Client documents from ${url.hostname} are not allowed`);
  }

  // "manual": don't follow a redirect, because it could lead to another host.
  const response = await fetch(request, { redirect: "manual" });
  // 304 means "your saved copy is still good". It is in the 3xx range, but it isn't a redirect.
  const isRedirect = response.status >= 300 && response.status < 400 && response.status !== 304;
  if (isRedirect) throw new TypeError("Client documents must not redirect");
  return response;
}
