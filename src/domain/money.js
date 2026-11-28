/**
 * Converts an amount to RON. Returns null when the amount is unknown, or when
 * the currency is not RON and no rate was stored.
 */
export function toRon(amount, currency = 'RON', rateToRon = null) {
  if (amount == null || Number.isNaN(amount)) return null;
  if (!currency || currency === 'RON') return amount;
  if (rateToRon == null || !(rateToRon > 0)) return null;
  return amount * rateToRon;
}

export const entryRon = (e) => toRon(e.amount, e.currency, e.rateToRon);
