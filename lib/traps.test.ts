import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import { canLearn, restoreTech, toggleTech } from "./trap-tech";
import { trapTechTree as tree } from "./trap-tech-data";

const all = tree.nodes.map(node => node.id);

test("三路前置按已激活节点数判断，重放存档不会让分支互相越级", () => {
  assert.equal(tree.nodes.length, 45);
  assert.equal(new Set(all).size, 45);
  assert.equal(tree.nodes.reduce((s, n) => s + n.cost, 0), 13500);
  assert.equal(restoreTech(tree, [...all].reverse()).size, 45);
  for (const node of tree.nodes) {
    assert.ok(existsSync("public" + node.icon));
    assert.ok(node.description.length > 3);
    assert.equal(node.previous, node.step === 1 ? 0 : node.id - 1);
    assert.equal(node.id, 20000 + node.branch * 100 + node.step);
  }
  const partial = restoreTech(tree, [20101, 20102, 20103, 20104, 20202, 20401]);
  assert.deepEqual([...partial], [20101, 20102]);
  const third = tree.nodes[2];
  assert.equal(canLearn(third, partial), false);
  const advanced = restoreTech(tree, [20101, 20102, 20103, 20104, 20201]);
  assert.equal(advanced.size, 5);
  assert.equal(toggleTech(tree, advanced, tree.nodes[15]).size, 2);
  assert.equal(restoreTech(tree, [20101, 20103, 20201, 20203, 20301, 20303]).size, 3);
  assert.equal(restoreTech(tree, null).size, 0);
});
