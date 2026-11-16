import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { formatPrice, formatTotal, parsePrice, toMinorUnits } from '../money';

describe('formatPrice', () => {
  it('calls nothing "Free"', () => {
    assert.equal(formatPrice(0), 'Free');
    assert.equal(formatPrice(undefined), 'Free');
    assert.equal(formatPrice(null), 'Free');
    assert.equal(formatPrice(''), 'Free');
  });

  it('drops the decimals on a round price', () => {
    assert.equal(formatPrice(12), '€12');
    assert.equal(formatPrice('32'), '€32');
  });

  it('keeps two decimals otherwise', () => {
    assert.equal(formatPrice(12.5), '€12.50');
  });

  it('does not print a negative or unreadable amount as a price', () => {
    assert.equal(formatPrice(-5), 'Free');
    assert.equal(formatPrice('abc'), 'Free');
  });
});

describe('formatTotal', () => {
  it('always shows cents on a checkout total', () => {
    assert.equal(formatTotal(25), '€25.00');
    assert.equal(formatTotal(12.5), '€12.50');
  });
});

describe('parsePrice', () => {
  const amount = (text: string) => {
    const result = parsePrice(text);
    assert.ok(result.ok, `"${text}" should parse`);
    return result.ok ? result.amount : NaN;
  };

  it('reads an empty field and "free" as free', () => {
    assert.equal(amount(''), 0);
    assert.equal(amount('  '), 0);
    assert.equal(amount('Free'), 0);
    assert.equal(amount('0'), 0);
  });

  it('reads the ways people write euros', () => {
    assert.equal(amount('12'), 12);
    assert.equal(amount('12.5'), 12.5);
    assert.equal(amount('12,50'), 12.5);
    assert.equal(amount('€12'), 12);
    assert.equal(amount('12 €'), 12);
    assert.equal(amount('12 euros'), 12);
  });

  it('refuses something unreadable instead of making the event free', () => {
    for (const text of ['abc', '12abc', '$12', '1.234', '12.5.3', '-5', '1e3']) {
      const result = parsePrice(text);
      assert.equal(result.ok, false, `"${text}" should not parse`);
    }
  });

  it('refuses a price Stripe cannot charge', () => {
    const result = parsePrice('0.20');
    assert.deepEqual(result, { ok: false, reason: 'too-small' });
  });
});

describe('toMinorUnits', () => {
  it('converts euros to cents without float drift', () => {
    assert.equal(toMinorUnits(12.5), 1250);
    assert.equal(toMinorUnits(19.99), 1999);
    assert.equal(toMinorUnits(0.1 + 0.2), 30);
  });
});
