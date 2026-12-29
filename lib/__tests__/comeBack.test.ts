import assert from 'node:assert/strict';
import { it } from 'node:test';

import { placeToReturnTo, rememberPlace } from '../comeBack';

it('returns people to where they were asked to sign in', () => {
  assert.equal(placeToReturnTo(), '/home');
  rememberPlace('/activity_detail', { eventId: 'a b', payment: undefined });
  for (const step of ['/login', '/legal', '/login', '/onboarding', '/']) rememberPlace(step, { tab: 'terms' });
  assert.equal(placeToReturnTo(), '/activity_detail?eventId=a+b');
  rememberPlace('/chats');
  assert.equal(placeToReturnTo(), '/chats');
});
