import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getAuth } from 'firebase-admin/auth';
import { getStorage } from 'firebase-admin/storage';

import { eraseAccount } from './_account';
import { getAdminDb, requireUser, sendError } from './_lib';
import { Refusal } from './_participation';

/** A stolen, still-open session should not be enough to erase someone. */
const FRESH_SIGN_IN_SECONDS = 10 * 60;

/** Closing an account. See ./_account for what goes and what stays. */
export default async function handler(request: VercelRequest, response: VercelResponse) {
  if (request.method !== 'POST') {
    return response.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const person = await requireUser(request.headers.authorization);
    if (request.body?.action !== 'delete') throw new Refusal('Unknown action');
    if (Date.now() / 1000 - person.auth_time > FRESH_SIGN_IN_SECONDS) {
      throw new Refusal('Sign in again first, then delete your account.', 403);
    }

    await eraseAccount(getAdminDb(), person.uid);

    const bucket = getStorage().bucket(process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET);
    await Promise.all(
      ['avatars', 'events', 'audio'].map((folder) =>
        bucket.deleteFiles({ prefix: `${folder}/${person.uid}/` }).catch((error) =>
          console.error(`Could not clear ${folder}/${person.uid}:`, error)
        )
      )
    );

    // Last, so that a failure anywhere above leaves them able to try again.
    await getAuth().deleteUser(person.uid);
    return response.status(200).json({ deleted: true });
  } catch (error) {
    return sendError(response, error, 'account');
  }
}
