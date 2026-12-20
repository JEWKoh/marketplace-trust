import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  checkFeatureImports,
  checkNoClickableNonInteractive,
  checkNoFetchInComponents,
  checkTestQueries,
  checkWebSource,
  collectWebFiles,
} from "../../scripts/check-web-source.mjs";

const webRoot = path.resolve(import.meta.dirname, "..", "..");
const file = (filePath: string, text: string) => ({ path: filePath, text });

describe("clickable elements (NF-A11Y-06)", () => {
  it("T-A11Y-009 a click handler on a div or span fails", () => {
    const div = file("src/shared/ui/Bad.tsx", 'export const Bad = () => <div className="card" onClick={() => go()}>Open</div>;\n');
    const span = file("src/shared/ui/Bad2.tsx", "export const Bad2 = () => <span onClick={handle}>Open</span>;\n");
    const multiline = file("src/shared/ui/Bad3.tsx", "export const Bad3 = () => (\n  <li\n    id=\"a\"\n    onClick={() => set(a > b ? 1 : 2)}\n  >x</li>\n);\n");
    for (const bad of [div, span, multiline]) {
      const result = checkNoClickableNonInteractive([bad]);
      expect(result.ok, bad.path).toBe(false);
      expect(result.failures[0]?.file).toBe(bad.path);
    }
  });

  it("T-A11Y-009 buttons, links, inputs and components with onClick pass", () => {
    const good = file(
      "src/shared/ui/Good.tsx",
      "export const Good = () => (\n  <div>\n    <button type=\"button\" onClick={a}>Go</button>\n    <a href=\"/x\" onClick={b}>Link</a>\n    <input onClick={c} />\n    <Widget onClick={d} />\n    <div onKeyDown={e}>text</div>\n  </div>\n);\n",
    );
    expect(checkNoClickableNonInteractive([good]).failures).toEqual([]);
  });

  it("T-A11Y-009 the word onClick in a string or a comment is not a handler", () => {
    const text = '// <div onClick={x}>\nexport const note = "<div onClick={x}>";\n';
    expect(checkNoClickableNonInteractive([file("src/shared/ui/Note.tsx", text)]).ok).toBe(true);
  });
});

describe("no fetch in components (NF-ZT-09)", () => {
  it("T-ZT-018 fetch in a component, page or feature file fails", () => {
    const cases = [
      file("src/shared/ui/Bad.tsx", 'export function Bad() { void fetch("/api/x"); return null; }\n'),
      file("src/features/browse/components/Card.tsx", "export function Card() { window.fetch(url); return null; }\n"),
      file("src/app/page.tsx", "export default async function Page() { await fetch(url); return null; }\n"),
      file("src/features/browse/components/Old.tsx", "export function Old() { new XMLHttpRequest(); return null; }\n"),
    ];
    for (const bad of cases) expect(checkNoFetchInComponents([bad]).ok, bad.path).toBe(false);
  });

  it("T-ZT-018 hooks, server clients and route handlers may use fetch", () => {
    const allowed = [
      file("src/hooks/use-thing.ts", "export const load = () => fetch(url);\n"),
      file("src/server/clients/service-call.ts", "export const call = () => fetch(url);\n"),
      file("src/app/api/thing/route.ts", "export const POST = () => fetch(url);\n"),
      file("src/shared/ui/Ok.test.tsx", "globalThis.fetch = stub;\n"),
    ];
    expect(checkNoFetchInComponents(allowed).failures).toEqual([]);
  });
});

describe("feature folders import through index.ts (NF-ZT-10)", () => {
  it("T-ZT-019 a deep import of another feature fails, in relative and alias form", () => {
    const relative = file("src/features/cart/components/Cart.tsx", 'import { Card } from "../../browse/components/Card";\n');
    const alias = file("src/features/cart/components/Cart2.tsx", 'import { Card } from "@/features/browse/components/Card";\n');
    const fromApp = file("src/app/page.tsx", 'import { Card } from "@/features/browse/components/Card";\n');
    for (const bad of [relative, alias, fromApp]) expect(checkFeatureImports([bad]).ok, bad.path).toBe(false);
  });

  it("T-ZT-019 the index of another feature and the own files pass", () => {
    const files = [
      file("src/features/cart/components/Cart.tsx", 'import { Card } from "@/features/browse";\nimport { Row } from "./Row";\nimport { x } from "../hooks/x";\n'),
      file("src/features/cart/components/Cart2.tsx", 'import { Card } from "../../browse/index";\n'),
      file("src/app/page.tsx", 'import { Card } from "@/features/browse";\n'),
    ];
    expect(checkFeatureImports(files).failures).toEqual([]);
  });
});

describe("component tests query by role or label (NF-A11Y-07)", () => {
  it("T-A11Y-011 getByTestId and querySelector are each refused", () => {
    const byId = file("src/shared/ui/A.test.tsx", 'screen.getByTestId("x");\n');
    const allByIds = file("src/shared/ui/B.test.tsx", 'await screen.findAllByTestId("x");\n');
    const selector = file("src/shared/ui/C.test.tsx", 'container.querySelector(".card");\n');
    const selectorAll = file("src/shared/ui/D.test.tsx", 'document.querySelectorAll("div");\n');
    for (const bad of [byId, allByIds, selector, selectorAll]) expect(checkTestQueries([bad]).ok, bad.path).toBe(false);
    const both = file("src/shared/ui/E.test.tsx", 'screen.getByTestId("x");\ncontainer.querySelector(".card");\n');
    expect(checkTestQueries([both]).failures).toHaveLength(2);
  });

  it("T-A11Y-011 role, label and text queries pass", () => {
    const good = file("src/shared/ui/F.test.tsx", 'screen.getByRole("button", { name: "Go" });\nscreen.getByLabelText("Email");\nscreen.getByText("Hi");\n');
    expect(checkTestQueries([good]).failures).toEqual([]);
  });
});

describe("the real web source", () => {
  it("T-ZT-018 T-ZT-019 T-A11Y-009 T-A11Y-011 every rule holds for web/src", () => {
    const files = collectWebFiles(webRoot);
    expect(files.some((f: { path: string }) => f.path.startsWith("src/shared/ui/"))).toBe(true);
    expect(checkWebSource(files).failures).toEqual([]);
  });
});
