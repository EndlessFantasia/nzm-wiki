import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { pruneExportedPngs } from "./prune-exported-pngs";
import { runContentSync } from "./sync-content";
import { isS4SeasonTalentDraft } from "./static-build-config";
import { assertStaticExport, normalizeExportedSegments } from "./static-export-check";

// 每次构建唯一的站点版本号：桌面端用它判断页面是否落后于线上部署（components/DesktopUpdateNotice.tsx）
function resolveSiteVersion() {
  let commit = "local";
  try {
    commit = execSync("git rev-parse --short HEAD", { encoding: "utf8" }).trim();
  } catch {}
  return `${commit}-${Date.now().toString(36)}`;
}

try {
  // Child processes must always use published content, even from a dev shell.
  process.env.NODE_ENV = "production";
  const siteVersion = resolveSiteVersion();
  console.log("[START] Preparing for static build...");
  runContentSync();
  execSync("tsx scripts/check-published.ts", { stdio: "inherit" });
  execSync("tsx scripts/generate-sitemap.ts", { stdio: "inherit" });

  // Next cleans production output and types itself, retaining .next/cache.
  // tsconfig.build.json excludes dev route validators; no source directories move.
  console.log("[BUILD] Running Next.js static export...");
  execSync("next build", {
    stdio: "inherit",
    env: { ...process.env, NEXT_PUBLIC_SITE_VERSION: siteVersion },
  });
  if (process.platform === "win32") {
    const count = normalizeExportedSegments(path.resolve("out"));
    console.log(`[EXPORT] Normalized ${count} Windows prefetch paths.`);
  }
  console.log(`[EXPORT] Verified ${assertStaticExport()} published pages and the active Next config.`);
  fs.writeFileSync(path.resolve("out/site-version.json"), JSON.stringify({ version: siteVersion }));
  console.log(`[VERSION] Site version ${siteVersion}`);

  if (isS4SeasonTalentDraft()) {
    // Prune only the exported copy; public assets remain available in dev.
    const outputDir = path.resolve("out");
    const draftAssets = path.resolve(outputDir, "webp/images/season-talents/s4");
    if (!draftAssets.startsWith(`${outputDir}${path.sep}`)) throw new Error("Invalid static asset output path");
    fs.rmSync(draftAssets, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
  const { removed, bytes } = pruneExportedPngs();
  console.log(`[EXPORT] Omitted ${removed} PNG copies with WebP mirrors (${(bytes / 1024 / 1024).toFixed(1)} MiB).`);
  console.log("[SUCCESS] Build completed successfully.");
} catch (error) {
  console.error("\n[ERROR] Build failed.");
  console.error(error);
  process.exitCode = 1;
}
