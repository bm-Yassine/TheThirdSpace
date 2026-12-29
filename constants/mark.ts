/**
 * The mark, as shapes: three rings, and the space they share.
 *
 * Drawn once, here. The app, the avatars and every icon file come from these
 * paths (see scripts/build-logo.ts), so they cannot drift apart.
 *
 * A ring is at its full weight on the outside. Where it crosses into another
 * circle it begins to thin, slowly enough that the arc still looks round, and
 * it is lightest at its closest point to the centre, against the middle.
 */

/** In a 100 by 100 tile, with the drawing's bounding box in the centre. */
export const MARK = { x: 50, y: 52.73, radius: 20, reach: 10.95, thick: 4.5, thin: 1.8 };

/** The tile cropped to the rings. */
export const MARK_BOX = '16 15 68 68';

const { radius: R, reach, thick, thin } = MARK;

/** The way from the middle to each ring's centre: up, lower right, lower left. */
const AWAY = [-90, 30, 150].map((degrees) => (degrees * Math.PI) / 180);

export const MARK_CENTRES = AWAY.map((angle) => ({
  x: MARK.x + reach * Math.cos(angle),
  y: MARK.y + reach * Math.sin(angle),
}));

/** Half the distance between two centres. */
const HALF = (reach * Math.sqrt(3)) / 2;
/** Where a ring crosses into another circle, as an angle from its closest point. */
export const ENTERS = Math.acos(HALF / R) + Math.PI / 6;

/** How heavy a ring is at an angle, and how fast that is changing. */
export const weightAt = (angle: number): { weight: number; slope: number } => {
  const turned = Math.atan2(Math.sin(angle), Math.cos(angle));
  if (Math.abs(turned) >= ENTERS) return { weight: thick, slope: 0 };
  // Half a wave, so it leaves and arrives level, with no corner at either end.
  const wave = (Math.PI * turned) / ENTERS;
  return {
    weight: thin + ((thick - thin) * (1 - Math.cos(wave))) / 2,
    slope: ((thick - thin) * Math.sin(wave) * Math.PI) / ENTERS / 2,
  };
};

const n = (value: number) => String(Math.round(value * 1000) / 1000);
const STEPS = 48;

/** One edge of a ring, as curves. `side` is 1 for the outer edge, -1 for the inner. */
const edge = (index: number, side: 1 | -1): string => {
  const centre = MARK_CENTRES[index];
  const step = (2 * Math.PI) / STEPS;
  const at = (k: number) => {
    const angle = k * step;
    const { weight, slope } = weightAt(angle);
    const r = R + (side * weight) / 2;
    const dr = (side * slope) / 2;
    const way = AWAY[index] + Math.PI + angle;
    const [cos, sin] = [Math.cos(way), Math.sin(way)];
    return { x: centre.x + r * cos, y: centre.y + r * sin, dx: dr * cos - r * sin, dy: dr * sin + r * cos };
  };
  let path = `M${n(at(0).x)} ${n(at(0).y)}`;
  for (let k = 0; k < STEPS; k++) {
    const [a, b] = [at(k), at(k + 1)];
    const pull = step / 3;
    path += `C${n(a.x + a.dx * pull)} ${n(a.y + a.dy * pull)} ${n(b.x - b.dx * pull)} ${n(b.y - b.dy * pull)} ${n(b.x)} ${n(b.y)}`;
  }
  return `${path}Z`;
};

/** Filled with the even-odd rule, so the inside stays open. */
export const MARK_RINGS = AWAY.map((_, index) => edge(index, 1) + edge(index, -1));

/** The shared middle, reaching to the centre of the line around it. */
export const MARK_CORE = (() => {
  const corner = Math.sqrt(R * R - HALF * HALF) - reach / 2;
  const [top, right, left] = AWAY.map(
    (angle) => `${n(MARK.x + corner * Math.cos(angle))} ${n(MARK.y + corner * Math.sin(angle))}`
  );
  const arc = `A${R} ${R} 0 0 1 `;
  return `M${top}${arc}${right}${arc}${left}${arc}${top}Z`;
})();
