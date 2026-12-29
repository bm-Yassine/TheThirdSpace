/**
 * The web typefaces, as CSS.
 *
 * Served from this site rather than from Google Fonts, so opening a page does
 * not send a visitor's address to a third party. Both are variable fonts: one
 * file per script covers every weight. The Latin file is preloaded; the
 * extended one is only fetched by pages that use a character from it.
 */

const LATIN =
  'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD';
const LATIN_EXT =
  'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF';

const face = (family: string, file: string, weights: string, range: string) =>
  `@font-face{font-family:"${family}";font-style:normal;font-weight:${weights};font-display:swap;` +
  `src:url(/fonts/${file}.woff2) format("woff2");unicode-range:${range}}`;

export const fontCss = (): string =>
  [
    face('Inter', 'inter-latin', '100 900', LATIN),
    face('Inter', 'inter-latin-ext', '100 900', LATIN_EXT),
    face('Space Grotesk', 'space-grotesk-latin', '300 700', LATIN),
    face('Space Grotesk', 'space-grotesk-latin-ext', '300 700', LATIN_EXT),
  ].join('');

export const PRELOADED_FONTS = ['/fonts/inter-latin.woff2', '/fonts/space-grotesk-latin.woff2'];
