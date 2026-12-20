import type { ItemStatus } from "./ports.js";

/**
 * Moves that moderation may make on the internal status endpoint (SPEC.md section 5.5): held to published or
 * blocked, blocked to published, published to blocked. Pending is still being scored and cannot be moved.
 */
const allowed: Record<ItemStatus, readonly ItemStatus[]> = {
  pending: [],
  held: ["published", "blocked"],
  blocked: ["published"],
  published: ["blocked"],
};

export function canTransition(from: ItemStatus, to: ItemStatus): boolean {
  return allowed[from].includes(to);
}
