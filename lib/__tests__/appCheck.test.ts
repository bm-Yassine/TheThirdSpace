import assert from 'node:assert/strict';
import { after, before, describe, it, mock } from 'node:test';

import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app';
import { getToken } from 'firebase/app-check';

import { RECAPTCHA_PATIENCE_MS, startAppCheck } from '../appCheck';

/** Just enough of a page for the library to put its script tag in. */
const page = () => {
  const scripts: any[] = [];
  const element = () => {
    const listeners: Record<string, () => void> = {};
    return {
      style: {},
      src: '',
      addEventListener: (name: string, run: () => void) => (listeners[name] = run),
      fail: () => listeners.error?.(),
    };
  };
  (globalThis as any).self = globalThis;
  (globalThis as any).document = {
    createElement: element,
    head: { appendChild: (script: any) => scripts.push(script) },
    body: { appendChild: () => undefined },
    querySelector: () => scripts.at(-1) ?? null,
  };
  return scripts;
};

const STILL_WAITING = Symbol('still waiting');
const soon = () => new Promise((resolve) => setImmediate(() => setImmediate(() => resolve(STILL_WAITING))));

describe('when Google’s script does not load', () => {
  let app: FirebaseApp;
  let count = 0;
  const start = () => {
    app = initializeApp({ apiKey: 'k', projectId: 'p', appId: '1:1:web:1' }, `app-check-${count++}`);
    const answer = getToken(startAppCheck(app, 'site-key')).then(
      () => 'proof',
      () => 'no proof'
    );
    return answer;
  };

  before(() => mock.timers.enable({ apis: ['setTimeout'] }));
  after(async () => {
    mock.timers.reset();
    delete (globalThis as any).document;
    delete (globalThis as any).self;
  });

  it('goes on at once when it is blocked', async () => {
    const scripts = page();
    const answer = start();
    assert.match(scripts[0].src, /recaptcha\/enterprise/);
    assert.equal(await Promise.race([answer, soon()]), STILL_WAITING);
    scripts[0].fail();
    assert.equal(await answer, 'no proof');
    await deleteApp(app);
  });

  it('goes on after a few seconds when nothing comes back', async () => {
    page();
    const answer = start();
    mock.timers.tick(RECAPTCHA_PATIENCE_MS - 1);
    assert.equal(await Promise.race([answer, soon()]), STILL_WAITING);
    mock.timers.tick(1);
    assert.equal(await answer, 'no proof');
    await deleteApp(app);
  });
});
