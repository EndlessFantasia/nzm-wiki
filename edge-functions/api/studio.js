// Only the studio endpoint may receive the studio cookie. Never forward the site's other cookies.
const upstream = "https://nzm-wiki-api.2923891440.workers.dev/api/studio";
const site = "https://nzm-wiki.com";

export default async function onRequest({ request }) {
  const url = new URL(request.url);
  const headers = new Headers({ "Cache-Control": "private, no-store" });
  if (url.origin !== site || url.search || request.headers.get("Origin") !== site ||
      request.method !== "POST" || request.headers.get("Content-Type")?.split(";")[0] !== "application/json") {
    return new Response(null, { status: 403, headers });
  }
  const cookie = request.headers.get("Cookie")?.match(/(?:^|;\s*)(__Host-studio=[a-zA-Z0-9_-]{32})(?:;|$)/);
  const outgoing = new Headers({ "Content-Type": "application/json", Origin: site });
  if (cookie) outgoing.set("Cookie", cookie[1]);
  try {
    const response = await fetch(upstream, {
      method: "POST", headers: outgoing, body: request.body, redirect: "error",
    });
    if (!response.headers.get("Content-Type")?.startsWith("application/json")) {
      return new Response(null, { status: 502, headers });
    }
    headers.set("Content-Type", "application/json");
    const session = response.headers.get("Set-Cookie");
    if (session?.startsWith("__Host-studio=")) headers.set("Set-Cookie", session);
    return new Response(response.body, { status: response.status, headers });
  } catch {
    return new Response(null, { status: 502, headers });
  }
}
