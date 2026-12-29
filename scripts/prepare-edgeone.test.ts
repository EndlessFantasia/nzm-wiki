import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { checkStagingSpace, prepareEdgeOne } from "./prepare-edgeone";

function fixture(t: test.TestContext) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "nzm-edgeone-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const write = (name: string, data = name) => {
    const file = path.join(root, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, data);
    return file;
  };
  for (const page of ["index", "weapons", "perks", "enemies", "characters", "drops"]) {
    write(`out/${page}.html`);
  }
  write("out/site-version.json", '{"version":"test"}');
  return { root, write };
}

test("EdgeOne shares identical media without restoring drafts or touching generated files", t => {
  const { root, write } = fixture(t);
  const pairs = ["icons/item.png", "webp/敌人/护士.webp", "images/map.jpg", "videos/demo.mp4"]
    .map(name => [write(`public/${name}`, name), write(`out/${name}`, name)]);
  write("public/webp/images/season-talents/s4/draft.webp");
  const index = write("out/search-index.json", "[]");
  write("public/search-index.json", "different");
  const handler = write("edge-functions/api/builds.js");
  const cache = write(".next/cache/temp");
  const intermediate = write(".next/server/app/index.html");
  assert.deepEqual(prepareEdgeOne(root), { files: 12, linked: 4 });
  for (const [source, target] of pairs) {
    assert.equal(fs.statSync(target, { bigint: true }).ino, fs.statSync(source, { bigint: true }).ino);
    assert.deepEqual(fs.readFileSync(target), fs.readFileSync(source));
  }
  assert.ok(!fs.existsSync(path.join(root, "out/webp/images/season-talents/s4/draft.webp")));
  assert.ok(!fs.existsSync(cache) && !fs.existsSync(intermediate));
  assert.equal(fs.readFileSync(index, "utf8"), "[]");
  assert.equal(fs.readFileSync(handler, "utf8"), "edge-functions/api/builds.js");
  assert.deepEqual(prepareEdgeOne(root), { files: 12, linked: 0 });
});

test("EdgeOne rejects missing or empty pages and never replaces differing media", t => {
  const { root, write } = fixture(t);
  fs.unlinkSync(path.join(root, "out/index.html"));
  assert.throws(() => prepareEdgeOne(root), /index\.html/);
  write("out/index.html", "");
  assert.throws(() => prepareEdgeOne(root), /index\.html/);
  write("out/index.html");
  const source = write("public/icons/item.png", "abcd");
  const target = write("out/icons/item.png", "dcba");
  assert.throws(() => prepareEdgeOne(root), /differs from public/);
  assert.equal(fs.readFileSync(source, "utf8"), "abcd");
  assert.equal(fs.readFileSync(target, "utf8"), "dcba");
});

test("EdgeOne requires a full staging copy plus 128 MiB of headroom", () => {
  const MiB = 1024 * 1024;
  assert.throws(() => checkStagingSpace(427 * MiB, 601 * MiB), /EdgeOne staging/);
  assert.throws(() => checkStagingSpace(729 * MiB - 1, 601 * MiB), /EdgeOne staging/);
  checkStagingSpace(729 * MiB, 601 * MiB);
  checkStagingSpace(805 * MiB, 601 * MiB);
});
