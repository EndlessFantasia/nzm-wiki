import { existsSync, readFileSync, writeFileSync } from "node:fs";

// Avoid invalidating Next's module cache when the projection hasn't changed.
export function writeGenerated(file: string, content: string) {
  if (!existsSync(file) || readFileSync(file, "utf8") !== content) writeFileSync(file, content);
}
