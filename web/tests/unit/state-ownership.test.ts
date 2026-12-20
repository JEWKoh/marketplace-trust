import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const webRoot = path.resolve(import.meta.dirname, "..", "..");
const designPath = path.resolve(webRoot, "..", ".kiro", "specs", "part-1-platform", "design.md");

/** Owner column of design.md section 2.5.3 -> the module in web that holds that kind of state. */
const MODULE_OF_OWNER: Record<string, string> = {
  "The owning service's own tables": "src/server/clients/http-marketplace-client.ts",
  "Server components (fetched on the server)": "src/app/p/[id]/page.tsx",
  "TanStack Query": "src/hooks/query-keys.ts",
  "Zustand (persisted cart only)": "src/store/cart-store.ts",
  "`useState`": "src/features/account/components/SignInForm.tsx",
  "Identity, via the HttpOnly cookie": "src/server/clients/service-call.ts",
};

function ownershipRows(): string[][] {
  const text = fs.readFileSync(designPath, "utf8");
  const start = text.indexOf("#### 2.5.3 State ownership");
  const end = text.indexOf("Rules, each with a test", start);
  return text
    .slice(start, end)
    .split("\n")
    .filter((line) => line.startsWith("|") && !line.startsWith("|---") && !line.startsWith("| State "))
    .map((line) => line.split("|").slice(1, -1).map((cell) => cell.trim()));
}

describe("state ownership (NF-ST-01)", () => {
  it("T-ST-001 every row of the ownership table is matched with a module and the module exists", () => {
    const rows = ownershipRows();
    expect(rows.length).toBe(6);
    for (const row of rows) {
      const owner = row[2] ?? "";
      const module = MODULE_OF_OWNER[owner];
      expect(module, `no module is named for the owner "${owner}"`).toBeTypeOf("string");
      expect(fs.existsSync(path.join(webRoot, module as string)), `${module} does not exist`).toBe(true);
    }
  });

  it("T-ST-001 the modules use the owner they are named for", () => {
    const read = (relative: string): string => fs.readFileSync(path.join(webRoot, relative), "utf8");
    expect(read("src/store/cart-store.ts")).toMatch(/from "zustand/);
    expect(read("src/hooks/query-keys.ts")).toMatch(/Query/);
    expect(read("src/features/account/components/SignInForm.tsx")).toMatch(/useState\(/);
    expect(read("src/features/account/components/SignInForm.tsx")).not.toMatch(/zustand|useQuery/);
  });
});
