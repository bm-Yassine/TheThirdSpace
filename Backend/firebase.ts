// backend/firebase.ts
import 'react-native-get-random-values';
import { Platform } from 'react-native';
import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  connectAuthEmulator,
  getAuth,
  initializeAuth,
  type Auth,
  signInWithEmailAndPassword,
  signInWithCredential,
  getAdditionalUserInfo,
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
  sendEmailVerification,
  reauthenticateWithCredential,
  EmailAuthProvider,
  deleteUser,
  reload,
  onAuthStateChanged,
  type User,
} from 'firebase/auth';
// 'firebase/auth/react-native' can be missing type declarations in some setups (TS); require dynamically and type as any
let getReactNativePersistence: any;
try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  getReactNativePersistence = require('firebase/auth/react-native').getReactNativePersistence;
} catch (e) {
  getReactNativePersistence = undefined;
}
import {
  connectFirestoreEmulator,
  getFirestore,
  initializeFirestore,
  collection,
  collectionGroup,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteField,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  increment,
  serverTimestamp,
  writeBatch,
  type DocumentData,
  type Unsubscribe,
  type WriteBatch,
} from 'firebase/firestore';
import { connectStorageEmulator, getStorage } from 'firebase/storage';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { isUnread } from '../lib/unread';
import { DEMO_MODE, LOCAL_PROJECT, PAYMENTS_API_BASE_URL, RECAPTCHA_SITE_KEY } from '../lib/config';
import type { ModerationAction, ModerationQueue } from '../lib/moderation';
import type { Personality } from '../lib/personality';
import { demoService } from '../lib/demoService';
import type { Trends } from '../lib/trends';
import { startAppCheck } from '../lib/appCheck';
import { withTimeout } from '../lib/async';
import { DEFAULT_EVENT_DURATION_MINUTES, getEventStart, hasEventEnded, toMillis } from '../lib/eventTime';
import type { Attendee, AttendeeStatus, Rating, ReputationSummary } from '../lib/types';
import type { AppNotification } from '../lib/notificationCopy';
import { DAILY, DAY_MS, DailyLimitError, type DailyKind } from '../lib/limits';
import type { SignalRow } from '../lib/habits';
import { normalizeStatus } from '../lib/participation';
import { fullPlace, publicPlace, type ExactPlace } from '../lib/place';

/**
 * Firebase client configuration.
 *
 * These values are not secrets. A Firebase web app ships them in its JavaScript
 * bundle by necessity, so they are readable from any deployed site — the API
 * key identifies the project, it does not grant access to it. What actually
 * protects the data is Firestore and Storage security rules, plus API key
 * restrictions in the Google Cloud console.
 *
 * They are read from the environment rather than hardcoded so the repository
 * does not publish them itself, which is what automated key scanners flag.
 */
const readConfigValue = (name: string, value: string | undefined): string => {
  if (value) return value;
  throw new Error(
    `Missing ${name}. Copy .env.example to .env.local and fill in the Firebase ` +
      'values from the Firebase console (Project settings → Your apps → SDK setup). ' +
      'On Vercel, add them as environment variables and redeploy.'
  );
};

const firebaseConfig = {
  apiKey: readConfigValue(
    'EXPO_PUBLIC_FIREBASE_API_KEY',
    process.env.EXPO_PUBLIC_FIREBASE_API_KEY
  ),
  authDomain: readConfigValue(
    'EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN',
    process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN
  ),
  projectId:
    LOCAL_PROJECT ??
    readConfigValue('EXPO_PUBLIC_FIREBASE_PROJECT_ID', process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID),
  storageBucket: readConfigValue(
    'EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET',
    process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET
  ),
  messagingSenderId: readConfigValue(
    'EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID',
    process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID
  ),
  appId: readConfigValue('EXPO_PUBLIC_FIREBASE_APP_ID', process.env.EXPO_PUBLIC_FIREBASE_APP_ID),
  measurementId: process.env.EXPO_PUBLIC_FIREBASE_MEASUREMENT_ID,
};

export const googleClientIds = {
  webClientId: process.env.EXPO_PUBLIC_WEB_CLIENT_ID || '',
  iosClientId: process.env.EXPO_PUBLIC_IOS_CLIENT_ID || '',
  androidClientId: process.env.EXPO_PUBLIC_ANDROID_CLIENT_ID || '',
};

// Initialize Firebase
const firstTime = !getApps().length;
const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

// Before anything else touches Firebase. There is no page to load reCAPTCHA into
// while the site is being built.
if (firstTime && RECAPTCHA_SITE_KEY && Platform.OS === 'web' && typeof document !== 'undefined') {
  startAppCheck(app, RECAPTCHA_SITE_KEY);
}

// Analytics is web-only, skip in React Native
// const analytics = Platform.OS === 'web' ? getAnalytics(app) : null;

// Proper RN persistence (web uses IndexedDB automatically)
let auth: Auth;
if (Platform.OS === 'web' || !getReactNativePersistence) {
  auth = getAuth(app);
} else {
  auth = initializeAuth(app, {
    persistence: getReactNativePersistence(AsyncStorage),
  });
}

/**
 * Optional fields left blank arrive here as `undefined`, which Firestore
 * refuses with an exception rather than skipping. That is why no activity could
 * be created: leaving out a song, a maximum or a map pin was enough to stop the
 * whole write before it left the browser.
 */
const openDatabase = () => {
  try {
    return initializeFirestore(app, { ignoreUndefinedProperties: true });
  } catch {
    // Already open: a hot reload runs this module again in the same page.
    return getFirestore(app);
  }
};

export const db = openDatabase();
export const storage = getStorage(app);

// `npm run local`: everything on this machine, under a project that exists
// nowhere else. Firebase never sends a "demo-" project over the network.
if (LOCAL_PROJECT && firstTime) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  connectStorageEmulator(storage, '127.0.0.1', 9199);
}
export { auth };

