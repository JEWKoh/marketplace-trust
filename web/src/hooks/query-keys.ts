/**
 * TanStack Query keys, one factory per resource (NF-ST-01). `all` is the list key and `one` starts with it,
 * so invalidating a list reaches its items. Resources are added with the Part that fetches them.
 */
function resource<Name extends string>(name: Name) {
  return {
    all: () => [name] as const,
    one: (id: string) => [name, id] as const,
  };
}

export const queryKeys = {
  serviceHealth: resource("service-health"),
  cartPrices: resource("cart-prices"),
  moderationQueue: resource("moderation-queue"),
  inbox: resource("inbox"),
  reviewStatus: resource("review-status"),
  ownedItemStatus: resource("owned-item-status"),
};
