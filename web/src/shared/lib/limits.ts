/** Numbers copied unchanged from SPEC.md section 4. */
export const fieldCaps = { email: 254, title: 80, description: 2000 } as const;
export const priceRangeCents = { min: 100, max: 1000000 } as const;
export const cartLimits = { lines: 10, quantity: 10 } as const;
export const accountCaps = { name: 60, passwordMin: 12, passwordMax: 128 } as const;
export const messageCaps = { body: 1000 } as const;
export const reviewCaps = { body: 1000 } as const;