// Authentication functions
export const authService = {
  async signIn(email: string, password: string) {
    return await signInWithEmailAndPassword(auth, email, password);
  },

  /** `idToken` is Google's word for who this is. */
  async signInWithGoogle(idToken: string) {
    const result = await signInWithCredential(auth, GoogleAuthProvider.credential(idToken));
    // Asked of Firebase, not by looking for a profile: AuthProvider is writing one
    // at this very moment, and a new person would miss onboarding.
    const isNewUser = getAdditionalUserInfo(result)?.isNewUser ?? false;
    if (isNewUser) {
      await dataService.ensureUserProfileFromAuthUser(result.user).catch((error) =>
        console.warn('Profile document could not be created at signup:', error)
      );
    }
    return { user: result.user, isNewUser };
  },

  async signUp(email: string, password: string, displayName?: string) {
    const userCredential = await createUserWithEmailAndPassword(auth, email, password);

    // The account already exists at this point, so a Firestore hiccup must not
    // surface as "signup failed". AuthProvider re-attempts the profile write on
    // every auth state change, so a missed write is self-healing.
    if (userCredential.user) {
      try {
        await dataService.createUserProfile(userCredential.user.uid, {
          displayName: displayName || 'User',
          photoURL: userCredential.user.photoURL || null,
          createdAt: new Date(),
          updatedAt: new Date(),
        });
      } catch (error) {
        console.warn('Profile document could not be created at signup:', error);
      }
    }

    // Fire-and-forget: a failed verification email must not fail signup, and
    // the profile screen offers a retry.
    if (userCredential.user && !userCredential.user.emailVerified) {
      sendEmailVerification(userCredential.user).catch((error) =>
        console.warn('Verification email could not be sent:', error)
      );
    }

    return userCredential;
  },

  async signOut() {
    return await signOut(auth);
  },

  async resetPassword(email: string) {
    return await sendPasswordResetEmail(auth, email);
  },

  onAuthStateChange(callback: (user: User | null) => void) {
    return onAuthStateChanged(auth, callback);
  },

  getCurrentUser() {
    return auth.currentUser;
  },

  /**
   * Sends the verification email. Called on signup and retryable from the
   * profile banner, since the first one is easy to miss.
   */
  async sendVerificationEmail() {
    const user = auth.currentUser;
    if (!user) throw new Error('User not authenticated');
    if (user.emailVerified) return;
    return sendEmailVerification(user);
  },

  /** Re-fetches the user so `emailVerified` reflects a link clicked elsewhere. */
  async refreshUser() {
    const user = auth.currentUser;
    if (!user) return null;
    await reload(user);
    return auth.currentUser;
  },

  /**
   * Confirms the user's password.
   *
   * Firebase requires a recent login before destructive account operations, so
   * deletion has to re-prove identity. The password is passed straight to
   * Firebase and never stored or logged.
   */
  async reauthenticate(password: string) {
    const user = auth.currentUser;
    if (!user?.email) throw new Error('User not authenticated');
    const credential = EmailAuthProvider.credential(user.email, password);
    return reauthenticateWithCredential(user, credential);
  },

  /** Deletes the Firebase Auth account. Call only after data has been erased. */
  async deleteAuthAccount() {
    const user = auth.currentUser;
    if (!user) throw new Error('User not authenticated');
    return deleteUser(user);
  },
};

// User Profile type
export interface UserProfile {
  uid?: string;
  /**
   * Never written any more. A user document is readable by every signed-in
   * user — that is what makes names and photos work — so an email stored in
   * it was an address book anyone could download. The address lives in
   * Firebase Authentication, where only its owner and the server can read it.
   * The field stays in the type only so documents written before the fix can
   * be recognised and scrubbed.
   */
  email?: string;
  displayName: string;
  photoURL?: string | null;
  bio?: string;
  interests?: string[];
  /** How they like to go out; see lib/personality. */
  personality?: Personality;
  createdAt: Date | any;
  updatedAt: Date | any;
  stats?: {
    eventsJoined?: number;
    eventsCreated?: number;
    rating?: number;
  };
}

export type CommitmentReason = 'approval' | 'waitlist' | 'direct' | 'payment' | 'promoted';
export type PaymentStatus = 'pending' | 'completed' | 'not_required';

export interface UserCommitment {
  eventId: string;
  status: AttendeeStatus;
  reason?: CommitmentReason;
  paymentStatus?: PaymentStatus;
  committedAt: Date | any;
  updatedAt?: Date | any;
  /** Denormalised at write time so profile lists render without an extra read. */
  eventTitle?: string;
  eventStartsAt?: any;
  organizerUid?: string | null;
}

/**
 * Writes something that has a daily limit, together with its count. The database
 * refuses one without the other.
 */
const writeCounted = async (kind: DailyKind, id: string, fill: (batch: WriteBatch) => void) => {
  const counter = doc(db, 'users', auth.currentUser!.uid, 'private', kind);
  const so = (await getDoc(counter)).data();
  const over = !so || Date.now() - dateToMillis(so.since) > DAY_MS;
  if (!over && so.count >= DAILY[kind].most) throw new DailyLimitError(kind);

  const attempt = async (startOver: boolean) => {
    const batch = writeBatch(db);
    fill(batch);
    const step = { count: startOver ? 1 : increment(1), at: serverTimestamp(), last: id };
    batch.set(counter, startOver ? { ...step, since: serverTimestamp() } : step, { merge: true });
    await batch.commit();
  };
  try {
    await attempt(over);
  } catch (error: any) {
    // The day is counted by the server's clock, and this device's may be off. Or
    // something else sent at the same moment started the count.
    if (error?.code !== 'permission-denied') throw error;
    await attempt(!over).catch(() => {
      throw error;
    });
  }
};

export type BlockedPerson = { uid: string; name: string; photoURL: string | null };

export interface ConversationSummary {
  id: string;
  participantIds: string[];
  otherUserId: string;
  otherUserName: string;
  otherUserPhotoURL?: string | null;
  lastMessage?: string;
  lastMessageSenderId?: string;
  updatedAt?: Date | any;
  /** The other person has written since you last had this open. */
  unread?: boolean;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  text: string;
  createdAt: Date | any;
}

