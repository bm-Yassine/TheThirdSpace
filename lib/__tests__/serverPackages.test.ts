import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

const API = join(__dirname, '..', '..', 'api');

/**
 * Vercel loads the server's packages the older way, which refuses a package
 * that only comes as an ES module. Node on a laptop accepts it, so everything
 * passed here while every signed-in request failed on the live site.
 */
describe('what the server loads', () => {
  it('loads on Vercel, not only here', () => {
    const packages = new Set(
      readdirSync(API).flatMap((file) =>
        [...readFileSync(join(API, file), 'utf8').matchAll(/(?:from |import\()'([^.'][^']*)'/g)]
          .map(([, name]) => name)
          .filter((name) => !name.startsWith('node:') && name !== '@vercel/node')
      )
    );
    assert.ok(packages.has('firebase-admin/auth') && packages.has('stripe'));

    const load = [...packages].map((name) => `require(${JSON.stringify(name)});`).join('');
    const run = spawnSync(process.execPath, ['--no-experimental-require-module', '-e', load], {
      cwd: API,
      encoding: 'utf8',
      env: { ...process.env, NODE_OPTIONS: '' },
    });
    assert.equal(run.status, 0, run.stderr);
  });
});
