import { AppError } from "../../src/domain/errors.js";
import type { OwnerClient, OwnerStatusChange, SourceService, SourceType } from "../../src/domain/ports.js";

export interface OwnerCall {
  sourceService: SourceService;
  sourceType: SourceType;
  sourceId: string;
  status: OwnerStatusChange;
}

/** The fake of the owner services. It keeps what it was asked and can refuse, per service or for all. */
export class FakeOwners implements OwnerClient {
  readonly calls: OwnerCall[] = [];
  /** The services that answer E_UPSTREAM, as an unreachable service would. */
  readonly down = new Set<SourceService>();

  async setStatus(item: { sourceService: SourceService; sourceType: SourceType; sourceId: string }, status: OwnerStatusChange): Promise<void> {
    this.calls.push({ ...item, status });
    if (this.down.has(item.sourceService)) throw new AppError("E_UPSTREAM");
  }
}
