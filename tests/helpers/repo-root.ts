import path from "node:path";
import fs from "node:fs";

export const repoRoot = path.resolve(import.meta.dirname, "..", "..");

export function readRepoFile(relativePath: string): string {
  return fs.readFileSync(path.join(repoRoot, relativePath), "utf8");
}
