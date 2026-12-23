// Prices are compared in US dollars, since a visitor gives one budget to every workshop.
// A workshop that charges in another currency shows its own price first.

export function amount(value, currency) {
  return new Intl.NumberFormat("en", { style: "currency", currency, currencyDisplay: "narrowSymbol", maximumFractionDigits: 0 }).format(value);
}

/**
 * An offer's price in words: "$215", or "Rp 1,850,000 (about $113)". With priceFrom it is
 * only where the workshop starts, and says so: "from $215".
 */
export function priceOf({ price, localPrice, currency, priceFrom = false }) {
  return (priceFrom ? "from " : "") + (localPrice && currency ? `${amount(localPrice, currency)} (about $${price})` : `$${price}`);
}
