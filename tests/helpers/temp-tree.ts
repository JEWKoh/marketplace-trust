import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const created: string[] = [];

/** Writes a tree of files under a new temporary folder and returns the folder. */
export function makeTree(files: Record<string, string>): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "mt-fixture-"));
  created.push(root);
  for (const [relativePath, text] of Object.entries(files)) {
    const target = path.join(root, relativePath);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, text);
  }
  return root;
}

export function removeTrees(): void {
  for (const root of created.splice(0)) {
    fs.rmSync(root, { recursive: true, force: true });
  }
}
