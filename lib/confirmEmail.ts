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

  if (!user.emailVerified) {
    // The link is usually opened in another tab, which this one knows nothing
    // about until it asks.
    await user.reload().catch(() => undefined);
    // The proof the rules read is in the token, and that has to be renewed too.
    if (auth.currentUser?.emailVerified) await auth.currentUser.getIdToken(true).catch(() => undefined);
  }
  if (auth.currentUser?.emailVerified) return true;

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
