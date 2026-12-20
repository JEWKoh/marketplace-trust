#!/usr/bin/env node
// Reads the JSON report of `npm audit --json` and fails on a high or critical advisory (NF-LIC-02).
// Lower advisories are listed with the reason recorded in scripts/audit-accepted.json (name -> reason).
// Nothing here upgrades a package (NF-SEC-16). Usage: node scripts/check-audit.mjs <report.json>
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const BLOCKING = new Set(["high", "critical"]);

export function checkAuditReport(report, { accepted }) {
  const failures = [];
  const recorded = [];
  if (!report || typeof report !== "object" || report.error || typeof report.vulnerabilities !== "object" || report.vulnerabilities === null) {
    return { ok: false, failures: [{ name: "report", severity: "unknown", reason: "The audit report is missing or unreadable" }], recorded };
  }
  for (const [name, entry] of Object.entries(report.vulnerabilities)) {
    const severity = entry?.severity ?? "unknown";
    if (BLOCKING.has(severity)) failures.push({ name, severity });
    else recorded.push({ name, severity, reason: Object.hasOwn(accepted, name) ? accepted[name] : null });
  }
  recorded.sort((a, b) => a.name.localeCompare(b.name));
  failures.sort((a, b) => a.name.localeCompare(b.name));
  return { ok: failures.length === 0, failures, recorded };
}

function main() {
  const file = process.argv[2];
  if (!file) {
    console.error("Usage: node scripts/check-audit.mjs <report.json>");
    process.exit(2);
  }
  let report = null;
  try {
    report = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    report = null;
  }
  const acceptedPath = path.join(path.dirname(fileURLToPath(import.meta.url)), "audit-accepted.json");
  const result = checkAuditReport(report, { accepted: JSON.parse(fs.readFileSync(acceptedPath, "utf8")) });
  for (const r of result.recorded) console.log(`${r.severity} ${r.name}: ${r.reason ?? "no reason recorded yet"}`);
  for (const f of result.failures) console.log(`FAIL ${f.severity} ${f.name}${f.reason ? `: ${f.reason}` : ""}`);
  if (!result.ok) process.exit(1);
  console.log(`audit report ok: ${result.recorded.length} advisories below high`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
