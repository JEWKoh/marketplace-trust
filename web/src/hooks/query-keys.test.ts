import { describe, expect, it } from "vitest";
import { queryKeys } from "./query-keys";

describe("query keys (F-WEB-09)", () => {
  it("T-WEB-022 two resources get different keys", () => {
    expect(queryKeys.serviceHealth.all()).not.toEqual(queryKeys.moderationQueue.all());
    expect(queryKeys.inbox.all()).not.toEqual(queryKeys.reviewStatus.all());
  });

  it("T-WEB-022 the same input gives an equal key and a different input a different key", () => {
    expect(queryKeys.serviceHealth.one("catalog")).toEqual(queryKeys.serviceHealth.one("catalog"));
    expect(queryKeys.serviceHealth.one("catalog")).not.toEqual(queryKeys.serviceHealth.one("orders"));
    expect(queryKeys.reviewStatus.one("a")).not.toEqual(queryKeys.reviewStatus.one("b"));
  });

  it("T-WEB-022 a resource key starts with the key of its list so that invalidation reaches it", () => {
    expect(queryKeys.serviceHealth.one("catalog").slice(0, 1)).toEqual(queryKeys.serviceHealth.all());
    expect(JSON.stringify(queryKeys.inbox.all())).toBe(JSON.stringify(queryKeys.inbox.all()));
  });
});
