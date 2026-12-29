import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { ENTERS, MARK, MARK_CENTRES, MARK_RINGS, weightAt } from '../../constants/mark';

const near = (a: number, b: number, within = 1e-6) => assert.ok(Math.abs(a - b) < within, `${a} is not ${b}`);

describe('the mark', () => {
  it('starts thinning exactly where a ring crosses into another', () => {
    // A point on the top ring, at an angle from the direction of the middle (straight down).
    const top = MARK_CENTRES[0];
    const onTop = (angle: number) => ({
      x: top.x + MARK.radius * Math.cos(Math.PI / 2 - angle),
      y: top.y + MARK.radius * Math.sin(Math.PI / 2 - angle),
    });
    const [, right, left] = MARK_CENTRES;
    for (const [angle, other] of [[ENTERS, right], [-ENTERS, left]] as const) {
      const enters = onTop(angle);
      near(Math.hypot(enters.x - other.x, enters.y - other.y), MARK.radius);
    }
  });

  it('is full on the outside, lightest nearest the centre, and only ever thins on the way in', () => {
    near(weightAt(Math.PI).weight, MARK.thick);
    near(weightAt(ENTERS).weight, MARK.thick);
    near(weightAt(0).weight, MARK.thin);
    let last = MARK.thick;
    for (let angle = Math.PI; angle >= 0; angle -= 0.01) {
      const { weight } = weightAt(angle);
      assert.ok(weight <= last + 1e-9);
      near(weight, weightAt(-angle).weight);
      last = weight;
    }
  });

  it('has three closed rings, each with an open inside', () => {
    assert.equal(MARK_RINGS.length, 3);
    for (const path of MARK_RINGS) {
      assert.equal(path.match(/M/g)?.length, 2);
      assert.equal(path.match(/Z/g)?.length, 2);
      assert.doesNotMatch(path, /NaN/);
    }
  });
});
