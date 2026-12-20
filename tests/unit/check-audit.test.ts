import { describe, expect, it } from "vitest";
import { checkAuditReport } from "../../scripts/check-audit.mjs";

const report = (vulnerabilities: Record<string, { severity: string }>): Record<string, unknown> => ({
  auditReportVersion: 2,
  vulnerabilities,
});

describe("vulnerability audit (NF-LIC-02)", () => {
  it("T-LIC-004 a report with a high advisory fails", () => {
    const result = checkAuditReport(report({ somepkg: { severity: "high" } }), { accepted: {} });
    expect(result.ok).toBe(false);
    expect(result.failures[0]).toMatchObject({ name: "somepkg", severity: "high" });
  });

  it("T-LIC-004 a critical advisory fails and an unreadable report fails", () => {
    expect(checkAuditReport(report({ a: { severity: "critical" } }), { accepted: {} }).ok).toBe(false);
    expect(checkAuditReport({ error: { code: "ENOTFOUND" } }, { accepted: {} }).ok).toBe(false);
    expect(checkAuditReport(null, { accepted: {} }).ok).toBe(false);
  });

  it("T-LIC-004 a clean report passes and moderate advisories are listed with their recorded reason", () => {
    expect(checkAuditReport(report({}), { accepted: {} }).ok).toBe(true);
    const result = checkAuditReport(report({ semver: { severity: "moderate" }, other: { severity: "low" } }), {
      accepted: { semver: "Only reached by test tooling, recorded in DECISIONS.md" },
    });
    expect(result.ok).toBe(true);
    expect(result.recorded).toEqual([
      { name: "other", severity: "low", reason: null },
      { name: "semver", severity: "moderate", reason: "Only reached by test tooling, recorded in DECISIONS.md" },
    ]);
  });
});
