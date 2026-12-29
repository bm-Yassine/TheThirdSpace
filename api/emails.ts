import type { VercelRequest, VercelResponse } from '@vercel/node';

import { getAdminDb } from './_lib';
import { isRealUnsubscribe, type EmailKind } from './_email';
import { escapeHtml } from '../lib/eventPreview';

/**
 * The "Stop these emails" link.
 *
 * Opening it only asks: mail apps open links by themselves to check them, and
 * that must not unsubscribe anyone. Pressing the button does it, and so does
 * the mail app's own unsubscribe button, which posts here directly.
 */
export default async function handler(request: VercelRequest, response: VercelResponse) {
  const one = (value: unknown) => String((Array.isArray(value) ? value[0] : value) ?? '');
  const uid = one(request.query.u);
  const kind = one(request.query.k) as EmailKind;
  const token = one(request.query.t);

  response.setHeader('Content-Type', 'text/html; charset=utf-8');
  response.setHeader('Cache-Control', 'no-store');
  if (!uid || uid.includes('/') || !['reminders', 'weekly'].includes(kind) || !isRealUnsubscribe(uid, kind, token)) {
    return response.status(400).send(page('This link doesn’t work', 'You can change your emails from your profile instead.'));
  }

  const what = kind === 'weekly' ? 'the weekly suggestions' : 'emails about your activities';
  if (request.method === 'POST') {
    try {
      await getAdminDb()
        .collection('users').doc(uid)
        .collection('private').doc('settings')
        .set({ email: { [kind]: false } }, { merge: true });
    } catch (error) {
      console.error('Unsubscribe failed:', error);
      return response.status(500).send(page('That didn’t work', 'Try again in a minute, or change it from your profile.'));
    }
    return response.status(200).send(page('Done', `You won’t get ${what} any more. You can turn them back on from your profile.`));
  }
  return response
    .status(200)
    .send(page('Stop these emails?', `You’ll no longer get ${what}.`, '<form method="post"><button>Stop them</button></form>'));
}

const page = (title: string, body: string, extra = '') => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>${escapeHtml(title)} | The Third Space</title>
<style>:root{color-scheme:light dark}body{margin:0;min-height:100vh;display:grid;place-items:center;text-align:center;
font:16px/1.55 Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;background:#F5F2EC;color:#15172A}
main{padding:28px;max-width:380px}img{border-radius:18px}h1{font-size:26px;margin:18px 0 6px}p{margin:0 0 22px;opacity:.78}
button{border:0;border-radius:999px;padding:14px 28px;font:600 16px inherit;font-family:inherit;background:#4F46E5;color:#fff;cursor:pointer}
@media (prefers-color-scheme:dark){body{background:#0B0F1A;color:#F5F6FB}}</style></head>
<body><main><img src="/icons/icon-192.png" width="64" height="64" alt=""><h1>${escapeHtml(title)}</h1><p>${escapeHtml(body)}</p>${extra}</main></body></html>`;
