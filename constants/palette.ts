/**
 * The identity's two palettes: Dusk and Daylight.
 *
 * The logo is three rings and the space they share. The colours follow from
 * that: one ground the whole app sits on, and three hues — one per ring — each
 * with a single job. The app follows the device's light or dark setting, so
 * every value exists twice under the same name and no screen ever asks which
 * mode it is in.
 *
 * Free of React Native imports: `app/+html.tsx` turns this into CSS on the
 * server, and the tests check every text pairing for contrast in both modes.
 */

export type Scheme = 'dusk' | 'daylight';

const dusk = {
  /** What everything sits on. */
  ground: '#0B0F1A',
  /** Cards, sheets and fields resting on the ground. */
  raised: '#141B2D',
  /** One step up: chips, pressed states, a control inside a card. */
  raised2: '#202A47',
  /** Behind a sheet or dialog. */
  scrim: 'rgba(5,7,13,0.72)',
  line: 'rgba(255,255,255,0.10)',
  lineStrong: 'rgba(255,255,255,0.20)',

  text: '#F4F5F9',
  /** Supporting copy. */
  text2: '#AEB5CB',
  /** Captions, placeholders. */
  text3: '#8E97B4',

  /** The shared space: the primary action, your level. */
  indigo: '#8083F7',
  /** People and warmth: hosts, places running out, what you have earned. */
  coral: '#FF8466',
  /** Go: joined, confirmed, nearby, a clear sky. */
  mint: '#35D9BA',
  /** Rating stars. */
  gold: '#FFD08A',
  /** Failed and destructive. Not coral, which is a friendly hue. */
  danger: '#FF5D73',

  /** The same hues when they are text or a thin icon on a surface. */
  indigoInk: '#A3A5FF',
  coralInk: '#FF9A80',
  mintInk: '#35D9BA',
  goldInk: '#FFD08A',
  dangerInk: '#FF8595',

  indigoWash: 'rgba(128,131,247,0.16)',
  coralWash: 'rgba(255,132,102,0.15)',
  mintWash: 'rgba(53,217,186,0.14)',
  goldWash: 'rgba(255,208,138,0.14)',
  dangerWash: 'rgba(255,93,115,0.15)',

  indigoLine: 'rgba(128,131,247,0.45)',
  coralLine: 'rgba(255,132,102,0.42)',
  mintLine: 'rgba(53,217,186,0.40)',
  goldLine: 'rgba(255,208,138,0.38)',
  dangerLine: 'rgba(255,93,115,0.42)',

  /** Text and icons on a solid fill of that hue. */
  onIndigo: '#0B0F1A',
  onCoral: '#0B0F1A',
  onMint: '#0B0F1A',
  onDanger: '#0B0F1A',

  /** The floating navigation over a page. */
  navFill: 'rgba(28,36,64,0.78)',
  navLine: 'rgba(255,255,255,0.18)',
} as const;

type Palette = Record<keyof typeof dusk, string>;

const daylight: Palette = {
  ground: '#F6F2EC',
  raised: '#FFFFFF',
  raised2: '#ECE6DC',
  scrim: 'rgba(22,24,45,0.46)',
  line: 'rgba(22,24,45,0.10)',
  lineStrong: 'rgba(22,24,45,0.20)',

  text: '#16182D',
  text2: '#4C5070',
  text3: '#5E627D',

  indigo: '#5558E6',
  coral: '#F07352',
  mint: '#22B79C',
  gold: '#E0A32E',
  danger: '#D42A45',

  indigoInk: '#4447D4',
  coralInk: '#B23A1A',
  mintInk: '#08705E',
  goldInk: '#83590A',
  dangerInk: '#B91C37',

  indigoWash: 'rgba(85,88,230,0.11)',
  coralWash: 'rgba(240,115,82,0.15)',
  mintWash: 'rgba(34,183,156,0.15)',
  goldWash: 'rgba(224,163,46,0.17)',
  dangerWash: 'rgba(212,42,69,0.10)',

  indigoLine: 'rgba(85,88,230,0.36)',
  coralLine: 'rgba(240,115,82,0.45)',
  mintLine: 'rgba(34,183,156,0.45)',
  goldLine: 'rgba(224,163,46,0.50)',
  dangerLine: 'rgba(212,42,69,0.34)',

  onIndigo: '#FFFFFF',
  onCoral: '#16182D',
  onMint: '#16182D',
  onDanger: '#FFFFFF',

  navFill: 'rgba(255,255,255,0.86)',
  navLine: 'rgba(22,24,45,0.14)',
};

export const PALETTES: Record<Scheme, Palette> = { dusk, daylight };

export type ColorName = keyof typeof dusk;

export const COLOR_NAMES = Object.keys(dusk) as ColorName[];

const kebab = (name: string) =>
  name.replace(/([a-z])([A-Z0-9])/g, '$1-$2').toLowerCase();

/** `text2` → `--ts-text-2`. */
export const cssVarName = (name: ColorName) => `--ts-${kebab(name)}`;

const declarations = (palette: Palette) =>
  COLOR_NAMES.map((name) => `${cssVarName(name)}:${palette[name]}`).join(';');

/** OpenStreetMap only draws a daytime map; this turns one into a night one. */
const NIGHT_MAP = 'invert(1) hue-rotate(195deg) saturate(.55) brightness(.92) contrast(.88)';

/**
 * The whole theme as CSS.
 *
 * Decided by the browser before any script runs, which is what stops a page
 * exported in one mode from flashing it at someone whose phone is in the other.
 */
export const themeCss = (): string =>
  `:root{color-scheme:light dark;--ts-map:none;${declarations(PALETTES.daylight)}}` +
  `@media (prefers-color-scheme:dark){:root{--ts-map:${NIGHT_MAP};${declarations(PALETTES.dusk)}}}`;
