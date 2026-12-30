import type { VercelRequest, VercelResponse } from '@vercel/node';

import { CURRENCY, toMinorUnits } from '../lib/money';
import { trustedOrigin } from '../lib/trustedOrigin';
import { getAdminDb, getStripe, requireUser, sendError } from './_lib';
import { Refusal, join, readyToPay } from './_participation';

/**
 * Opens Stripe's checkout page for a place at a paid activity.
 *
 * The price is read from the activity here rather than taken from the request,
 * or anyone could buy a place for whatever they liked. The place is checked
 * here too, before any money moves: a full, cancelled or not-yet-approved
 * activity turns the person away instead of charging them.
 */
export default async function handler(request: VercelRequest, response: VercelResponse) {
  if (request.method !== 'POST') {
    return response.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const person = await requireUser(request.headers.authorization);
    const { eventId, returnUrl } = request.body || {};
    if (!eventId || typeof eventId !== 'string' || eventId.includes('/')) {
      throw new Refusal('Which activity?');
    }

    const db = getAdminDb();
    // Harmless if they have already asked; it is what holds their row for the
    // payment to settle against.
    await join(db, eventId, person.uid);
    const event = await readyToPay(db, eventId, person.uid);

    // Where Stripe sends the buyer afterwards. A caller-supplied address is
    // only honoured when it is one of ours: otherwise a crafted link could
    // walk someone through a real payment and land them on another site.
    const origin = trustedOrigin(returnUrl, request.headers.origin, request.headers.host);
    const page = `${origin}/activity_detail?eventId=${encodeURIComponent(eventId)}`;

    const session = await getStripe().checkout.sessions.create({
      mode: 'payment',
      // Cards, with Apple Pay and Google Pay. Some other ways to pay take days
      // to arrive, and a place cannot wait that long.
      payment_method_types: ['card'],
      customer_email: person.email,
      // Named here, or no receipt goes out unless the account is set to send them.
      payment_intent_data: { receipt_email: person.email },
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: CURRENCY,
            unit_amount: toMinorUnits(Number(event.cost)),
            product_data: {
              name: event.title || 'A place at an activity',
              description: event.location ? `in ${event.location}` : undefined,
            },
          },
        },
      ],
      // Read back by the webhook to give the right person their place.
      metadata: { eventId, uid: person.uid },
      // The shortest Stripe allows. A page left open overnight should not
      // still be able to buy a place that has long gone.
      expires_at: Math.floor(Date.now() / 1000) + 31 * 60,
      success_url: `${page}&payment=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${page}&payment=cancelled`,
    });

    return response.status(200).json({ url: session.url, sessionId: session.id });
  } catch (error) {
    return sendError(response, error, 'create-checkout-session');
  }
}
