import { AppError } from "../domain/errors.js";
import type { ModerationClient, QueueItem } from "../domain/ports.js";
import { queueItemResponse } from "../domain/schemas.js";
import { callService, defaultTimeoutMs } from "./service-call.js";

export interface ModerationClientOptions {
  baseUrl: string;
  token: string;
  fetchImpl?: typeof fetch;
}

/** Sends queue items to moderation with the community_to_moderation token. The token fixes the source service (SPEC.md section 6.3). */
export class HttpModerationClient implements ModerationClient {
  constructor(private readonly options: ModerationClientOptions) {}

  async submit(item: QueueItem): Promise<void> {
    const result = await callService({
      baseUrl: this.options.baseUrl,
      token: this.options.token,
      path: "/internal/v1/queue",
      method: "POST",
      body: item,
      schema: queueItemResponse,
      timeoutMs: defaultTimeoutMs,
      ...(this.options.fetchImpl ? { fetchImpl: this.options.fetchImpl } : {}),
    });
    if (result.kind !== "ok") throw new AppError("E_UPSTREAM");
  }
}
