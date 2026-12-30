/**
 * The site as Vercel serves it, on this machine: the built app, the functions
 * in api/, and the rewrites in vercel.json. For testing only.
 */
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { extname, join, normalize } from 'node:path';

const ROOT = join(__dirname, '..');
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.txt': 'text/plain',
  '.xml': 'application/xml', '.webmanifest': 'application/manifest+json',
};

const bodyOf = async (request: IncomingMessage) => {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  const text = Buffer.concat(chunks).toString('utf8');
  if (!text) return undefined;
  if (String(request.headers['content-type']).includes('json')) return JSON.parse(text);
  return Object.fromEntries(new URLSearchParams(text));
};

const callFunction = async (name: string, query: URLSearchParams, request: any, response: any) => {
  // Files starting with an underscore are shared code, not addresses.
  if (!/^[a-z-]+$/.test(name) || !existsSync(join(ROOT, 'api', `${name}.ts`))) {
    response.statusCode = 404;
    return response.end('Not found');
  }
  const endpoint = require(join(ROOT, 'api', `${name}.ts`));
  request.query = Object.fromEntries(query);
  if (endpoint.config?.api?.bodyParser !== false) request.body = await bodyOf(request);
  response.status = (code: number) => ((response.statusCode = code), response);
  response.json = (value: unknown) => {
    response.setHeader('Content-Type', 'application/json');
    response.end(JSON.stringify(value));
    return response;
  };
  response.send = (value: string) => (response.end(value), response);
  await endpoint.default(request, response);
};

const sendFile = (path: string, response: ServerResponse) => {
  response.setHeader('Content-Type', TYPES[extname(path)] ?? 'application/octet-stream');
  createReadStream(path).pipe(response);
};

export const startServer = async (port: number, site?: string): Promise<Server> => {
  const server = createServer(async (request, response) => {
    const url = new URL(request.url ?? '/', `http://127.0.0.1:${port}`);
    try {
      const shared = /^\/e\/([^/]+)$/.exec(url.pathname);
      if (shared) return await callFunction('event-preview', new URLSearchParams({ id: decodeURIComponent(shared[1]) }), request, response);
      if (url.pathname.startsWith('/api/')) return await callFunction(url.pathname.slice(5), url.searchParams, request, response);

      const path = join(site ?? '', normalize(decodeURIComponent(url.pathname)));
      if (!site || !path.startsWith(site)) return response.writeHead(404).end();
      const file = [path, `${path}.html`].find((option) => existsSync(option) && statSync(option).isFile());
      if (file) return sendFile(file, response);
      if (extname(path)) return response.writeHead(404).end('Not found');
      sendFile(join(site, 'index.html'), response);
    } catch (error) {
      console.error(url.pathname, error);
      if (!response.headersSent) response.writeHead(500).end();
    }
  });
  await new Promise<void>((ready) => server.listen(port, '127.0.0.1', ready));
  return server;
};

/** Variables the functions expect, with values that open nothing real. */
export const pretendSecrets = () => {
  // Whatever this shell happens to hold must not be used from here.
  for (const name of ['FIREBASE_SERVICE_ACCOUNT_B64', 'RESEND_API_KEY']) delete process.env[name];
  Object.assign(process.env, {
    CRON_SECRET: 'local-only',
    MODERATOR_EMAILS: 'mod@example.test',
    STRIPE_SECRET_KEY: 'sk_test_local_only',
    STRIPE_WEBHOOK_SECRET: 'whsec_local_only',
    STRIPE_LOCAL_PORT: '5057',
    EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET: `${process.env.GCLOUD_PROJECT}.appspot.com`,
  });
};

export const assertLocal = () => {
  if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.GCLOUD_PROJECT?.startsWith('demo-')) {
    throw new Error('Run this through `npm run test:local` or `npm run local`, which start a local database first.');
  }
};

