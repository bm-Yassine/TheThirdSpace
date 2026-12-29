import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { Event } from '../types';
import {
  cellFor,
  isForecastable,
  isOutdoors,
  weatherAt,
  weatherReason,
  weatherScore,
  type Forecast,
  type Weather,
} from '../weather';

const NOW = new Date('2026-12-01T12:00:00Z');
const event = (over: Partial<Event> = {}): Event =>
  ({
    id: 'e',
    title: 'E',
    organizer: { name: 'A' },
    startsAt: '2026-12-02T18:00:00Z',
    durationMinutes: 120,
    latitude: 48.8712,
    longitude: 2.3649,
    ...over,
  }) as Event;

const forecast = (at: string, hours: { wet?: number; cloud?: number; temperature?: number }[]): Forecast => {
  const from = Date.parse(at) / 1000;
  return {
    time: hours.map((_, index) => from + index * 3600),
    temperature: hours.map((hour) => hour.temperature ?? 15),
    wet: hours.map((hour) => hour.wet ?? 0),
    cloud: hours.map((hour) => hour.cloud ?? 0),
  };
};

const sky = (over: Partial<Weather>): Weather => ({ sky: 'clear', temperature: 18, daysAhead: 1, ...over });

describe('cellFor', () => {
  it('rounds, so neighbours share a forecast and no address is sent', () => {
    assert.equal(cellFor(event()), '48.9,2.4');
    assert.equal(cellFor(event({ latitude: 48.8566, longitude: 2.3522 })), '48.9,2.4');
  });

  it('has nothing to look up for an unlisted place', () => {
    assert.equal(cellFor(event({ latitude: undefined, longitude: undefined })), null);
  });
});

describe('isForecastable', () => {
  it('covers the next few days and no further', () => {
    assert.equal(isForecastable(event(), NOW), true);
    assert.equal(isForecastable(event({ startsAt: '2026-12-12T18:00:00Z' }), NOW), false);
    assert.equal(isForecastable(event({ startsAt: '2026-11-20T18:00:00Z' }), NOW), false);
  });
});

describe('weatherAt', () => {
  it('looks at the hours it runs, not the rest of the day', () => {
    // Pouring at four, dry from six.
    const day = forecast('2026-12-02T16:00:00Z', [{ wet: 95 }, { wet: 80 }, { wet: 5 }, { wet: 5 }, { wet: 90 }]);
    assert.equal(weatherAt(event(), day, NOW)?.sky, 'clear');
  });

  it('calls it rain if any hour of it is wet', () => {
    const day = forecast('2026-12-02T18:00:00Z', [{ wet: 10 }, { wet: 70 }]);
    assert.equal(weatherAt(event(), day, NOW)?.sky, 'rain');
  });

  it('tells cloud from clear, and rounds the temperature', () => {
    const day = forecast('2026-12-02T18:00:00Z', [{ cloud: 90, temperature: 11.4 }, { cloud: 80, temperature: 10.8 }]);
    const weather = weatherAt(event(), day, NOW);
    assert.equal(weather?.sky, 'cloudy');
    assert.equal(weather?.temperature, 11);
  });

  it('has no answer when the forecast does not reach that far', () => {
    assert.equal(weatherAt(event(), forecast('2026-12-01T12:00:00Z', [{}, {}]), NOW), null);
    assert.equal(weatherAt(event(), null, NOW), null);
  });
});

describe('isOutdoors', () => {
  it('believes the host over the category', () => {
    assert.equal(isOutdoors({ type: 'Outdoor', tags: [], outdoors: false }), false);
    assert.equal(isOutdoors({ type: 'Food & Drink', tags: [], outdoors: true }), true);
  });

  it('works it out for activities that never said', () => {
    assert.equal(isOutdoors({ type: 'Outdoor', tags: [] }), true);
    assert.equal(isOutdoors({ type: 'Social', tags: ['Picnic'] }), true);
    assert.equal(isOutdoors({ type: 'Games', tags: ['Chess'] }), false);
  });
});

describe('weatherScore', () => {
  const outside = event({ outdoors: true });
  const inside = event({ outdoors: false });

  it('is neutral without a forecast', () => {
    assert.equal(weatherScore(outside, null), 0.5);
  });

  it('sinks an outdoor activity in rain and lifts it under a clear sky', () => {
    assert.equal(weatherScore(outside, sky({ sky: 'rain' })), 0);
    assert.equal(weatherScore(outside, sky({})), 1);
  });

  it('gently favours being indoors when it rains', () => {
    assert.ok(weatherScore(inside, sky({ sky: 'rain' })) > 0.5);
    assert.equal(weatherScore(inside, sky({})), 0.5);
  });

  it('does not call a freezing clear night good for a picnic', () => {
    assert.ok(weatherScore(outside, sky({ temperature: 1 })) < 0.5);
  });

  it('says less the further out the forecast is', () => {
    const near = weatherScore(outside, sky({ sky: 'rain', daysAhead: 1 }));
    const far = weatherScore(outside, sky({ sky: 'rain', daysAhead: 5 }));
    assert.ok(near < far && far < 0.5);
  });
});

describe('weatherReason', () => {
  it('speaks up only when it changes the plan', () => {
    assert.equal(weatherReason(event({ outdoors: true }), sky({ sky: 'rain', temperature: 9 })), 'Rain likely, 9°');
    assert.equal(weatherReason(event({ outdoors: true }), sky({})), 'Clear sky, 18°');
    assert.equal(weatherReason(event({ outdoors: true }), sky({ sky: 'cloudy' })), null);
    assert.equal(weatherReason(event({ outdoors: false }), sky({})), null);
    assert.equal(weatherReason(event({ outdoors: false }), sky({ sky: 'rain' })), 'Indoors while it rains');
  });
});
