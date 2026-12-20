import { type ChildProcess, execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const webRoot = path.resolve(import.meta.dirname, "..", "..");
const nextBin = path.join(webRoot, "node_modules", "next", "dist", "bin", "next");

// Generated here, never read from a file. Each value is unique so that a leak can be traced.
const tokens: Record<string, string> = Object.fromEntries(
  ["IDENTITY", "CATALOG", "COMMUNITY", "ORDERS", "MODERATION"].map((name) => [`TOKEN_WEB_TO_${name}`, `canary-${name.toLowerCase()}-${crypto.randomUUID()}${crypto.randomUUID()}`]),
);
const env: NodeJS.ProcessEnv = { ...process.env, NODE_ENV: "production", ...tokens, WEB_ORIGIN: "http://127.0.0.1:3000" };

function walk(dir: string, found: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, found);
    else found.push(full);
  }
  return found;
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      server.close(() => (typeof address === "object" && address !== null ? resolve(address.port) : reject(new Error("no port"))));
    });
  });
}

let server: ChildProcess | undefined;
let origin = "";

beforeAll(async () => {
  execFileSync(process.execPath, [nextBin, "build"], { cwd: webRoot, env, stdio: "pipe" });
  const port = await freePort();
  origin = `http://127.0.0.1:${port}`;
  server = spawn(process.execPath, [nextBin, "start", "--hostname", "127.0.0.1", "--port", String(port)], { cwd: webRoot, env, stdio: "ignore" });
  await vi.waitFor(async () => {
    const response = await fetch(`${origin}/`);
    expect(response.status).toBe(200);
  }, { timeout: 60000, interval: 250 });
}, 240000);

afterAll(() => {
  server?.kill("SIGTERM");
});

describe("the built web app (F-WEB-20, NF-SEC-08)", () => {
  it("T-WEB-046 no token value is in the client bundle or the server output of the build", () => {
    const files = [...walk(path.join(webRoot, ".next", "static")), ...walk(path.join(webRoot, ".next", "server"))].filter((f) => !/\.(png|ico|woff2?|map)$/.test(f));
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const text = fs.readFileSync(file, "utf8");
      for (const [name, value] of Object.entries(tokens)) expect(text.includes(value), `${name} found in ${path.relative(webRoot, file)}`).toBe(false);
    }
  });

  it("T-WEB-046 no token value is in the page output, the headers or the not-found page", async () => {
    for (const url of ["/", "/p/not-a-uuid", "/p/6f1c6d62-9d56-4d4b-8d3e-1f2f6e2a9b11", "/no-such-page"]) {
      const response = await fetch(`${origin}${url}`);
      const text = (await response.text()) + JSON.stringify([...response.headers.entries()]);
      for (const [name, value] of Object.entries(tokens)) expect(text.includes(value), `${name} found in ${url}`).toBe(false);
    }
  });

  it("T-SEC-014 the running app sends the security headers on the home page", async () => {
    const response = await fetch(`${origin}/`);
    const csp = response.headers.get("content-security-policy") ?? "";
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("referrer-policy")).toBeTruthy();
    expect(response.headers.get("x-powered-by")).toBeNull();
    const html = await response.text();
    const nonce = /'nonce-([^']+)'/.exec(csp)?.[1];
    expect(nonce).toBeTruthy();
    expect(html).toContain(`nonce="${nonce}"`);
    expect(html).toContain("Demo store: no real payments, sample data");
  });

  it("T-ZT-016 a bad id shows the not-found page and a UUID shows the unavailable state", async () => {
    // The status stays 200 here: loading.tsx (UIUX.md section 5) makes Next stream the page, see DECISIONS.md D-53.
    expect(await (await fetch(`${origin}/p/not-a-uuid`)).text()).toContain("We could not find that page.");
    const ok = await fetch(`${origin}/p/6f1c6d62-9d56-4d4b-8d3e-1f2f6e2a9b11`);
    expect(await ok.text()).toContain("This part of the store is not available right now.");
  });
});
