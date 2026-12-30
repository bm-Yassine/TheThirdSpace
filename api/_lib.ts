import type { VercelResponse } from '@vercel/node';
import Stripe from 'stripe';
import { cert, getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

import { Refusal, type Payment } from './_participation';

/**
 * Shared server-side helpers for the Vercel serverless functions.
 *
 * Everything in this directory runs on the server only. Secrets here
 * (STRIPE_SECRET_KEY, the service account) are plain Vercel environment
 * variables with no EXPO_PUBLIC_ prefix, so they are never bundled into
 * the client.
 */

export const getStripe = () => {
  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (!secretKey) throw new Error('STRIPE_SECRET_KEY is not configured');
  // A stand-in on this machine (`npm run local`), only ever next to the local
  // database. Vercel sets neither.
  const local = process.env.FIRESTORE_EMULATOR_HOST && process.env.STRIPE_LOCAL_PORT;
  return local
    ? new Stripe(secretKey, { host: '127.0.0.1', port: local, protocol: 'http' })
    : new Stripe(secretKey);
};

/** What we keep of a paid checkout, or null if it is not one of ours. */
export const paymentFrom = (session: Stripe.Checkout.Session): Payment | null => {
  const { eventId, uid } = session.metadata ?? {};
  // Some payment methods complete the checkout before the money arrives.
  if (!eventId || !uid || session.payment_status !== 'paid') return null;
  return {
    id: session.id,
    eventId,
    payerUid: uid,
    amount: (session.amount_total || 0) / 100,
    currency: session.currency,
    paymentIntent: typeof session.payment_intent === 'string' ? session.payment_intent : null,
  };
};

/**
 * Firebase Admin, authenticated with a service account supplied as a
 * base64-encoded JSON blob (FIREBASE_SERVICE_ACCOUNT_B64) so it survives
 * being pasted into an environment variable field.
 */
export const getAdminDb = () => {
  if (!getApps().length && process.env.FIRESTORE_EMULATOR_HOST) {
    // A throwaway database on this machine (`npm run local`). It has no
    // secrets to ask for, and Vercel never sets this.
    initializeApp({ projectId: process.env.GCLOUD_PROJECT });
  } else if (!getApps().length) {
    const encoded = process.env.FIREBASE_SERVICE_ACCOUNT_B64;
    if (!encoded) throw new Error('FIREBASE_SERVICE_ACCOUNT_B64 is not configured');

    const serviceAccount = JSON.parse(Buffer.from(encoded, 'base64').toString('utf8'));
    initializeApp({
      credential: cert(serviceAccount),
      projectId: serviceAccount.project_id,
    });
  }
  return getFirestore(getApp());
};

/** Verifies the caller's Firebase ID token and returns their uid. */
export const requireUid = async (authorizationHeader?: string): Promise<string> => {
  return (await requireUser(authorizationHeader)).uid;
};

/** The addresses in MODERATOR_EMAILS. Unset, there are none. */
export const moderators = (): string[] =>
  (process.env.MODERATOR_EMAILS || '')
    .split(',')
    .map((address) => address.trim().toLowerCase())
    .filter(Boolean);

export class SignInNeeded extends Error {
  constructor() {
    super('Sign in again to continue.');
  }
}

/** The verified token itself, for the few places that need more than the uid. */
export const requireUser = async (authorizationHeader?: string) => {
  const token = authorizationHeader?.replace(/^Bearer\s+/i, '').trim();
  if (!token) throw new SignInNeeded();

  const { getAuth } = await import('firebase-admin/auth');
  getAdminDb(); // ensures the admin app is initialised
  try {
    return await getAuth().verifyIdToken(token);
  } catch {
    throw new SignInNeeded();
  }
};

/**
 * Answers with what went wrong. Something the person can act on is passed on as
 * it is; anything else is logged here and described only in general terms.
 */
export const sendError = (response: VercelResponse, error: unknown, where: string) => {
  if (error instanceof Refusal) return response.status(error.httpStatus).json({ error: error.message });
  if (error instanceof SignInNeeded) return response.status(401).json({ error: error.message });
  console.error(`${where} failed:`, error);
  return response.status(500).json({ error: 'Something went wrong on our side. Try again.' });
};
