import { DynamicColorIOS, Platform, type TextStyle, type ViewStyle } from 'react-native';
import { COLOR_NAMES, PALETTES, cssVarName, type ColorName } from './palette';

/**
 * Design tokens. The two palettes themselves live in ./palette.
 *
 * Nothing in app/ or components/ names a colour or a typeface that is not
 * defined here.
 */

/**
 * Every colour resolves to Dusk or Daylight by the device's own setting:
 * a CSS variable on the web, a dynamic colour on iOS. Both are resolved below
 * React, so styles stay static and a change of setting repaints the app
 * without re-rendering it. Android has no equivalent usable in a stylesheet and
 * gets Dusk until there is a native build to settle it for.
 */
const resolve = (name: ColorName): string =>
  Platform.select<any>({
    web: `var(${cssVarName(name)})`,
    ios: Platform.OS === 'ios'
      ? DynamicColorIOS({ light: PALETTES.daylight[name], dark: PALETTES.dusk[name] })
      : undefined,
    default: PALETTES.dusk[name],
  });

export const Color = Object.fromEntries(
  COLOR_NAMES.map((name) => [name, resolve(name)])
) as Record<ColorName, string>;

/**
 * Colours for anything drawn over a photograph or a video.
 *
 * The feed, the cards and the map's previews are dark in both modes: the
 * picture decides the light there, not the phone. These never change.
 */
export const Night = {
  ground: PALETTES.dusk.ground,
  text: '#FFFFFF',
  text2: 'rgba(255,255,255,0.84)',
  text3: 'rgba(255,255,255,0.66)',
  glass: 'rgba(11,15,26,0.48)',
  glassStrong: 'rgba(11,15,26,0.66)',
  glassLight: 'rgba(255,255,255,0.15)',
  line: 'rgba(255,255,255,0.18)',
  lineStrong: 'rgba(255,255,255,0.32)',
  indigo: PALETTES.dusk.indigo,
  coral: PALETTES.dusk.coral,
  mint: PALETTES.dusk.mint,
  gold: PALETTES.dusk.gold,
  danger: PALETTES.dusk.danger,
  coralGlass: 'rgba(120,48,32,0.58)',
  mintGlass: 'rgba(13,84,72,0.58)',
  indigoGlass: 'rgba(52,54,140,0.60)',
  onAccent: PALETTES.dusk.ground,
} as const;

export type Hue = 'indigo' | 'coral' | 'mint' | 'gold' | 'danger';

/** A hue as a status: tinted fill, matching border, readable ink. */
export const wash = (hue: Hue) => ({
  fill: Color[`${hue}Wash`],
  border: Color[`${hue}Line`],
  ink: Color[`${hue}Ink`],
});

/** Status colours. Each means the same thing on every screen. */
export const Status = {
  confirmed: wash('mint'),
  pending: wash('indigo'),
  attention: wash('coral'),
  warning: wash('gold'),
  declined: wash('danger'),
  organizer: wash('indigo'),
} as const;

export const Radius = {
  pill: 999,
  sheet: 26,
  card: 20,
  control: 16,
  tile: 12,
  input: 14,
} as const;

export const Space = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  /** Standard screen gutter. */
  gutter: 18,
} as const;

/** Minimum comfortable touch target. */
export const TouchTarget = { min: 40, comfortable: 48 } as const;

/**
 * How wide a page may get. Past this it centres rather than stretching, so on
 * a laptop the site reads as a page instead of a phone screen pulled across a
 * monitor.
 */
export const Layout = {
  page: 640,
  /** From here up there is room for something beside the main column. */
  wide: 900,
} as const;

/** Room for the floating navigation at the end of a scrolling page. */
export const NAV_CLEARANCE = 128;

/**
 * Space Grotesk for titles and numbers, Inter for everything read. On the web
 * both are variable fonts served from this site (see lib/fonts). Native builds
 * use the system face for now; bundling the files belongs with those builds.
 */
export const Font = {
  display: Platform.select({
    web: '"Space Grotesk", Inter, system-ui, sans-serif',
    default: undefined,
  }),
  text: Platform.select({
    web: 'Inter, system-ui, -apple-system, "Segoe UI", sans-serif',
    default: undefined,
  }),
} as const;

const display = (fontSize: number, lineHeight: number, letterSpacing = 0): TextStyle => ({
  fontFamily: Font.display,
  fontWeight: '700',
  fontSize,
  lineHeight,
  letterSpacing,
});

const text = (
  fontSize: number,
  lineHeight: number,
  fontWeight: TextStyle['fontWeight'] = '400'
): TextStyle => ({ fontFamily: Font.text, fontWeight, fontSize, lineHeight });

export const Type = {
  /** One per screen at most: the sign-in headline, an empty feed. */
  hero: display(32, 36, -0.8),
  /** Screen titles. */
  title: display(27, 32, -0.6),
  /** An activity's name, a sheet's title. */
  heading: display(21, 26, -0.3),
  /** Card titles, section leads. */
  subhead: display(17, 22, -0.2),
  /** Stats and counts. */
  number: display(20, 24, -0.3),

  body: text(15, 22),
  bodyStrong: text(15, 22, '600'),
  small: text(13.5, 19),
  smallStrong: text(13.5, 19, '600'),
  caption: text(12, 16, '500'),
  /** Section labels and kickers. */
  label: text(12.5, 16, '600'),
  button: text(15, 20, '600'),
} as const;

/**
 * Motion. Short and physical: things settle rather than slide for the sake of
 * it. Anything built on these asks for reduced motion first; see lib/motion.
 */
export const Motion = {
  fast: 120,
  base: 220,
  slow: 380,
  /** Milliseconds each activity holds the screen in the feed. */
  feedHold: 6000,
} as const;

const blur = (radius: number): ViewStyle =>
  Platform.OS === 'web' ? ({ backdropFilter: `blur(${radius}px)` } as unknown as ViewStyle) : {};

export const Shadow: Record<'float' | 'card', ViewStyle> = {
  /** Lift for things floating over a page or a photograph. */
  float: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.22,
    shadowRadius: 16,
    elevation: 8,
  },
  card: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 1,
  },
};

/** Translucent surfaces for controls and panels over photography. */
export const Glass: Record<'panel' | 'control' | 'accent', ViewStyle> = {
  panel: {
    backgroundColor: Night.glass,
    borderWidth: 1,
    borderColor: Night.line,
    ...blur(18),
  },
  control: {
    backgroundColor: Night.glassLight,
    borderWidth: 1,
    borderColor: Night.lineStrong,
    ...blur(12),
  },
  accent: { backgroundColor: Night.indigo },
};

export const backdropBlur = blur;
