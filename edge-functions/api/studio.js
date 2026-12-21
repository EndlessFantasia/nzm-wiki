// Only forward the studio cookie to the two fixed Wiki endpoints.
const upstream = "https://nzm-wiki-api.2923891440.workers.dev";
const site = "https://nzm-wiki.com";

export default async function onRequest({ request }) {
  const url = new URL(request.url);
  const headers = new Headers({ "Cache-Control": "private, no-store" });
  if (url.origin !== site || !["/api/studio", "/api/builds"].includes(url.pathname) ||
      url.search || request.headers.get("Origin") !== site ||
      request.method !== "POST" || request.headers.get("Content-Type")?.split(";")[0] !== "application/json") {
    return new Response(null, { status: 403, headers });
  }
  const cookie = request.headers.get("Cookie")?.match(/(?:^|;\s*)(__Host-studio=[a-zA-Z0-9_-]{32})(?:;|$)/);
  const outgoing = new Headers({ "Content-Type": "application/json", Origin: site });
  if (cookie) outgoing.set("Cookie", cookie[1]);
  try {
    const response = await fetch(upstream + url.pathname, {
      method: "POST", headers: outgoing, body: request.body, redirect: "error",
    });
    if (!response.headers.get("Content-Type")?.startsWith("application/json")) {
      return new Response(null, { status: 502, headers });
    }
    headers.set("Content-Type", "application/json");
    const session = response.headers.get("Set-Cookie");
    if (url.pathname === "/api/studio" && session?.startsWith("__Host-studio=")) headers.set("Set-Cookie", session);
    return new Response(response.body, { status: response.status, headers });
  } catch {
    return new Response(null, { status: 502, headers });
  }
}
