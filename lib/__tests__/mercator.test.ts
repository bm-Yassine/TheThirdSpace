import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { latToY, lonToX, xToLon, yToLat, zoomToFit } from '../mercator';

const PARIS = { latitude: 48.8566, longitude: 2.3522 };
const PHONE = { width: 390, height: 844 };
const near = (north: number, east: number) => ({
  latitude: PARIS.latitude + north / 111,
  longitude: PARIS.longitude + east / 73,
});

describe('mercator', () => {
  it('goes there and back', () => {
    assert.ok(Math.abs(xToLon(lonToX(PARIS.longitude, 12), 12) - PARIS.longitude) < 1e-9);
    assert.ok(Math.abs(yToLat(latToY(PARIS.latitude, 12), 12) - PARIS.latitude) < 1e-9);
  });

  it('is closer in when everything is close by', () => {
    const tight = zoomToFit(PARIS, [near(0.5, 0.5), near(-0.5, 0.3)], PHONE);
    const wide = zoomToFit(PARIS, [near(8, 5), near(-7, 6)], PHONE);
    assert.ok(tight > wide, `${tight} is not closer than ${wide}`);
  });

  it('keeps what it promised to show inside the screen', () => {
    const points = [near(2, 2), near(-3, 1), near(1, -3), near(2, -2)];
    const zoom = zoomToFit(PARIS, points, PHONE);
    points.forEach((point) => {
      assert.ok(Math.abs(lonToX(point.longitude, zoom) - lonToX(PARIS.longitude, zoom)) < PHONE.width / 2);
      assert.ok(Math.abs(latToY(point.latitude, zoom) - latToY(PARIS.latitude, zoom)) < PHONE.height / 2);
    });
  });

  it('does not let one far-off activity shrink the city', () => {
    const city = [near(1, 1), near(-1, 1), near(1, -1), near(-1, -1)];
    assert.equal(zoomToFit(PARIS, [...city, near(400, 100)], PHONE), zoomToFit(PARIS, city, PHONE));
  });

  it('settles on something sensible with nothing, or one, to show', () => {
    assert.equal(zoomToFit(PARIS, [], PHONE), 13);
    assert.equal(zoomToFit(PARIS, [PARIS], PHONE), 13);
  });
});
