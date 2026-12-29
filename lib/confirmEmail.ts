import { auth, authService } from '../Backend/firebase';
import { showAlert } from './alert';
import { DEMO_MODE } from './config';

/**
 * Whether this person has confirmed their email address, asking them to if not.
 *
 * Needed before hosting or writing to someone first. The security rules check
 * the same thing; this is what explains it. Someone who signs in with Google
 * is already confirmed.
 */
export const ensureConfirmedEmail = async (toDoWhat: string): Promise<boolean> => {
  if (DEMO_MODE) return true;
  const user = auth.currentUser;
  if (!user) return false;

  // The link is usually opened in another tab, which this one knows nothing
  // about until it asks.
  if (!user.emailVerified) await user.reload().catch(() => undefined);

  if (auth.currentUser?.emailVerified) {
    // The proof the rules read is in the token, which lasts an hour. Opening
    // the app again refreshes the account but keeps the old token, so someone
    // who had just confirmed was told no by the database.
    const proof = await auth.currentUser.getIdTokenResult().catch(() => null);
    if (proof?.claims.email_verified !== true) await auth.currentUser.getIdToken(true).catch(() => undefined);
    return true;
  }

  showAlert(
    'Confirm your email first',
    `You need a confirmed address to ${toDoWhat}. Open the link we sent to ${user.email}, then try again.`,
    [
      {
        text: 'Send it again',
        style: 'cancel',
        onPress: () =>
          authService
            .sendVerificationEmail()
            .then(() => showAlert('On its way', `Check ${user.email}, and the spam folder too.`))
            .catch(() => showAlert('That didn’t send', 'Wait a minute, then try again.')),
      },
      { text: 'OK' },
    ]
  );
  return false;
};
