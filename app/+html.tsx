import React from 'react';
import { ScrollViewStyleReset } from 'expo-router/html';

import { PALETTES, themeCss } from '../constants/palette';
import { PRELOADED_FONTS, fontCss } from '../lib/fonts';

/**
 * The HTML shell for every page of the site.
 *
 * Expo's export emits no PWA metadata, so without this the app cannot be
 * installed with its own icon and name. It also carries the theme and the
 * typefaces, so the first paint is already in the device's mode: the choice
 * between Dusk and Daylight is made in CSS, before any script has loaded.
 */
export default function Root({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1, shrink-to-fit=no, viewport-fit=cover"
        />

        {/* The title is set by components/PageTitle: one here would be ignored. */}
        <meta
          name="description"
          content="Find what is happening around you, and the people doing it."
        />

        {/* Installability */}
        <link rel="manifest" href="/manifest.json" />
        <meta
          name="theme-color"
          media="(prefers-color-scheme: light)"
          content={PALETTES.daylight.ground}
        />
        <meta
          name="theme-color"
          media="(prefers-color-scheme: dark)"
          content={PALETTES.dusk.ground}
        />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content="Third Space" />

        {/* iOS reads this rather than the manifest for the home-screen icon. */}
        <link rel="apple-touch-icon" sizes="180x180" href="/icons/apple-touch-icon.png?v=54ff2f86" />
        {/* scripts/build-logo.ts changes the ?v= with the logo, so browsers fetch the new one. */}
        <link rel="icon" sizes="48x48" href="/favicon.ico?v=54ff2f86" />
        <link rel="icon" type="image/png" sizes="192x192" href="/icons/icon-192.png?v=54ff2f86" />
        <link rel="icon" type="image/png" sizes="512x512" href="/icons/icon-512.png?v=54ff2f86" />

        {/* Link previews for the site itself; an activity has its own. */}
        <meta property="og:site_name" content="The Third Space" />
        <meta property="og:type" content="website" />
        <meta property="og:title" content="The Third Space" />
        <meta
          property="og:description"
          content="Find what is happening around you, and the people doing it."
        />
        {/* Absolute: a crawler has no page to resolve a relative path against. */}
        <meta property="og:image" content="https://thethirdspaceapp.com/icons/icon-512.png?v=54ff2f86" />
        <meta name="twitter:card" content="summary" />

        {PRELOADED_FONTS.map((href) => (
          <link key={href} rel="preload" as="font" type="font/woff2" href={href} crossOrigin="anonymous" />
        ))}

        <ScrollViewStyleReset />
        <style
          id="ts-theme"
          dangerouslySetInnerHTML={{
            __html: `${fontCss()}${themeCss()}
html,body{background-color:var(--ts-ground);color:var(--ts-text)}
body{overscroll-behavior-y:none;font-family:Inter,system-ui,-apple-system,sans-serif;-webkit-font-smoothing:antialiased}
:focus-visible{outline:2.5px solid var(--ts-indigo);outline-offset:2px}
input:focus-visible,textarea:focus-visible{outline:none}
::selection{background:var(--ts-indigo);color:var(--ts-on-indigo)}
@media (prefers-reduced-motion:reduce){*{transition-duration:0.01ms!important}}`,
          }}
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
