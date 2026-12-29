import React from 'react';
import { Platform } from 'react-native';
import Head from 'expo-router/head';

const SITE = 'The Third Space';

/**
 * What the browser tab, the history and search results call this page.
 *
 * It has to go through the router's own head. That writes a title of its own
 * ahead of anything in +html.tsx, and left alone it writes an empty one.
 */
export default function PageTitle({ children }: { children?: string }) {
  if (Platform.OS !== 'web') return null;
  return (
    <Head>
      <title>{children ? `${children} | ${SITE}` : `${SITE}: find your people`}</title>
    </Head>
  );
}
