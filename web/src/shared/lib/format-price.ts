/** Money as $18.00, two decimals. The currency is fictional. */
export function formatPrice(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}
