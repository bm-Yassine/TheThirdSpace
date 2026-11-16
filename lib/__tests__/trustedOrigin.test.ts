import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { PRODUCTION_ORIGIN, isTrustedOrigin, trustedOrigin } from '../trustedOrigin';

describe('isTrustedOrigin', () => {
  it('accepts production, with and without www', () => {
    assert.ok(isTrustedOrigin('https://thethirdspaceapp.com'));
    assert.ok(isTrustedOrigin('https://www.thethirdspaceapp.com'));
  });

  it("accepts this project's own Vercel deployments", () => {
    assert.ok(isTrustedOrigin('https://third-space-app.vercel.app'));
    assert.ok(isTrustedOrigin('https://third-space-5dbn27oun-bm-yassines-projects.vercel.app'));
    assert.ok(isTrustedOrigin('https://third-space-app-git-main-bm-yassines-projects.vercel.app'));
  });

  it('accepts local development over http', () => {
    assert.ok(isTrustedOrigin('http://localhost:8081'));
    assert.ok(isTrustedOrigin('http://127.0.0.1:8081'));
  });

  it('refuses another site', () => {
    for (const value of [
      'https://evil.example.com',
      // Lookalikes: our name as a subdomain or prefix of someone else's.
      'https://thethirdspaceapp.com.evil.com',
      'https://evilthethirdspaceapp.com',
      'https://third-space-app.vercel.app.evil.com',
      // Somebody else's Vercel project.
      'https://not-ours.vercel.app',
      // Production must be https.
      'http://thethirdspaceapp.com',
      // Credentials in the URL point the browser somewhere else entirely.
      'https://thethirdspaceapp.com@evil.com',
      'javascript:alert(1)',
      'not a url',
      '',
      undefined,
      null,
    ]) {
      assert.equal(isTrustedOrigin(value as string), false, `trusted: ${value}`);
    }
  });

  it('refuses anything more than an origin', () => {
    assert.equal(isTrustedOrigin('https://thethirdspaceapp.com/redirect?to=evil'), false);
    assert.equal(isTrustedOrigin('https://thethirdspaceapp.com/#x'), false);
  });
});

describe('trustedOrigin', () => {
  it('honours a trusted request', () => {
    assert.equal(
      trustedOrigin('https://third-space-app.vercel.app', undefined, 'thethirdspaceapp.com'),
      'https://third-space-app.vercel.app'
    );
  });

  it('ignores an untrusted request and uses the headers instead', () => {
    assert.equal(
      trustedOrigin('https://evil.example.com', 'https://thethirdspaceapp.com', undefined),
      'https://thethirdspaceapp.com'
    );
    assert.equal(
      trustedOrigin('https://evil.example.com', undefined, 'www.thethirdspaceapp.com'),
      'https://www.thethirdspaceapp.com'
    );
  });

  it('falls back to production when nothing can be trusted', () => {
    // Headers are attacker-controlled too; a forged Host must not win.
    assert.equal(
      trustedOrigin('https://evil.example.com', 'https://evil.example.com', 'evil.example.com'),
      PRODUCTION_ORIGIN
    );
    assert.equal(trustedOrigin(undefined, undefined, undefined), PRODUCTION_ORIGIN);
    assert.equal(trustedOrigin({ not: 'a string' }, undefined, undefined), PRODUCTION_ORIGIN);
  });
});
