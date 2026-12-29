import { hasCoords, type Coords } from './geo';
import type { Event } from './types';

/**
 * Where an activity is, twice over.
 *
 * Anyone can look at an activity, with or without an account, so what is on it
 * says only which part of town. The address itself is kept in a document of its
 * own that the rules open to the host and to whoever has a place.
 */
export type ExactPlace = {
  /** What the host calls it: "Le Perchoir". */
  location: string;
  /** "14 Rue Crespin du Gast, Quartier Saint-Ambroise, 75011 Paris" */
  address?: string;
  /** "Quartier Saint-Ambroise, 75011 Paris" */
  area?: string;
  latitude?: number;
  longitude?: number;
};

/** Two decimals: about a kilometre one way and 700 metres the other. */
const CELL = 0.01;
const toCell = (value: number | undefined) =>
  typeof value === 'number' && Number.isFinite(value) ? Math.round(value / CELL) / Math.round(1 / CELL) : undefined;

/** What goes on the activity itself, for everyone. */
export const publicPlace = (place: ExactPlace) => ({
  location: place.area?.trim() || undefined,
  latitude: toCell(place.latitude),
  longitude: toCell(place.longitude),
});

/** In one line, for whoever may know: "Le Perchoir, 14 Rue Crespin du Gast, 75011 Paris". */
export const fullPlace = (place: ExactPlace): string =>
  [place.location, place.address || place.area].map((part) => part?.trim()).filter(Boolean).join(', ');

/**
 * Where to draw an activity on the map. Everything in one cell shares a
 * position, and pins exactly on top of each other could not be told apart, so
 * each is set aside a little. By its id, which says nothing about the address.
 */
export const pinFor = (event: Event): Coords | null => {
  if (!hasCoords(event)) return null;
  let hash = 7;
  for (const letter of String(event.id)) hash = (hash * 31 + letter.charCodeAt(0)) >>> 0;
  const aside = (part: number) => ((part % 1000) / 1000 - 0.5) * CELL * 0.7;
  return {
    latitude: event.latitude! + aside(hash),
    longitude: event.longitude! + aside(Math.floor(hash / 1000)),
  };
};
