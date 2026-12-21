import assert from "node:assert/strict";
import test from "node:test";
import { readLink } from "../app/studio/api";
import onRequest from "../edge-functions/api/studio.js";
import builds from "../edge-functions/api/builds.js";

const site = "https://nzm-wiki.com";
const token = "t".repeat(32);
const cookie = `__Host-studio=${token}`;

test("creator links accept only the intended single fragment", () => {
  assert.deepEqual(readLink(`#invite=${token}`), { mode: "register", code: token });
  assert.deepEqual(readLink(`#reset=${token}`), { mode: "reset", code: token });
  for (const hash of ["", "#invite=", "?invite=" + token, "#reset=" + token + "&next=/"]) {
    assert.equal(readLink(hash), null);
  }
});

test("studio proxy only passes same-origin JSON and the studio cookie, without caching", async (t) => {
  const request = (origin: string, query = "") => new Request(site + "/api/studio" + query, {
    method: "POST", body: '{"action":"session"}',
    headers: { Origin: origin, "Content-Type": "application/json", Cookie: `other=value; ${cookie}; more=value` },
  });
  const upstream = t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    assert.equal(new URL(url).pathname, "/api/studio");
    assert.equal(new URL(url).hostname.endsWith(".workers.dev"), true);
    assert.equal(init.redirect, "error");
    assert.equal(new Headers(init.headers).get("cookie"), cookie);
    assert.equal(new Headers(init.headers).get("origin"), site);
    assert.equal(await new Response(init.body).text(), '{"action":"session"}');
    return Response.json({ error: "expired" }, { status: 401, headers: {
      "Set-Cookie": "__Host-studio=; Max-Age=0", "Cache-Control": "public",
    } });
  });
  assert.equal((await onRequest({ request: request("https://other.invalid") })).status, 403);
  assert.equal((await onRequest({ request: request(site, "?url=other") })).status, 403);
  const res = await onRequest({ request: request(site) });
  assert.equal(upstream.mock.callCount(), 1);
  assert.equal(res.status, 401);
  assert.equal(res.headers.get("Set-Cookie"), "__Host-studio=; Max-Age=0");
  assert.match(res.headers.get("Cache-Control")!, /no-store/);
});

test("public builds use the fixed Worker route and cannot set account cookies", async (t) => {
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    assert.equal(new URL(url).pathname, "/api/builds");
    assert.equal(new Headers(init.headers).has("Cookie"), false);
    return Response.json({ guides: [] }, { headers: { "Set-Cookie": cookie } });
  });
  const request = new Request(site + "/api/builds", {
    method: "POST", headers: { Origin: site, "Content-Type": "application/json" }, body: '{"action":"list"}',
  });
  const res = await builds({ request });
  assert.equal(res.status, 200);
  assert.equal(res.headers.has("Set-Cookie"), false);
  assert.deepEqual(await res.json(), { guides: [] });
});
