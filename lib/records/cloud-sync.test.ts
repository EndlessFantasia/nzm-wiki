import assert from "node:assert/strict";
import test from "node:test";
import { cloudSnapshotOf, mergeCloudAccount, type CloudSyncSnapshot } from "./cloud-sync";
import { account, sealCredential, type Account } from "./local";
import { entry } from "./model";
import { pullCloudAccount, pushCloudAccount } from "./sync";

function match(roomId: string, score: number) {
  return entry.parse({
    roomId, eventTime: "", eventTimeUnix: score, startTime: "", durationSec: 60,
    finished: true, result: "WIN", mapId: 13, mode: "HUNT", gameMode: 0, modeType: 0,
    subModeType: 2, areaId: "", seasonId: "4", score, kills: 1, deaths: 0,
    assists: 0, rank: 1, detail: null,
  });
}

function profile(): Account {
  return {
    ...account("account", "我的账号", "QQ 区"),
    matches: [match("local", 1)],
    favorites: ["local-favorite"], pinned: ["local-pin"], plans: [],
    vault: { iv: new Uint8Array(12), ciphertext: new ArrayBuffer(0), key: {} as CryptoKey },
  };
}

test("云同步快照不包含本地凭证，只保留战绩数据", () => {
  const value = profile();
  const snapshot = cloudSnapshotOf(value);
  const text = JSON.stringify(snapshot);
  assert.deepEqual(snapshot.matches.map(item => item.roomId), ["local"]);
  assert.doesNotMatch(text, /vault|ciphertext|openid|Cookie/i);
});

test("云端快照按房间合并战绩并保留本地账号身份", () => {
  const value = profile();
  const remote: CloudSyncSnapshot = {
    schemaVersion: 1,
    matches: [match("remote", 2)],
    favorites: ["remote-favorite"], pinned: ["remote-pin"], plans: [],
  };
  const merged = mergeCloudAccount(value, remote, { revision: 3, updatedAt: 100 });
  assert.deepEqual(merged.matches.map(item => item.roomId).sort(), ["local", "remote"]);
  assert.deepEqual(merged.favorites.sort(), ["local-favorite", "remote-favorite"]);
  assert.deepEqual(merged.pinned.sort(), ["local-pin", "remote-pin"]);
  assert.equal(merged.id, value.id);
  assert.equal(merged.vault, value.vault);
  assert.deepEqual(merged.cloud, { revision: 3, updatedAt: 100 });
});

test("本地优先账号不会发起云端拉取", async () => {
  const value = profile();
  value.cloud = { enabled: false, revision: 0, updatedAt: null };
  const result = await pullCloudAccount(value, AbortSignal.timeout(1000));
  assert.equal(result.changed, false);
  assert.equal(result.error, null);
  assert.equal(result.account, value);
});

test("云端版本冲突会合并远端新增对局后重试，并保留合并结果", async t => {
  const value = profile();
  const cookie = "acctype=qc; appid=fixture; openid=cloud-test; access_token=fake";
  value.vault = await sealCredential(cookie, value.id);
  value.cloud = { enabled: true, revision: 0, updatedAt: null };
  Object.defineProperty(globalThis, "window", {
    value: { location: { origin: "http://127.0.0.1:3100" } }, configurable: true,
  });
  const remote: CloudSyncSnapshot = {
    schemaVersion: 1, matches: [match("remote", 2)], favorites: [], pinned: [], plans: [],
  };
  const calls: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    const path = new URL(url).pathname;
    calls.push(path);
    if (path.endsWith("/push") && calls.filter(item => item.endsWith("/push")).length === 1) {
      return Response.json({ error: "conflict" }, { status: 409 });
    }
    if (path.endsWith("/pull")) {
      return Response.json({ action: "pull", payload: remote, revision: 4, updatedAt: 100 });
    }
    const body = JSON.parse(String(init.body)) as { baseRevision: number; payload: CloudSyncSnapshot };
    assert.equal(body.baseRevision, 4);
    assert.deepEqual(body.payload.matches.map(item => item.roomId).sort(), ["local", "remote"]);
    return Response.json({ action: "push", revision: 5, updatedAt: 101 });
  });
  t.after(() => Reflect.deleteProperty(globalThis, "window"));

  const result = await pushCloudAccount(value, AbortSignal.timeout(1000));
  assert.equal(result.recovered, true);
  assert.deepEqual(result.account.matches.map(item => item.roomId).sort(), ["local", "remote"]);
  assert.deepEqual(result.account.cloud, { enabled: true, revision: 5, updatedAt: 101 });
});
