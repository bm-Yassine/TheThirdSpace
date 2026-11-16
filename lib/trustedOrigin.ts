/**
 * Which origins the server will send a person back to.
 *
 * The checkout function takes a return address from the request so that a
 * preview deployment returns to itself rather than to production. Taken on
 * trust, that is an open redirect with a real payment in the middle of it: a
 * crafted request could produce a genuine Stripe page that hands the buyer to
 * someone else's site afterwards.
 *
 * Pure, so the allowlist is tested rather than assumed.
 */

export const PRODUCTION_ORIGIN = 'https://thethirdspaceapp.com';

/** Production, this project's own Vercel deployments, and local development. */
export const isTrustedOrigin = (value: string | undefined | null): boolean => {
  if (!value) return false;

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }

  // An origin only: anything with a path, query or credentials is not one.
  if (url.username || url.password) return false;
  if (url.pathname !== '/' || url.search || url.hash) return false;

  const { protocol, hostname } = url;

  if (protocol === 'http:') {
    return hostname === 'localhost' || hostname === '127.0.0.1';
  }
  if (protocol !== 'https:') return false;

  if (hostname === 'thethirdspaceapp.com' || hostname === 'www.thethirdspaceapp.com') {
    return true;
  }

  // Vercel names this project's deployments third-space-<id>-<team>.vercel.app
  // and third-space-app[-git-<branch>-<team>].vercel.app.
  return /^third-space-[a-z0-9-]+\.vercel\.app$/.test(hostname);
};

/**
 * The first trustworthy candidate, falling back to production — never to the
 * untrusted value itself.
 */
export const trustedOrigin = (
  requested: unknown,
  originHeader: string | undefined,
  hostHeader: string | undefined
): string => {
  const candidates = [
    typeof requested === 'string' ? requested : undefined,
    originHeader,
    hostHeader ? `https://${hostHeader}` : undefined,
  ];

  for (const candidate of candidates) {
    if (isTrustedOrigin(candidate)) {
      return new URL(candidate as string).origin;
    }
  }
  return PRODUCTION_ORIGIN;
};
