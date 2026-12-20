import { AppError } from "../../src/domain/errors.js";
import type { ModerationClient, QueueItem } from "../../src/domain/ports.js";

/** The fake of moderation, which does not exist yet. It keeps what it accepted and can be switched off. */
export class FakeModeration implements ModerationClient {
  readonly items: QueueItem[] = [];
  calls = 0;
  down = false;

  async submit(item: QueueItem): Promise<void> {
    this.calls += 1;
    if (this.down) throw new AppError("E_UPSTREAM");
    if (!this.items.some((i) => i.sourceId === item.sourceId)) this.items.push(item);
  }
}
