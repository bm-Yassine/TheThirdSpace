import { useEffect, useMemo, useState } from 'react';

import { PAYMENTS_API_BASE_URL } from './config';
import type { Event } from './types';
import { cellFor, isForecastable, weatherAt, type Forecast, type Weather } from './weather';

/** Held for the session: a forecast does not change while you are scrolling. */
const cache = new Map<string, Promise<Forecast | null>>();

const load = (cell: string): Promise<Forecast | null> => {
  const known = cache.get(cell);
  if (known) return known;

  const [lat, lon] = cell.split(',');
  const request = fetch(`${PAYMENTS_API_BASE_URL}/weather?lat=${lat}&lon=${lon}`)
    .then((response) => (response.ok ? (response.json() as Promise<Forecast>) : null))
    .catch(() => null);
  cache.set(cell, request);
  // A failure is not worth remembering.
  request.then((value) => value === null && cache.delete(cell));
  return request;
};

/**
 * Looks up the weather for any of these activities.
 *
 * Always returns a function straight away; answers fill in as they arrive, and
 * without one the feed simply ranks on everything else. `settled` once every
 * answer is in, or has failed.
 */
export function useForecasts(events: Event[]): { weatherFor: (event: Event) => Weather | null; settled: boolean } {
  const [forecasts, setForecasts] = useState<Record<string, Forecast | null>>({});

  const cells = useMemo(() => {
    const now = new Date();
    const wanted = events.filter((event) => isForecastable(event, now)).map((event) => cellFor(event)!);
    // A feed spread over more places than this is not one anybody is walking to.
    return [...new Set(wanted)].slice(0, 8).sort().join(' ');
  }, [events]);

  useEffect(() => {
    if (!cells) return;
    let active = true;
    cells.split(' ').forEach((cell) => {
      load(cell).then((forecast) => {
        if (active) setForecasts((known) => ({ ...known, [cell]: forecast }));
      });
    });
    return () => {
      active = false;
    };
  }, [cells]);

  const settled = !cells || cells.split(' ').every((cell) => cell in forecasts);
  const weatherFor = useMemo(() => {
    return (event: Event) => {
      const cell = cellFor(event);
      return cell ? weatherAt(event, forecasts[cell], new Date()) : null;
    };
  }, [forecasts]);
  return { weatherFor, settled };
}
