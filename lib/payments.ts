import { Platform } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { callApi } from '../Backend/firebase';
import { DEMO_MODE, STRIPE_ENABLED } from './config';
import { demoService } from './demoService';

/**
 * Client half of the Stripe Checkout flow.
 *
 * The server owns the price and the confirmation; this module only starts the
 * session and hands the user over to Stripe's hosted page. That avoids
 * shipping a native Stripe SDK, so the same code path works on web, iOS and
 * Android.
 *
 * Only demo mode ever pretends to pay. If the key is missing anywhere else,
 * paying is unavailable and says so: falling back to a pretend payment there
 * would hand out free places.
 */

export const paymentMode = (): 'stripe' | 'demo' | 'unavailable' =>
  DEMO_MODE ? 'demo' : STRIPE_ENABLED ? 'stripe' : 'unavailable';

/** Sends the person to Stripe. The server checks the place is theirs to buy. */
export const startCheckout = async (eventId: string) => {
  const origin =
    Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : undefined;

  const { url } = await callApi('/create-checkout-session', {
    eventId,
    returnUrl: origin,
  });

  if (!url) throw new Error('Stripe did not return a checkout URL');

  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    window.location.assign(url);
    return { redirected: true as const };
  }

  await WebBrowser.openBrowserAsync(url);
  return { redirected: false as const };
};

/** Settles a Checkout Session immediately on return, ahead of the webhook. */
export const confirmCheckout = async (sessionId: string) => {
  return callApi('/confirm-checkout', { sessionId }) as Promise<{
    paid: boolean;
    eventId?: string;
    status?: string;
    /** Why the money is owed back, when it is. */
    goingBack?: 'cancelled' | 'removed' | 'twice' | null;
  }>;
};

/** Demo mode's stand-in for Stripe: the same steps, with no money in them. */
export const runDemoPayment = async (eventId: string) => {
  await demoService.joinEvent(eventId);
  await demoService.completeDemoPayment(eventId);
};
