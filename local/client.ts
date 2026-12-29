/**
 * The app's own data layer, running outside a browser.
 *
 * Tests go through the same code the screens call, so what passes here is what
 * a person's tap does: the real queries and writes, against the real rules and
 * the real server functions.
 */
import Module from 'node:module';

import { assertLocal, pretendSecrets } from './server';

assertLocal();
export const API_PORT = 5056;

Object.assign(process.env, {
  EXPO_PUBLIC_LOCAL_DATABASE: 'true',
  EXPO_PUBLIC_DEMO_MODE: 'false',
  EXPO_PUBLIC_FIREBASE_API_KEY: 'local-only',
  EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN: '127.0.0.1',
  EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: '0',
  EXPO_PUBLIC_FIREBASE_APP_ID: 'local',
  EXPO_PUBLIC_PAYMENTS_API_BASE_URL: `http://127.0.0.1:${API_PORT}/api`,
});
pretendSecrets();

// Only what the data layer touches of React Native.
const stand: Record<string, unknown> = {
  'react-native': { Platform: { OS: 'web', select: (options: any) => options.web ?? options.default } },
  'react-native-get-random-values': {},
  '@react-native-async-storage/async-storage': { default: {}, __esModule: true },
};
const load = (Module as any)._load;
(Module as any)._load = function (name: string, ...rest: unknown[]) {
  return name in stand ? stand[name] : load.call(this, name, ...rest);
};

export const { auth, authService, dataService, db, storage, callApi } =
  require('../Backend/firebase') as typeof import('../Backend/firebase');
export const { getAdminDb } = require('../api/_lib') as typeof import('../api/_lib');

const AUTH = 'http://127.0.0.1:9099';
const PROJECT = process.env.GCLOUD_PROJECT!;
export const PASSWORD = 'local-only-password';

export const emailOf = (name: string) => `${name.toLowerCase()}@example.test`;
export const uids: Record<string, string> = {};

/** Everything gone: accounts, documents. */
export const wipe = async () => {
  const erase = { method: 'DELETE', headers: { Authorization: 'Bearer owner' } };
  await Promise.all([
    fetch(`${AUTH}/emulator/v1/projects/${PROJECT}/accounts`, erase),
    fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, erase),
  ]);
};

/** Presses the link in the newest confirmation email. */
export const openConfirmationLink = async (name: string) => {
  const { oobCodes } = await (await fetch(`${AUTH}/emulator/v1/projects/${PROJECT}/oobCodes`)).json();
  const mail = oobCodes.filter((code: any) => code.email === emailOf(name) && code.requestType === 'VERIFY_EMAIL').pop();
  if (!mail) throw new Error(`No confirmation email for ${name}`);
  await fetch(mail.oobLink);
};

/** Signs up through the app, as the sign-up screen does. */
export const signUp = async (name: string, { confirmed = true } = {}) => {
  const { user } = await authService.signUp(emailOf(name), PASSWORD, name);
  uids[name] = user.uid;
  await dataService.ensureUserProfileFromAuthUser(user, name);
  if (confirmed) {
    // The app sends it without waiting for it.
    for (let tries = 0; ; tries += 1) {
      try {
        await openConfirmationLink(name);
        break;
      } catch (error) {
        if (tries > 20) throw error;
        await new Promise((wait) => setTimeout(wait, 50));
      }
    }
    await as(name);
  }
  return user.uid;
};

/** Everything after this is done by this person. */
export const as = async (name: string | null) => {
  if (auth.currentUser) await authService.signOut();
  if (name) await authService.signIn(emailOf(name), PASSWORD);
};

const HOUR = 3_600_000;
export const inHours = (hours: number) => new Date(Date.now() + hours * HOUR).toISOString();

/** What the Create screen sends when only the required questions are answered. */
export const plan = (title: string, changes: Record<string, unknown> = {}) => ({
  title,
  type: 'Food & Drink',
  description: 'A test.',
  place: {
    location: 'Le Perchoir',
    address: '14 Rue Crespin du Gast, Quartier Saint-Ambroise, 75011 Paris',
    area: 'Quartier Saint-Ambroise, 75011 Paris',
    latitude: 48.86629,
    longitude: 2.38234,
  },
  outdoors: false,
  startsAt: inHours(48),
  durationMinutes: 120,
  maxAttendees: undefined,
  requiresApproval: false,
  cost: 0,
  tags: ['Dinner'],
  music: undefined,
  media: [],
  imageUrl: 'https://images.unsplash.com/photo-1504674900247-0877df9cc836',
  organizer: { uid: auth.currentUser?.uid, name: 'Host', photoURL: null },
  ...changes,
});
