import { Platform } from 'react-native';

import { auth, db } from '../Backend/firebase';
import { collection, doc, setDoc } from 'firebase/firestore';
import { DEMO_MODE } from './config';
import type { SignalAction, SignalRow } from './habits';
import type { Event } from './types';

/**
 * Interaction logging.
 *
 * Read back by `lib/taste.ts` to put the person's own feed in order: what they
 * open, save and join says more than what they ticked when they signed up. Each
 * impression also keeps what the ranking saw in it, from which the server learns
 * how much each part should count (lib/tuning).
 *
 * Deliberately minimal: which activity, what kind, what was done and when. No
 * dwell tracking, no scroll telemetry, nothing beyond what the privacy policy
 * says.
 */

/** Impressions are frequent; batching keeps this off the critical path. */
let pending: (SignalRow & {
  /** Per-signal values at the moment of the impression. */
  features?: Record<string, number>;
})[] = [];
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let flushAt = Infinity;

/** What someone did is worth more than what went by, and there is less of it. */
const FLUSH_AFTER_MS = { shown: 45_000, done: 3000 };
const MAX_BATCH = 40;

const flush = async () => {
  flushTimer = null;
  flushAt = Infinity;
  const batch = pending;
  pending = [];
  if (batch.length === 0) return;

  const user = auth.currentUser;
  if (!user) return;

  try {
    // One document per batch rather than per event: cheaper, and the shape is
    // still trivially expandable into rows for training.
    const ref = doc(collection(db, 'users', user.uid, 'signals'));
    await setDoc(ref, { id: ref.id, events: batch, recordedAt: new Date() });
  } catch {
    // Telemetry must never surface to the user or block anything.
  }
};

export const recordSignal = (
  event: Pick<Event, 'id' | 'type' | 'tags'>,
  action: SignalAction,
  /** The values behind its place in the feed. Without them there is nothing to learn from. */
  features?: Record<string, number>
) => {
  // Demo mode has no user and no database; logging there would be noise.
  if (DEMO_MODE || !auth.currentUser) return;

  // How near it was stays here: from a few of those, anyone could work out where
  // someone is, and that never leaves their device.
  const { proximity, ...rest } = features ?? {};
  pending.push({
    eventId: String(event.id),
    action,
    at: Date.now(),
    ...(event.type ? { type: event.type } : {}),
    ...(event.tags?.length ? { tags: event.tags.slice(0, 6) } : {}),
    ...(features ? { features: rest } : {}),
  });

  if (pending.length >= MAX_BATCH) {
    flush();
    return;
  }
  const due = Date.now() + (action === 'impression' ? FLUSH_AFTER_MS.shown : FLUSH_AFTER_MS.done);
  if (due < flushAt) {
    if (flushTimer) clearTimeout(flushTimer);
    flushAt = due;
    flushTimer = setTimeout(flush, due - Date.now());
  }
};

/** Called when the feed unmounts so the tail of a session is not lost. */
export const flushSignals = () => {
  if (flushTimer) clearTimeout(flushTimer);
  return flush();
};

// Closing the tab or going to another one, before the timer.
if (Platform.OS === 'web' && typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushSignals();
  });
}
