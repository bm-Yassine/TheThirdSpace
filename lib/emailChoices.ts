import { doc, getDoc, setDoc } from 'firebase/firestore';

import { db } from '../Backend/firebase';
import { DEMO_MODE } from './config';

/**
 * Which emails someone wants. Kept where only they and the server can read it.
 *
 * Reminders are about places they already hold, so they are on until turned
 * off. The weekly one is a suggestion, so it is off until asked for.
 */
export type EmailChoices = { reminders: boolean; weekly: boolean };

export const DEFAULT_CHOICES: EmailChoices = { reminders: true, weekly: false };

let demo = DEFAULT_CHOICES;

const settings = (uid: string) => doc(db, 'users', uid, 'private', 'settings');

export const loadEmailChoices = async (uid: string): Promise<EmailChoices> => {
  if (DEMO_MODE) return demo;
  const snapshot = await getDoc(settings(uid));
  return { ...DEFAULT_CHOICES, ...(snapshot.data()?.email ?? {}) };
};

export const saveEmailChoices = async (uid: string, choices: Partial<EmailChoices>): Promise<void> => {
  if (DEMO_MODE) {
    demo = { ...demo, ...choices };
    return;
  }
  await setDoc(settings(uid), { email: choices }, { merge: true });
};
