/**
 * A stand-in for Stripe on this machine: the two calls the app makes, a page to
 * pay on, and the signed message Stripe sends once someone has. No card, no
 * money, and nothing leaves the machine. For testing only.
 *
 * It is stricter than it needs to be, so that a checkout Stripe would refuse is
 * refused here too.
 */
import { createServer, type IncomingMessage, type Server } from 'node:http';

import Stripe from 'stripe';

export const STRIPE_PORT = 5057;

type Session = {
  id: string; object: 'checkout.session'; url: string; status: 'open' | 'complete' | 'expired';
  payment_status: 'paid' | 'unpaid'; amount_total: number; currency: string; payment_intent: string | null;
  metadata: Record<string, string>; success_url: string; cancel_url: string; customer_email: string;
  name: string; receiptEmail: string;
};
export const sessions = new Map<string, Session>();
let made = 0;

const read = async (request: IncomingMessage) => {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  return new URLSearchParams(Buffer.concat(chunks).toString('utf8'));
};

class Bad extends Error {}
const must = (ok: unknown, message: string) => {
  if (!ok) throw new Bad(message);
};

const open = (form: URLSearchParams): Session => {
  const get = (name: string) => form.get(name) ?? '';
  const price = 'line_items[0][price_data]';
  const amount = Number(get(`${price}[unit_amount]`));
  const soonest = Date.now() / 1000 + 30 * 60;
  must(get('mode') === 'payment', 'mode');
  must(Number.isInteger(amount) && amount >= 50, 'unit_amount must be whole cents, and at least 50');
  must(get(`${price}[currency]`) === 'eur', 'currency');
  must(get('line_items[0][quantity]') === '1', 'quantity');
  must(get(`${price}[product_data][name]`), 'name');
  must(get('payment_method_types[0]') === 'card', 'payment_method_types');
  must(Number(get('expires_at')) >= soonest - 5 && Number(get('expires_at')) <= soonest + 23.5 * 3600, 'expires_at');
  must(URL.canParse(get('success_url')) && URL.canParse(get('cancel_url')), 'return addresses');

  const id = `cs_test_${Date.now()}${(made += 1)}`;
  const session: Session = {
    id, object: 'checkout.session', url: `http://localhost:${STRIPE_PORT}/pay/${id}`, status: 'open',
    payment_status: 'unpaid', amount_total: amount, currency: 'eur', payment_intent: null,
    metadata: { eventId: get('metadata[eventId]'), uid: get('metadata[uid]') },
    success_url: get('success_url'), cancel_url: get('cancel_url'), customer_email: get('customer_email'),
    name: get(`${price}[product_data][name]`), receiptEmail: get('payment_intent_data[receipt_email]'),
  };
  sessions.set(id, session);
  return session;
};

/** What pressing Pay does. Answers with where the buyer is sent next. */
export const payFor = async (id: string, tell: string, { quietly = false } = {}): Promise<string> => {
  const session = sessions.get(id);
  if (!session || session.status !== 'open') throw new Bad('This page is no longer open.');
  Object.assign(session, { status: 'complete', payment_status: 'paid', payment_intent: `pi_${id}` });
  if (!quietly) await tellTheApp(session, tell);
  return session.success_url.replace('{CHECKOUT_SESSION_ID}', id);
};

/** The webhook, signed as Stripe signs it. */
export const tellTheApp = (session: Session, to: string) => {
  const payload = JSON.stringify({
    id: `evt_${session.id}`, object: 'event', type: 'checkout.session.completed', data: { object: session },
  });
  const signature = new Stripe('sk_test_local_only').webhooks.generateTestHeaderString({
    payload, secret: process.env.STRIPE_WEBHOOK_SECRET!,
  });
  return fetch(to, { method: 'POST', body: payload, headers: { 'stripe-signature': signature } });
};

const safe = (text: string) => text.replace(/[&<>"]/g, (sign) => `&#${sign.charCodeAt(0)};`);
const page = (session: Session) => `<!doctype html><meta name="viewport" content="width=device-width">
<title>Pretend checkout</title>
<body style="font:16px system-ui;max-width:340px;margin:15vh auto;padding:0 20px">
<p>Stand-in for Stripe. No money moves.</p><h1>€${(session.amount_total / 100).toFixed(2)}</h1><p>${safe(session.name)}</p>
<form method="post"><button style="font:inherit;padding:12px 24px">Pay</button></form>
<p><a href="${safe(session.cancel_url)}">Go back without paying</a></p>`;

export const startStripe = async (webhook: string): Promise<Server> => {
  const server = createServer(async (request, response) => {
    const { pathname } = new URL(request.url ?? '/', 'http://localhost');
    const id = pathname.split('/').pop()!;
    const json = (code: number, value: unknown) =>
      response.writeHead(code, { 'Content-Type': 'application/json' }).end(JSON.stringify(value));
    try {
      if (pathname.startsWith('/v1/')) {
        if (request.headers.authorization !== `Bearer ${process.env.STRIPE_SECRET_KEY}`) return json(401, { error: { message: 'Bad key' } });
        if (request.method === 'POST' && pathname === '/v1/checkout/sessions') return json(200, open(await read(request)));
        const session = pathname.startsWith('/v1/checkout/sessions/') && sessions.get(id);
        return session ? json(200, session) : json(404, { error: { type: 'invalid_request_error', message: 'No such session' } });
      }
      const session = pathname.startsWith('/pay/') ? sessions.get(id) : undefined;
      if (!session) return response.writeHead(404).end('Not found');
      if (request.method === 'POST') return response.writeHead(303, { Location: await payFor(id, webhook) }).end();
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(page(session));
    } catch (error) {
      if (!(error instanceof Bad)) console.error('Stand-in for Stripe:', error);
      json(400, { error: { type: 'invalid_request_error', message: (error as Error).message } });
    }
  });
  await new Promise<void>((ready) => server.listen(STRIPE_PORT, '127.0.0.1', ready));
  return server;
};
