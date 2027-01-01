import { execSync } from "node:child_process";
import path from "node:path";
import { pathToFileURL } from "node:url";

// Rebuild derived files from local site content and committed locks only.
// Imports, lock refreshes and preview publishing require a separate review.
export const CONTENT_SYNC_STEPS = [
  ["更新超限跨页关联", "pnpm overlimit project"],
  ["更新属性与乘区索引", "pnpm num-modifier:project"],
  ["更新搜索索引与武器统计", "pnpm index"],
] as const;

export function runContentSync(execute: (command: string) => void = command => execSync(command, { stdio: "inherit", windowsHide: true })) {
  for (const [index, [label, command]] of CONTENT_SYNC_STEPS.entries()) {
    console.log(`\n[${index + 1}/${CONTENT_SYNC_STEPS.length}] ${label} (${command})`);
    execute(command);
  }
  console.log("\n派生文件已同步。");
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try { runContentSync(); }
  catch (error) { console.error(error); process.exitCode = 1; }
}
