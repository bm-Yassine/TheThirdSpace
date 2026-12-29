/**
 * Demo mode: runs the app against a seeded in-memory store with a signed-in
 * demo user and no Firebase. Lets someone click through every screen — profile,
 * approvals, chat, ratings — without creating an account, which is what a
 * portfolio visitor should be able to do.
 */
export const DEMO_MODE = process.env.EXPO_PUBLIC_DEMO_MODE === 'true';

/**
 * Set by `npm run local`, never in Vercel: the app against a throwaway database
 * on this machine, with the real rules and the real server code.
 */
export const LOCAL_PROJECT =
  process.env.EXPO_PUBLIC_LOCAL_DATABASE === 'true' ? 'demo-thirdspace' : null;

/**
 * Whether hosts can charge. Off for launch: holding other people's ticket money
 * can need a licence. Everything behind it is built and tested; to open it, set
 * this in Vercel and allow a price in firestore.rules. The demo shows it.
 */
export const PAID_ACTIVITIES = DEMO_MODE || process.env.EXPO_PUBLIC_PAID_ACTIVITIES === 'true';

/** Stripe publishable key; when absent the payment screen runs in demo mode. */
export const STRIPE_PUBLISHABLE_KEY = process.env.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY || '';

/** Base URL of the payments API (Vercel serverless functions). */
export const PAYMENTS_API_BASE_URL =
  process.env.EXPO_PUBLIC_PAYMENTS_API_BASE_URL || '/api';

export const STRIPE_ENABLED = Boolean(STRIPE_PUBLISHABLE_KEY);

/**
 * Where the map opens when there are no located events to centre on.
 * Paris — the app's launch city.
 */
export const DEFAULT_MAP_CENTER = { latitude: 48.8566, longitude: 2.3522 };

/**
 * Canonical public URL, used to build shareable event links.
 * Falls back to the browser's own origin on web so preview deploys share
 * links that point at themselves rather than at production.
 */
export const PUBLIC_SITE_URL =
  process.env.EXPO_PUBLIC_SITE_URL || 'https://thethirdspaceapp.com';
