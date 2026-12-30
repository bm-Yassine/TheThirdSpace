import type { FirebaseApp } from 'firebase/app';
import {
  initializeAppCheck,
  ReCaptchaEnterpriseProvider,
  type AppCheck,
  type AppCheckToken,
} from 'firebase/app-check';

/** How long the app waits for Google's script before going on without it. */
export const RECAPTCHA_PATIENCE_MS = 5000;

const recaptchaIsReady = () =>
  typeof (globalThis as any).grecaptcha?.enterprise?.execute === 'function';

/**
 * App Check: every request carries proof that it comes from this site, so a
 * script with the public key gets nowhere once it is enforced. It has to start
 * before anything else touches Firebase, and it loads reCAPTCHA by itself.
 *
 * Firebase's own version waits for that script for ever, and every read waits
 * with it, so a content blocker would leave the whole app loading. Here a
 * blocked or very slow script counts as "no proof", and the request goes out.
 */
export function startAppCheck(app: FirebaseApp, siteKey: string): AppCheck {
  const provider = new ReCaptchaEnterpriseProvider(siteKey) as ReCaptchaEnterpriseProvider & {
    getToken(): Promise<AppCheckToken>;
  };
  const askGoogle = provider.getToken.bind(provider);

  let giveUp: () => void = () => undefined;
  const gaveUp = new Promise<never>((_, reject) => {
    giveUp = () => reject(new Error('reCAPTCHA did not load'));
  });
  // Nobody may be asking at the moment it gives up.
  gaveUp.catch(() => undefined);
  setTimeout(giveUp, RECAPTCHA_PATIENCE_MS);

  provider.getToken = () => (recaptchaIsReady() ? askGoogle() : Promise.race([askGoogle(), gaveUp]));

  const appCheck = initializeAppCheck(app, { provider, isTokenAutoRefreshEnabled: true });
  document.querySelector('script[src*="recaptcha/enterprise"]')?.addEventListener('error', () => giveUp());
  return appCheck;
}
