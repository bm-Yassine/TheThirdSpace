import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { isUnread } from '../unread';

const at = (iso: string) => new Date(iso);
const base = {
  lastMessage: 'See you at 7',
  lastMessageSenderId: 'them',
  updatedAt: at('2026-11-20T18:00:00Z'),
};

describe('isUnread', () => {
  it('is unread when they wrote after you last looked', () => {
    assert.equal(isUnread({ ...base, readAt: { me: at('2026-11-20T17:00:00Z') } }, 'me'), true);
  });

  it('is read once you have opened it since', () => {
    assert.equal(isUnread({ ...base, readAt: { me: at('2026-11-20T18:00:05Z') } }, 'me'), false);
  });

  it('never counts your own message', () => {
    assert.equal(isUnread({ ...base, lastMessageSenderId: 'me' }, 'me'), false);
  });

  it('ignores a thread nobody has written in', () => {
    assert.equal(isUnread({ lastMessage: '', lastMessageSenderId: null, updatedAt: base.updatedAt }, 'me'), false);
  });

  it('treats a thread from before read times existed as unread if they spoke last', () => {
    assert.equal(isUnread(base, 'me'), true);
  });

  it("does not take the other person's read time for yours", () => {
    assert.equal(isUnread({ ...base, readAt: { them: at('2026-11-21T00:00:00Z') } }, 'me'), true);
  });

  it('reads Firestore timestamps', () => {
    const stamp = (date: Date) => ({ toMillis: () => date.getTime() });
    assert.equal(
      isUnread({ ...base, updatedAt: stamp(base.updatedAt), readAt: { me: { seconds: 1 } } }, 'me'),
      true
    );
  });
});
