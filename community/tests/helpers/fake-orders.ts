import { AppError } from "../../src/domain/errors.js";
import type { OrdersClient } from "../../src/domain/ports.js";

/** The fake of orders. It knows which buyer may review which listing, and it can be switched off. */
export class FakeOrders implements OrdersClient {
  private readonly allowed = new Set<string>();
  readonly calls: { buyerId: string; listingId: string }[] = [];
  down = false;

  /** Gives the buyer a confirmed order for the listing. */
  confirm(buyerId: string, listingId: string): void {
    this.allowed.add(`${buyerId}/${listingId}`);
  }

  async eligible(buyerId: string, listingId: string): Promise<boolean> {
    this.calls.push({ buyerId, listingId });
    if (this.down) throw new AppError("E_UPSTREAM");
    return this.allowed.has(`${buyerId}/${listingId}`);
  }
}
