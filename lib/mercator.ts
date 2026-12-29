import type { Coords } from './geo';

/** Web Mercator, in "world pixels" at a zoom level. What map tiles are cut to. */
export const TILE = 256;

export const lonToX = (lon: number, zoom: number) => ((lon + 180) / 360) * TILE * 2 ** zoom;

export const latToY = (lat: number, zoom: number) => {
  const radians = (Math.max(Math.min(lat, 85.05), -85.05) * Math.PI) / 180;
  return ((1 - Math.log(Math.tan(radians) + 1 / Math.cos(radians)) / Math.PI) / 2) * TILE * 2 ** zoom;
};

export const xToLon = (x: number, zoom: number) => (x / (TILE * 2 ** zoom)) * 360 - 180;

export const yToLat = (y: number, zoom: number) => {
  const n = Math.PI - (2 * Math.PI * y) / (TILE * 2 ** zoom);
  return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
};

/** Close enough to read streets by, far enough to know which part of town it is. */
const CLOSEST = 15;
const FURTHEST = 10;
/** Kept clear of the edges, where the controls and the navigation are. */
const MARGIN = { x: 48, y: 150 };

/**
 * The closest zoom, looking at `focus`, that still shows most of the points.
 *
 * Four in five rather than all of them: one activity out in the suburbs should
 * not shrink the middle of town to a pile of pins.
 */
export const zoomToFit = (focus: Coords, points: Coords[], size: { width: number; height: number }): number => {
  const needed = points
    .map((point) =>
      Math.max(
        Math.abs(lonToX(point.longitude, 0) - lonToX(focus.longitude, 0)) / Math.max(1, size.width / 2 - MARGIN.x),
        Math.abs(latToY(point.latitude, 0) - latToY(focus.latitude, 0)) / Math.max(1, size.height / 2 - MARGIN.y)
      )
    )
    .sort((a, b) => a - b);
  const most = needed[Math.ceil(needed.length * 0.8) - 1];
  if (!most) return 13;
  return Math.max(FURTHEST, Math.min(CLOSEST, Math.floor(Math.log2(1 / most))));
};
