import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

const ROOT = join(__dirname, '..', '..');
const read = (file: string) => readFileSync(join(ROOT, file));

describe('the website around the app', () => {
  it('sends every page its own HTML, not the home page’s', () => {
    const { rewrites } = JSON.parse(read('vercel.json').toString()) as {
      rewrites: { source: string; destination: string }[];
    };
    const catchAll = rewrites.findIndex(({ destination }) => destination === '/index.html');
    const pages = readdirSync(join(ROOT, 'app'))
      .filter((file) => /^[a-z]\w*\.tsx$/.test(file) && file !== 'index.tsx')
      .map((file) => file.replace('.tsx', ''));
    assert.ok(pages.length > 10);
    for (const page of pages) {
      const at = rewrites.findIndex(({ source }) => source === `/${page}`);
      assert.ok(at >= 0 && at < catchAll, `vercel.json has no rewrite for /${page}`);
      assert.equal(rewrites[at].destination, `/${page}.html`);
    }
  });

  it('gives the icons a new address whenever the logo changes', () => {
    const version = createHash('md5').update(read('public/favicon.ico')).digest('hex').slice(0, 8);
    for (const file of ['app/+html.tsx', 'public/manifest.json']) {
      const addresses = read(file).toString().match(/(?:favicon\.ico|\/icons\/[\w-]+\.png)[^"]*/g) ?? [];
      assert.ok(addresses.length >= 3);
      for (const address of addresses) assert.match(address, new RegExp(`\\?v=${version}$`), file);
    }
  });
});
