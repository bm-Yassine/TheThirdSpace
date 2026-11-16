/**
 * Money, in one place.
 *
 * Prices were formatted separately on five screens, all in US dollars, for an
 * app that launches in Paris and charges through Stripe in whatever currency
 * the server names. One currency, one formatter, one parser — shared with the
 * checkout function so the amount a person is shown and the amount they are
 * charged cannot drift apart.
 *
 * Free of React Native imports so the server and the tests can use it.
 */

export const CURRENCY = 'eur';
export const CURRENCY_SYMBOL = '€';

/** Stripe refuses a card charge below this in euros. */
export const MIN_CHARGE = 0.5;

/** "Free", "€12" or "€12.50" — no ".00" on round prices. */
export const formatPrice = (amount: number | string | null | undefined): string => {
  const value = Number(amount || 0);
  if (!Number.isFinite(value) || value <= 0) return 'Free';
  return `${CURRENCY_SYMBOL}${Number.isInteger(value) ? value : value.toFixed(2)}`;
};

/** Always two decimals, for a checkout total. */
export const formatTotal = (amount: number | string | null | undefined): string => {
  const value = Number(amount || 0);
  return `${CURRENCY_SYMBOL}${(Number.isFinite(value) ? Math.max(value, 0) : 0).toFixed(2)}`;
};

export type ParsedPrice =
  | { ok: true; amount: number }
  | { ok: false; reason: 'invalid' | 'too-small' };

/**
 * Reads what an organizer typed into the price field.
 *
 * Forgiving about how people write money — "12", "12.5", "12,50", "€12",
 * "12 €", "free" — and strict about what it means: an unreadable entry is an
 * error rather than silently becoming free, which is how a host would end up
 * running a paid event for nothing.
 */
export const parsePrice = (text: string | null | undefined): ParsedPrice => {
  const raw = (text ?? '').trim().toLowerCase();
  if (raw === '' || raw === 'free' || raw === 'gratuit') return { ok: true, amount: 0 };

  const cleaned = raw.replace(/€|eur(os?)?/g, '').replace(/\s+/g, '').replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return { ok: false, reason: 'invalid' };

  const amount = Number(cleaned);
  if (amount === 0) return { ok: true, amount: 0 };
  if (amount < MIN_CHARGE) return { ok: false, reason: 'too-small' };
  return { ok: true, amount };
};

/** Euros to cents, the unit Stripe charges in. */
export const toMinorUnits = (amount: number): number => Math.round(amount * 100);
