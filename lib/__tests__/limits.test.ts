import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { DAILY } from '../limits';

describe('the daily limits', () => {
  const rules = readFileSync('firestore.rules', 'utf8');

  it('are the same in the app and in the database', () => {
    assert.ok(rules.includes(`counted('activitiesToday', eventId, ${DAILY.activitiesToday.most})`));
    assert.ok(rules.includes(`counted('messagesToday', messageId, ${DAILY.messagesToday.most})`));
  });

  it('say the number they stop at', () => {
    for (const { most, reached } of Object.values(DAILY)) assert.ok(reached.includes(String(most)));
  });
});
