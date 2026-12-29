/**
 * Where someone was before we asked them to sign in, so that afterwards they
 * are back at the activity they wanted to join, or the page an email opened.
 */
const ON_THE_WAY = new Set(['/', '/login', '/onboarding', '/legal']);
const HOME = '/home';

let place = HOME;

export const rememberPlace = (
  pathname: string,
  params: Record<string, string | string[] | undefined> = {}
): void => {
  if (ON_THE_WAY.has(pathname)) return;
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    const one = Array.isArray(value) ? value[0] : value;
    if (one) query.set(key, one);
  }
  const text = query.toString();
  place = text ? `${pathname}?${text}` : pathname;
};

export const placeToReturnTo = (): string => place;
