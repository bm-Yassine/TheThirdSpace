import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getAdminDb, getStripe, paymentFrom } from './_lib';
import { recordPayment } from './_participation';

/**
 * Stripe webhook. This is the authoritative confirmation of payment —
 * the browser returning to a success URL is only a hint, since a user can
 * navigate there directly.
 */
export const config = {
  // Signature verification needs the exact bytes Stripe sent.
  api: { bodyParser: false },
};

const readRawBody = (request: VercelRequest): Promise<Buffer> =>
  new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    request.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
    request.on('end', () => resolve(Buffer.concat(chunks)));
    request.on('error', reject);
  });

export default async function handler(request: VercelRequest, response: VercelResponse) {
  if (request.method !== 'POST') {
    return response.status(405).json({ error: 'Method not allowed' });
  }

  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!webhookSecret) {
    return response.status(500).json({ error: 'STRIPE_WEBHOOK_SECRET is not configured' });
  }

  let event;
  try {
    const rawBody = await readRawBody(request);
    const signature = request.headers['stripe-signature'] as string;
    event = getStripe().webhooks.constructEvent(rawBody, signature, webhookSecret);
  } catch (error: any) {
    console.error('Webhook signature verification failed:', error?.message);
    return response.status(400).json({ error: 'Invalid signature' });
  }

  try {
    if (
      event.type === 'checkout.session.completed' ||
      event.type === 'checkout.session.async_payment_succeeded'
    ) {
      const payment = paymentFrom(event.data.object);
      if (payment) await recordPayment(getAdminDb(), payment);
    }

    return response.status(200).json({ received: true });
  } catch (error: any) {
    console.error('Webhook handling failed:', error);
    // A non-2xx tells Stripe to retry, which is what we want on a transient error.
    return response.status(500).json({ error: 'Handler failed' });
  }
}