const dateToMillis = (value: any) => {
  if (!value) return 0;
  if (value instanceof Date) return value.getTime();
  if (typeof value?.toMillis === 'function') return value.toMillis();
  if (typeof value?.seconds === 'number') return value.seconds * 1000;
  return new Date(value).getTime() || 0;
};


/** Fields of an activity that editing it must never touch; the rules refuse them. */
const SERVER_OWNED = new Set([
  'id', 'createdBy', 'createdAt', 'attendees', 'pendingCount', 'waitlistCount', 'status',
  'cancelledAt', 'cancellationReason', 'statusBefore', 'toldAbout',
]);

/** Where an activity's address is kept, apart from the activity. */
const exactPlaceOf = (eventId: string) => doc(db, 'events', eventId, 'place', 'exact');

/** Calls one of our own server functions as the signed-in person. */
export const callApi = async (path: string, body: unknown): Promise<any> => {
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error('Sign in to continue.');

  let response: Response;
  try {
    response = await fetch(`${PAYMENTS_API_BASE_URL}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error('No connection. Check your internet and try again.');
  }

  const answer = await response.json().catch(() => null);
  // The server's own wording: it only sends messages meant to be read.
  if (!response.ok) {
    throw Object.assign(new Error(answer?.error || 'Something went wrong. Try again.'), { status: response.status });
  }
  return answer;
};

const toConversationSummary = (
  id: string,
  data: DocumentData,
  uid: string
): ConversationSummary => {
  const participantIds: string[] = data.participantIds || [];
  const otherUserId = participantIds.find((other) => other !== uid) || uid;
  const otherProfile = data.participantProfiles?.[otherUserId] || {};

  return {
    id,
    participantIds,
    otherUserId,
    otherUserName: otherProfile.displayName || 'User',
    otherUserPhotoURL: otherProfile.photoURL || null,
    lastMessage: data.lastMessage || '',
    lastMessageSenderId: data.lastMessageSenderId || '',
    updatedAt: data.updatedAt,
    unread: isUnread(data, uid),
  };
};

// Firestore data functions
const firestoreDataService = {
  // User Profile functions
  async createUserProfile(uid: string, profileData: Partial<UserProfile>) {
    const userRef = doc(db, 'users', uid);
    const profile: UserProfile = {
      uid,
      displayName: profileData.displayName || 'User',
      photoURL: profileData.photoURL || null,
      bio: profileData.bio || '',
      interests: profileData.interests || [],
      createdAt: profileData.createdAt || new Date(),
      updatedAt: new Date(),
      stats: {
        eventsJoined: 0,
        eventsCreated: 0,
        rating: 0,
      },
    };
    await setDoc(userRef, profile, { merge: true });
    return profile;
  },

  async ensureUserProfileFromAuthUser(user: User, displayNameOverride?: string) {
    // Left to fail when the connection is down. Taking "could not read it" for
    // "has none" would write a blank profile over the real one.
    const existing = await this.getUserProfile(user.uid);
    if (existing) {
      // Profiles created before the fix carry the owner's email in a document
      // every signed-in user can read. Remove it the next time they sign in.
      if (existing.email !== undefined) {
        await updateDoc(doc(db, 'users', user.uid), { email: deleteField() }).catch(() => undefined);
        delete existing.email;
      }
      return existing;
    }

    // Not derived from the email address: even the part before the @ is
    // enough to find someone, and this name is shown to strangers.
    const derivedName = displayNameOverride?.trim() || user.displayName || 'User';

    return this.createUserProfile(user.uid, {
      displayName: derivedName,
      photoURL: user.photoURL || null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  },

  async getUserProfile(uid: string): Promise<UserProfile | null> {
    const userDoc = await getDoc(doc(db, 'users', uid));
    if (userDoc.exists()) {
      return { uid: userDoc.id, ...userDoc.data() } as UserProfile;
    }
    return null;
  },

  async updateUserProfile(uid: string, updates: Partial<UserProfile>) {
    const userRef = doc(db, 'users', uid);
    await updateDoc(userRef, {
      ...updates,
      updatedAt: new Date(),
    });
  },

  async getCurrentUserProfile(): Promise<UserProfile | null> {
    const user = auth.currentUser;
    if (!user) return null;
    return this.getUserProfile(user.uid);
  },

  async getCurrentUserCreatedEvents(limitCount = 50) {
    const user = auth.currentUser;
    if (!user) throw new Error('User not authenticated');

    try {
      const refsSnapshot = await getDocs(collection(db, 'users', user.uid, 'createdEvents'));
      const refs = refsSnapshot.docs
        .map((snapshot) => {
          const data = snapshot.data() as any;
          return {
            eventId: String(data?.eventId || snapshot.id),
            createdAt: data?.createdAt,
          };
        })
        .sort((a, b) => dateToMillis(b.createdAt) - dateToMillis(a.createdAt))
        .slice(0, limitCount);

      if (refs.length > 0) {
        const events = await Promise.all(refs.map((ref) => this.getEvent(ref.eventId)));
        return events.filter(Boolean);
      }
    } catch {
      // fall through to organizer-based query
    }

    // Backward compatibility: if reference collection is empty/missing,
    // fetch directly from events created by this user.
    return this.getEvents({ organizerId: user.uid, limit: limitCount });
  },

  async getUserByDisplayName(displayName: string): Promise<UserProfile | null> {
    const userQuery = query(
      collection(db, 'users'),
      where('displayName', '==', displayName),
      limit(1)
    );
    const result = await getDocs(userQuery);
    if (result.empty) return null;
    const first = result.docs[0];
    return { uid: first.id, ...first.data() } as UserProfile;
  },

  // Events collection
  //
  // `place` is taken apart on the way in: the area goes on the activity, which
  // anyone can read, and the address into a document only the host and people
  // with a place can. See lib/place.
  async createEvent({ place, ...eventData }: DocumentData & { place: ExactPlace }) {
    const user = auth.currentUser;
    if (!user) throw new Error('User not authenticated');

    const eventRef = doc(collection(db, 'events'));

    const startsAt = getEventStart(eventData);
    const durationMinutes =
      Number(eventData.durationMinutes) || DEFAULT_EVENT_DURATION_MINUTES;
    const endsAt = startsAt
      ? new Date(startsAt.getTime() + durationMinutes * 60 * 1000)
      : null;

    const eventWithMeta = {
      ...eventData,
      ...publicPlace(place),
      id: eventRef.id,
      createdBy: user.uid,
      // Stored as ISO strings so they survive the JSON round-trip through the
      // feed cache and stay comparable across web and native.
      startsAt: startsAt ? startsAt.toISOString() : null,
      endsAt: endsAt ? endsAt.toISOString() : null,
      durationMinutes,
      status: 'active',
      // Denormalised participation counters, kept in step by counterDeltaFor().
      attendees: 0,
      pendingCount: 0,
      waitlistCount: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    // Both or neither: an activity nobody can find the way to is no use.
    await writeCounted('activitiesToday', eventRef.id, (batch) => {
      batch.set(eventRef, eventWithMeta);
      batch.set(exactPlaceOf(eventRef.id), place);
    });

    // Keep a direct reference for profile "created events" lookups
    await setDoc(doc(db, 'users', user.uid, 'createdEvents', eventRef.id), {
      eventId: eventRef.id,
      createdAt: eventWithMeta.createdAt,
      updatedAt: eventWithMeta.updatedAt,
    });

    // Best-effort: keep profile stats in sync
    const profile = await this.getUserProfile(user.uid);
    if (profile) {
      await this.updateUserProfile(user.uid, {
        stats: {
          ...profile.stats,
          eventsCreated: (profile.stats?.eventsCreated || 0) + 1,
        },
      });
    }

    return eventRef.id;
  },

  async getEvents(filters?: { organizerId?: string; tags?: string[]; limit?: number }) {
    // NOTE:
    // Avoid hard-depending on composite indexes here. We'll sort client-side,
    // and only use the strict ordered query when organizer filter isn't applied.
    try {
      let q = query(collection(db, 'events'), orderBy('createdAt', 'desc'));

      if (filters?.organizerId) {
        q = query(collection(db, 'events'), where('createdBy', '==', filters.organizerId));
      }

      if (filters?.limit) {
        q = query(q, limit(filters.limit));
      }

      const querySnapshot = await getDocs(q);
      const events = querySnapshot.docs.map((doc) => ({ ...doc.data(), id: doc.id }));
      const sorted = events.sort((a: any, b: any) => dateToMillis(b.createdAt) - dateToMillis(a.createdAt));
      return filters?.limit ? sorted.slice(0, filters.limit) : sorted;
    } catch (error) {
      // Fallback for index/rules mismatches: use the simplest query possible
      let fallbackQuery = query(collection(db, 'events'));
      if (filters?.organizerId) {
        fallbackQuery = query(fallbackQuery, where('createdBy', '==', filters.organizerId));
      }

      const querySnapshot = await getDocs(fallbackQuery);
      const events = querySnapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
      const sorted = events.sort((a: any, b: any) => dateToMillis(b.createdAt) - dateToMillis(a.createdAt));
      return filters?.limit ? sorted.slice(0, filters.limit) : sorted;
    }
  },

  /**
   * What is still to come, soonest first.
   *
   * Asked for by start time rather than by when it was posted: the thirty
   * newest posts are not the thirty next activities, and something announced a
   * month ahead would have dropped out of the feed long before its day.
   */
  async getUpcomingEvents(count = 60) {
    // Reaches back half a day so something already under way still shows; the
    // feed drops whatever has finished.
    const from = new Date(Date.now() - 12 * 3_600_000).toISOString();
    const snapshot = await getDocs(
      query(collection(db, 'events'), where('startsAt', '>=', from), orderBy('startsAt', 'asc'), limit(count))
    );
    return snapshot.docs.map((doc) => ({ ...doc.data(), id: doc.id }));
  },

  async getEvent(eventId: string) {
    try {
      const eventDoc = await withTimeout(getDoc(doc(db, 'events', eventId)));
      if (eventDoc.exists()) {
        return { id: eventDoc.id, ...eventDoc.data() };
      }
    } catch (error) {
      // An unreachable database must not hang the detail screen forever.
      console.warn(`Could not read event ${eventId}:`, error);
    }

    return null;
  },

  /** Your own latest taps, for putting your feed in order. See lib/habits. */
  async getSignals(): Promise<SignalRow[]> {
    const user = auth.currentUser;
    if (!user) return [];
    const latest = await getDocs(
      query(collection(db, 'users', user.uid, 'signals'), orderBy('recordedAt', 'desc'), limit(60))
    );
    return latest.docs.flatMap((snap) => (snap.data().events ?? []) as SignalRow[]);
  },

  /** What is popular, added up by the server once a day. See lib/trends. */
  async getTrends(): Promise<Trends | null> {
    const found = await getDoc(doc(db, 'trends', 'now'));
    return found.exists() ? (found.data() as Trends) : null;
  },

  /** The address, for the host and whoever has a place. Null for anyone else. */
  async getPlace(eventId: string): Promise<ExactPlace | null> {
    if (!auth.currentUser) return null;
    try {
      const found = await withTimeout(getDoc(exactPlaceOf(eventId)));
      return found.exists() ? (found.data() as ExactPlace) : null;
    } catch {
      return null;
    }
  },

  /**
   * Edits an event. Organizer only.
   *
   * Recomputes `endsAt` whenever the schedule moves, so the derived field can
   * never drift from `startsAt` + `durationMinutes` — which is what decides
   * whether an event counts as finished.
   */
  async updateEvent(eventId: string, { place, ...changes }: Partial<DocumentData> & { place?: ExactPlace }) {
    const user = auth.currentUser;
    if (!user) throw new Error('User not authenticated');

    const eventRef = doc(db, 'events', eventId);
    const snapshot = await getDoc(eventRef);
    if (!snapshot.exists()) throw new Error('Event not found');
    if ((snapshot.data() as any).createdBy !== user.uid) {
      throw new Error('Only the organizer can edit this event');
    }
    const updates: Partial<DocumentData> = { ...changes, ...(place && publicPlace(place)) };
    const placeWas = place && (await this.getPlace(eventId));

    // A field the host has emptied has to be removed: left as undefined it
    // would be skipped, and the old song or limit would stay.
    const next: Record<string, any> = { updatedAt: new Date() };
    for (const [key, value] of Object.entries(updates)) {
      if (SERVER_OWNED.has(key)) continue;
      next[key] = value === undefined ? deleteField() : value;
    }

    if (updates.startsAt || updates.durationMinutes) {
      const merged = { ...(snapshot.data() as any), ...updates };
      const start = getEventStart(merged);
      const minutes = Number(merged.durationMinutes) || DEFAULT_EVENT_DURATION_MINUTES;
      next.endsAt = start
        ? new Date(start.getTime() + minutes * 60 * 1000).toISOString()
        : null;
    }

    const batch = writeBatch(db);
    batch.update(eventRef, next);
    if (place) batch.set(exactPlaceOf(eventId), place);
    await batch.commit();

    // The form sends every field, so look at what is really different: nobody
    // wants a message about a corrected spelling.
    const was = snapshot.data() as any;
    const moved =
      ('startsAt' in updates && toMillis(updates.startsAt) !== toMillis(was.startsAt)) ||
      (!!place && fullPlace(place) !== (placeWas ? fullPlace(placeWas) : was.location || ''));
    if (moved) {
      await callApi('/participation', { action: 'announce', eventId }).catch((error) =>
        console.warn('Could not tell people about the change:', error)
      );
    }

    const before = Number((snapshot.data() as any).maxAttendees || 0);
    const after = Number(updates.maxAttendees ?? before);
    if (before > 0 && (after === 0 || after > before)) {
      await callApi('/participation', { action: 'refill', eventId }).catch((error) =>
        console.warn('Could not fill the new places from the waitlist:', error)
      );
    }
  },

  /**
   * Calls an activity off without deleting it.
   *
   * Deleting would strip it from everyone's history. This keeps the record,
   * hides it from discovery, and tells everyone who had a place or was waiting
   * for one.
   */
  async cancelEvent(eventId: string, reason?: string): Promise<{ notified: number }> {
    return callApi('/participation', { action: 'cancel', eventId, reason });
  },

  /** Puts a cancelled activity back on, with everyone's place intact. */
  async reopenEvent(eventId: string): Promise<{ notified: number }> {
    return callApi('/participation', { action: 'reopen', eventId });
  },

  // User favorites
  async addToFavorites(eventId: string) {
    const user = auth.currentUser;
    if (!user) throw new Error('User not authenticated');

    const favoriteRef = doc(db, 'users', user.uid, 'favorites', eventId);
    await setDoc(favoriteRef, { eventId, addedAt: new Date() });
  },

  async removeFromFavorites(eventId: string) {
    const user = auth.currentUser;
    if (!user) throw new Error('User not authenticated');

    const favoriteRef = doc(db, 'users', user.uid, 'favorites', eventId);
    await deleteDoc(favoriteRef);
  },

  async getUserFavorites() {
    const user = auth.currentUser;
    if (!user) throw new Error('User not authenticated');

    const favoritesQuery = query(collection(db, 'users', user.uid, 'favorites'));
    const querySnapshot = await getDocs(favoritesQuery);
    return querySnapshot.docs.map(doc => doc.data().eventId);
  },

  async isFavorite(eventId: string) {
    const user = auth.currentUser;
    if (!user) return false;

    const favoriteRef = doc(db, 'users', user.uid, 'favorites', eventId);
    const favoriteDoc = await getDoc(favoriteRef);
    return favoriteDoc.exists();
  },

  // ---------------------------------------------------------------------------
  // Participation
  //
  // Source of truth is `events/{eventId}/participants/{uid}`. The activity
  // carries counters (`attendees`, `pendingCount`, `waitlistCount`) so a feed
  // can show how full it is without reading that list, and
  // `users/{uid}/commitments/{eventId}` mirrors the row so someone can list
  // their own activities in one read.
  //
  // All of it is written by the server and only read here. See
  // api/_participation for why.
  // ---------------------------------------------------------------------------

  /** Asks to join. The answer says which queue, if any, the person is now in. */
  async joinEvent(eventId: string): Promise<{ status: AttendeeStatus; reason: CommitmentReason }> {
    return callApi('/participation', { action: 'join', eventId });
  },

  /** Gives up a place, or withdraws a request. The next person moves up. */
  async leaveEvent(eventId: string): Promise<void> {
    await callApi('/participation', { action: 'leave', eventId });
  },

  async approveParticipant(eventId: string, participantUid: string) {
    return callApi('/participation', { action: 'approve', eventId, participantUid });
  },

  async declineParticipant(eventId: string, participantUid: string) {
    return callApi('/participation', { action: 'decline', eventId, participantUid });
  },

  async getEventParticipants(eventId: string, status?: AttendeeStatus): Promise<Attendee[]> {
    const base = collection(db, 'events', eventId, 'participants');
    const snapshot = await getDocs(status ? query(base, where('status', '==', status)) : query(base));

    return snapshot.docs
      .map((snap) => {
        const data = snap.data() as any;
        return { ...data, uid: snap.id, status: normalizeStatus(data.status) } as Attendee;
      })
      .sort((a, b) => dateToMillis(a.joinedAt) - dateToMillis(b.joinedAt));
  },

  /** Live participant list, used by the organizer's attendee-management screen. */
  subscribeToEventParticipants(
    eventId: string,
    onChange: (participants: Attendee[]) => void,
    onError?: (error: Error) => void
  ): Unsubscribe {
    return onSnapshot(
      collection(db, 'events', eventId, 'participants'),
      (snapshot) => {
        const participants = snapshot.docs
          .map((snap) => {
            const data = snap.data() as any;
            return { ...data, uid: snap.id, status: normalizeStatus(data.status) } as Attendee;
          })
          .sort((a, b) => dateToMillis(a.joinedAt) - dateToMillis(b.joinedAt));
        onChange(participants);
      },
      (error) => onError?.(error)
    );
  },

  async getUserCommitments(): Promise<UserCommitment[]> {
    const user = auth.currentUser;
    if (!user) throw new Error('User not authenticated');

    const snapshot = await getDocs(collection(db, 'users', user.uid, 'commitments'));
    return snapshot.docs.map((snap) => {
      const data = snap.data() as any;
      return { ...data, eventId: snap.id, status: normalizeStatus(data.status) } as UserCommitment;
    });
  },

  /**
   * What someone has been to, for their public profile.
   *
   * Read from the lists of who took part, which only the server writes, so
   * nobody can dress up their own history.
   */
  async getAttendedEvents(uid: string): Promise<any[]> {
    const rows = await getDocs(query(collectionGroup(db, 'participants'), where('uid', '==', uid)));
    const eventIds = rows.docs
      .filter((snap) => normalizeStatus(snap.data().status) === 'confirmed')
      .map((snap) => snap.ref.parent.parent!.id);
    const events = await Promise.all(eventIds.map((id) => this.getEvent(id)));
    return events.filter((event: any) => event && event.status !== 'removed' && hasEventEnded(event));
  },

  async getUserCommitment(eventId: string): Promise<UserCommitment | null> {
    const user = auth.currentUser;
    if (!user) return null;

    const snapshot = await getDoc(doc(db, 'users', user.uid, 'commitments', eventId));
    if (!snapshot.exists()) return null;

    const data = snapshot.data() as any;
    return { ...data, eventId, status: normalizeStatus(data.status) } as UserCommitment;
  },

  async getOrCreateConversation(otherUserId: string): Promise<string> {
    const user = auth.currentUser;
    if (!user) throw new Error('User not authenticated');
    if (otherUserId === user.uid) throw new Error('Cannot create conversation with yourself');

    const existingQuery = query(
      collection(db, 'conversations'),
      where('participantIds', 'array-contains', user.uid)
    );
    const existingDocs = await getDocs(existingQuery);
    const existing = existingDocs.docs.find((d) => {
      const ids = d.data().participantIds as string[];
      return ids.includes(otherUserId);
    });

    if (existing) return existing.id;

    const me = await this.getUserProfile(user.uid);
    const other = await this.getUserProfile(otherUserId);

    const conversationRef = doc(collection(db, 'conversations'));
    await setDoc(conversationRef, {
      id: conversationRef.id,
      participantIds: [user.uid, otherUserId],
      participantProfiles: {
        [user.uid]: {
          displayName: me?.displayName || user.displayName || 'User',
          photoURL: me?.photoURL || user.photoURL || null,
        },
        [otherUserId]: {
          displayName: other?.displayName || 'User',
          photoURL: other?.photoURL || null,
        },
      },
      lastMessage: '',
      lastMessageSenderId: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    return conversationRef.id;
  },

  async getUserConversations(): Promise<ConversationSummary[]> {
    const user = auth.currentUser;
    if (!user) throw new Error('User not authenticated');

    const conversationsQuery = query(
      collection(db, 'conversations'),
      where('participantIds', 'array-contains', user.uid)
    );
    const result = await getDocs(conversationsQuery);

    const conversations = result.docs.map((snap) =>
      toConversationSummary(snap.id, snap.data(), user.uid)
    );

    return conversations.sort((a, b) => dateToMillis(b.updatedAt) - dateToMillis(a.updatedAt));
  },

  async getConversationMessages(conversationId: string): Promise<ChatMessage[]> {
    const user = auth.currentUser;
    if (!user) throw new Error('User not authenticated');

    const conversationDoc = await getDoc(doc(db, 'conversations', conversationId));
    if (!conversationDoc.exists()) throw new Error('Conversation not found');

    const participantIds: string[] = conversationDoc.data().participantIds || [];
    if (!participantIds.includes(user.uid)) throw new Error('Access denied');

    const messagesQuery = query(
      collection(db, 'conversations', conversationId, 'messages'),
      orderBy('createdAt', 'asc')
    );
    const messages = await getDocs(messagesQuery);

    return messages.docs.map((snapshot) => ({
      id: snapshot.id,
      conversationId,
      ...(snapshot.data() as Omit<ChatMessage, 'id' | 'conversationId'>),
    }));
  },

  async sendMessage(conversationId: string, text: string) {
    const user = auth.currentUser;
    if (!user) throw new Error('User not authenticated');

    const trimmedText = text.trim();
    if (!trimmedText) throw new Error('Message cannot be empty');

    const conversationRef = doc(db, 'conversations', conversationId);
    const conversationDoc = await getDoc(conversationRef);
    if (!conversationDoc.exists()) throw new Error('Conversation not found');

    const participantIds: string[] = conversationDoc.data().participantIds || [];
    if (!participantIds.includes(user.uid)) throw new Error('Access denied');

    const messageRef = doc(collection(db, 'conversations', conversationId, 'messages'));
    await writeCounted('messagesToday', messageRef.id, (batch) => {
      batch.set(messageRef, { senderId: user.uid, text: trimmedText, createdAt: new Date() });
    });

    await updateDoc(conversationRef, {
      lastMessage: trimmedText,
      lastMessageSenderId: user.uid,
      updatedAt: new Date(),
    });

    // Best effort: the message is delivered whether or not they are nudged.
    callApi('/notify-message', { conversationId }).catch(() => undefined);

    return messageRef.id;
  },

  // ---------------------------------------------------------------------------
  // Realtime chat
  // ---------------------------------------------------------------------------

  /** Records that you have this conversation open, which clears its dot. */
  async markConversationRead(conversationId: string) {
    const user = auth.currentUser;
    if (!user) return;
    await updateDoc(doc(db, 'conversations', conversationId), {
      [`readAt.${user.uid}`]: new Date(),
    });
  },

  /** Live message stream for an open conversation. */
  subscribeToConversationMessages(
    conversationId: string,
    onChange: (messages: ChatMessage[]) => void,
    onError?: (error: Error) => void
  ): Unsubscribe {
    return onSnapshot(
      query(collection(db, 'conversations', conversationId, 'messages'), orderBy('createdAt', 'asc')),
      (snapshot) => {
        onChange(
          snapshot.docs.map((snap) => ({
            id: snap.id,
            conversationId,
            ...(snap.data() as Omit<ChatMessage, 'id' | 'conversationId'>),
          }))
        );
      },
      (error) => onError?.(error)
    );
  },

  /** Live conversation list, so the inbox reorders as messages arrive. */
  subscribeToConversations(
    onChange: (conversations: ConversationSummary[]) => void,
    onError?: (error: Error) => void
  ): Unsubscribe {
    const user = auth.currentUser;
    if (!user) throw new Error('User not authenticated');

    return onSnapshot(
      query(collection(db, 'conversations'), where('participantIds', 'array-contains', user.uid)),
      (snapshot) => {
        const conversations = snapshot.docs.map((snap) =>
          toConversationSummary(snap.id, snap.data(), user.uid)
        );

        onChange(conversations.sort((a, b) => dateToMillis(b.updatedAt) - dateToMillis(a.updatedAt)));
      },
      (error) => onError?.(error)
    );
  },

  // ---------------------------------------------------------------------------
  // Ratings
  //
  // Stored top-level in `ratings` with a deterministic id
  // (`${eventId}_${raterUid}_${rateeUid}`) so a rating can only be cast once per
  // person per event — a re-submit overwrites rather than double-counting.
  // Aggregates are recomputed from the rater's perspective and denormalised onto
  // the ratee's user document as `reputation`.
  // ---------------------------------------------------------------------------

  buildRatingId(eventId: string, raterUid: string, rateeUid: string) {
    return `${eventId}_${raterUid}_${rateeUid}`;
  },

  /** Writes one batch of ratings and refreshes each ratee's reputation summary. */
  async submitRatings(
    eventId: string,
    entries: {
      rateeUid: string;
      rateeRole: 'organizer' | 'attendee';
      qualityId: string;
      qualityLabel: string;
      stars?: number;
      comment?: string;
    }[]
  ) {
    const user = auth.currentUser;
    if (!user) throw new Error('User not authenticated');
    const eventSnap = await getDoc(doc(db, 'events', eventId));
    const eventTitle = eventSnap.exists() ? (eventSnap.data() as any).title : undefined;

    await Promise.all(
      entries.map((entry) => {
        const id = this.buildRatingId(eventId, user.uid, entry.rateeUid);
        const rating: Rating = {
          id,
          eventId,
          eventTitle,
          raterUid: user.uid,
          rateeUid: entry.rateeUid,
          rateeRole: entry.rateeRole,
          qualityId: entry.qualityId,
          qualityLabel: entry.qualityLabel,
          stars: entry.stars,
          comment: entry.comment?.trim() || '',
          createdAt: new Date(),
        };
        return setDoc(doc(db, 'ratings', id), rating);
      })
    );

    // Skipping everyone is an answer too: mark it either way, so we stop asking.
    await setDoc(
      doc(db, 'users', user.uid, 'ratedEvents', eventId),
      { eventId, ratedAt: new Date() },
      { merge: true }
    );
  },

  /**
   * Derives a user's reputation from the ratings they have received.
   *
   * Computed on read rather than denormalised onto the user document on write.
   * Denormalising would require the *rater* to write to the *ratee's* user doc,
   * which can only be permitted by a security rule loose enough to let anyone
   * forge someone else's reputation. Aggregating here keeps `users/{uid}`
   * writable by its owner alone, and the query is a single indexed lookup.
   */
  async getReputation(uid: string): Promise<ReputationSummary> {
    const snapshot = await getDocs(query(collection(db, 'ratings'), where('rateeUid', '==', uid)));

    const qualityCounts: Record<string, number> = {};
    let starTotal = 0;
    let starCount = 0;

    snapshot.docs.forEach((snap) => {
      const data = snap.data() as Rating;
      const key = data.qualityLabel || data.qualityId || 'unknown';
      qualityCounts[key] = (qualityCounts[key] || 0) + 1;
      if (typeof data.stars === 'number' && data.stars > 0) {
        starTotal += data.stars;
        starCount += 1;
      }
    });

    return {
      ratingCount: snapshot.size,
      averageStars: starCount > 0 ? Number((starTotal / starCount).toFixed(2)) : 0,
      qualityCounts,
    };
  },

  async getUserRatings(uid: string): Promise<Rating[]> {
    const snapshot = await getDocs(query(collection(db, 'ratings'), where('rateeUid', '==', uid)));
    return snapshot.docs
      .map((snap) => snap.data() as Rating)
      .sort((a, b) => dateToMillis(b.createdAt) - dateToMillis(a.createdAt));
  },

  async hasRatedEvent(eventId: string): Promise<boolean> {
    const user = auth.currentUser;
    if (!user) return false;
    const snapshot = await getDoc(doc(db, 'users', user.uid, 'ratedEvents', eventId));
    return snapshot.exists();
  },

  /**
   * Events that have finished, that the user actually took part in (as confirmed
   * attendee or as organizer), and that they have not rated yet.
   */
  async getEventsAwaitingRating(): Promise<
    { event: any; role: 'organizer' | 'attendee' }[]
  > {
    const user = auth.currentUser;
    if (!user) return [];

    const [commitments, createdEvents, ratedSnapshot] = await Promise.all([
      this.getUserCommitments(),
      this.getCurrentUserCreatedEvents(100),
      getDocs(collection(db, 'users', user.uid, 'ratedEvents')),
    ]);

    const ratedIds = new Set(ratedSnapshot.docs.map((snap) => snap.id));

    const attendedIds = commitments
      .filter((commitment) => commitment.status === 'confirmed')
      .map((commitment) => String(commitment.eventId))
      .filter((id) => !ratedIds.has(id));

    const attended = (await Promise.all(attendedIds.map((id) => this.getEvent(id))))
      .filter(Boolean)
      .filter((event) => hasEventEnded(event))
      .map((event) => ({ event, role: 'attendee' as const }));

    const hosted = (createdEvents as any[])
      .filter((event) => event && !ratedIds.has(String(event.id)))
      .filter((event) => hasEventEnded(event))
      .map((event) => ({ event, role: 'organizer' as const }));

    return [...hosted, ...attended];
  },

  // ---------------------------------------------------------------------------
  // Safety: reporting and blocking
  // ---------------------------------------------------------------------------

  /**
   * Files a report about an event or a person.
   *
   * Reports are write-only from the client: a reporter can create one but
   * nobody can read them back through the app, so a reported user cannot see
   * who reported them.
   */
  async reportContent(input: {
    targetType: 'event' | 'user' | 'message';
    targetId: string;
    reason: string;
    details?: string;
  }) {
    const user = auth.currentUser;
    if (!user) throw new Error('User not authenticated');
    if (input.targetId === user.uid) throw new Error('You cannot report yourself');

    const reportRef = doc(collection(db, 'reports'));
    await setDoc(reportRef, {
      id: reportRef.id,
      reporterUid: user.uid,
      targetType: input.targetType,
      targetId: input.targetId,
      reason: input.reason,
      details: input.details?.trim() || '',
      status: 'open',
      createdAt: new Date(),
    });

    return reportRef.id;
  },

  /** The moderation page: reads the queue, or acts on one thing and reads it again. */
  async moderate(action: ModerationAction, id?: string): Promise<ModerationQueue> {
    return callApi('/moderation', { action, id });
  },

  /**
   * Blocks someone: neither of you sees what the other hosts, and you no longer
   * hear from them. On the server, since it also frees any place they have at
   * something of yours. See api/_blocking.
   */
  async blockUser(targetUid: string) {
    await callApi('/participation', { action: 'block', participantUid: targetUid });
  },

  async unblockUser(targetUid: string) {
    const user = auth.currentUser;
    if (!user) throw new Error('User not authenticated');
    await deleteDoc(doc(db, 'users', user.uid, 'blocked', targetUid));
  },

  async getBlockedUserIds(): Promise<string[]> {
    const user = auth.currentUser;
    if (!user) return [];
    const snapshot = await getDocs(collection(db, 'users', user.uid, 'blocked'));
    return snapshot.docs.map((snap) => snap.id);
  },

  /** The same people, with their names, the last one blocked first. */
  async getBlockedPeople(): Promise<BlockedPerson[]> {
    const user = auth.currentUser;
    if (!user) return [];
    const { docs } = await getDocs(collection(db, 'users', user.uid, 'blocked'));
    docs.sort((a, b) => dateToMillis(b.data().blockedAt) - dateToMillis(a.data().blockedAt));
    return Promise.all(
      docs.map(async ({ id }) => {
        const profile = await this.getUserProfile(id);
        return { uid: id, name: profile ? profile.displayName || 'Someone' : 'Deleted account', photoURL: profile?.photoURL ?? null };
      })
    );
  },

  /** Who has blocked you, so that what they host can be left out. */
  async getHiddenHosts(): Promise<string[]> {
    return (await callApi('/participation', { action: 'hidden' })).hosts;
  },

  // ---------------------------------------------------------------------------
  // Account deletion
  //
  // GDPR gives a user the right to erasure, so this has to remove their data,
  // not just their login. Deleting the auth account alone would leave orphaned
  // documents referencing a uid that no longer resolves to anyone.
  // ---------------------------------------------------------------------------

  /** Everything about the current user, erased. Irreversible. See api/account. */
  async deleteAccountAndData(): Promise<void> {
    await callApi('/account', { action: 'delete' });
    await signOut(auth).catch(() => undefined);
  },

  // ---------------------------------------------------------------------------
  // Notifications
  //
  // Written by the server (api/_notify) and only read here.
  // ---------------------------------------------------------------------------

  /** Live inbox, newest first. */
  subscribeToNotifications(
    onChange: (items: AppNotification[]) => void,
    onError?: (error: Error) => void
  ): Unsubscribe {
    const user = auth.currentUser;
    if (!user) throw new Error('User not authenticated');

    return onSnapshot(
      collection(db, 'users', user.uid, 'notifications'),
      (snapshot) => {
        const items = snapshot.docs
          .map((snap) => ({ ...(snap.data() as any), id: snap.id }) as AppNotification)
          .sort((a, b) => dateToMillis(b.createdAt) - dateToMillis(a.createdAt))
          .slice(0, 100);
        onChange(items);
      },
      (error) => onError?.(error)
    );
  },

  async markNotificationsRead(ids?: string[]): Promise<void> {
    const user = auth.currentUser;
    if (!user) return;

    const base = collection(db, 'users', user.uid, 'notifications');
    const targets = ids?.length
      ? ids
      : (await getDocs(query(base, where('readAt', '==', null)))).docs.map((d) => d.id);

    await Promise.all(
      targets.map((id) =>
        setDoc(doc(base, id), { readAt: new Date() }, { merge: true }).catch(() => undefined)
      )
    );
  },

  /**
   * Stores the device's push token on the profile so the server can reach it.
   * Tokens are per-device, so they are kept as a map keyed by token rather
   * than a single field that devices would overwrite from each other.
   */
  async savePushToken(token: string): Promise<void> {
    const user = auth.currentUser;
    if (!user || !token) return;
    try {
      await setDoc(
        doc(db, 'users', user.uid, 'pushTokens', token.replace(/[^\w-]/g, '_')),
        { token, platform: Platform.OS, updatedAt: new Date() },
        { merge: true }
      );
    } catch (error) {
      console.warn('Could not save push token:', error);
    }
  },

};

/**
 * The data layer screens talk to.
 *
 * In demo mode this is an in-memory implementation with a seeded user, so the
 * whole app is explorable without an account or a live database. Everywhere
 * else it is the Firestore-backed service above.
 */
export const dataService: typeof firestoreDataService = DEMO_MODE
  ? ({ ...firestoreDataService, ...demoService } as unknown as typeof firestoreDataService)
  : firestoreDataService;
