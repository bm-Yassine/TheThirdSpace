import assert from 'node:assert/strict';
import { it } from 'node:test';

import { toSuggestion, withoutLookalikes } from '../geocoding';

const vosges = (id: number, more = {}) => ({
  place_id: id, lat: '48.8556', lon: '2.3655', name: 'Place des Vosges',
  display_name: 'Place des Vosges, Quartier de l\'Arsenal, Paris, Metropolitan France, 75004, France',
  address: { road: 'Place des Vosges', quarter: 'Quartier de l\'Arsenal', city: 'Paris', postcode: '75004', country: 'France', country_code: 'fr', ...more },
});

it('describes a place briefly and lists it once', () => {
  const found = [vosges(1), vosges(2), vosges(3, { quarter: undefined, city: 'Courbevoie', postcode: '92400' })].map((entry) => toSuggestion(entry)!);
  assert.deepEqual(withoutLookalikes(found).map((place) => place.address), ['Quartier de l\'Arsenal, 75004 Paris', '92400 Courbevoie']);
});

it('names the country when it is not France, and falls back to what the map says', () => {
  assert.equal(toSuggestion(vosges(1, { quarter: '', city: 'Ghent', postcode: '9000', country: 'Belgium', country_code: 'be' }))!.address, '9000 Ghent, Belgium');
  assert.equal(toSuggestion({ lat: 1, lon: 2, display_name: 'Lac, Forest, France' })!.address, 'Forest, France');
  assert.equal(toSuggestion({ lat: 'x', lon: 2 }), null);
});
