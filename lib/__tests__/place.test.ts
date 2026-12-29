import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { distanceKm } from '../geo';
import { fullPlace, pinFor, publicPlace } from '../place';
import type { Event } from '../types';

const bar = {
  location: 'Le Perchoir',
  address: '14 Rue Crespin du Gast, Quartier Saint-Ambroise, 75011 Paris',
  area: 'Quartier Saint-Ambroise, 75011 Paris',
  latitude: 48.86629,
  longitude: 2.38234,
};

describe('what everyone sees', () => {
  it('is the part of town, never the name, the street or the exact spot', () => {
    assert.deepEqual(publicPlace(bar), { location: bar.area, latitude: 48.87, longitude: 2.38 });
  });

  it('is nothing at all for a place that was only typed', () => {
    assert.deepEqual(publicPlace({ location: '3 rue du Secret, code 45B' }), {
      location: undefined, latitude: undefined, longitude: undefined,
    });
  });

  it('is the same for neighbours, so the spot cannot be worked back', () => {
    assert.deepEqual(publicPlace({ ...bar, latitude: 48.8689, longitude: 2.3811 }), publicPlace(bar));
  });
});

it('gives the whole address to whoever may know', () => {
  assert.equal(fullPlace(bar), 'Le Perchoir, 14 Rue Crespin du Gast, Quartier Saint-Ambroise, 75011 Paris');
  assert.equal(fullPlace({ location: 'Chez Nour' }), 'Chez Nour');
});

it('sets pins that share a spot apart, inside the same part of town', () => {
  const at = (id: string) => pinFor({ id, latitude: 48.87, longitude: 2.38 } as Event)!;
  assert.notDeepEqual(at('one'), at('two'));
  assert.deepEqual(at('one'), at('one'));
  for (const id of ['one', 'two', 'x', 'k3jd9sKQ']) {
    assert.ok(distanceKm(at(id), { latitude: 48.87, longitude: 2.38 }) < 0.6);
  }
  assert.equal(pinFor({ id: 'nowhere' } as Event), null);
});
