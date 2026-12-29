import 'react-native-reanimated';

import React, { useEffect, useMemo } from 'react';
import { DarkTheme, DefaultTheme, ThemeProvider, type Theme } from '@react-navigation/native';
import { Stack, useGlobalSearchParams, usePathname, type ErrorBoundaryProps } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import AlertHost from '../components/AlertHost';
import Analytics from '../components/Analytics';
import CrashScreen from '../components/CrashScreen';
import PageTitle from '../components/PageTitle';
import { Color } from '../constants/design';
import { useColorScheme } from '../hooks/use-color-scheme';
import { AuthProvider } from '../lib/auth';
import { rememberPlace } from '../lib/comeBack';
import { preloadEventFeed } from '../lib/eventFeed';
import { PlacesProvider } from '../lib/places';
import { UnreadChatsProvider } from '../lib/useUnreadChats';

/** Catches anything a screen throws, so a bug costs one screen, not the app. */
export function ErrorBoundary(props: ErrorBoundaryProps) {
  return <CrashScreen {...props} />;
}

const slide = { headerShown: false, animation: 'slide_from_right' } as const;
const plain = { headerShown: false } as const;

export default function RootLayout() {
  const scheme = useColorScheme();
  const pathname = usePathname();
  const params = useGlobalSearchParams();

  useEffect(() => rememberPlace(pathname, params), [pathname, params]);

  useEffect(() => {
    preloadEventFeed({ limit: 50, maxItems: 50 }).catch(() => {
      // Best effort warm-up for faster first paint of event feeds.
    });
  }, []);

  const theme = useMemo<Theme>(() => {
    const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        background: Color.ground,
        card: Color.raised,
        text: Color.text,
        border: Color.line,
        primary: Color.indigo,
      },
    };
  }, [scheme]);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <PageTitle />
      <SafeAreaProvider>
        <AuthProvider>
          <UnreadChatsProvider>
            <PlacesProvider>
              <ThemeProvider value={theme}>
                <Stack>
                  <Stack.Screen name="index" options={plain} />
                  <Stack.Screen name="+not-found" options={plain} />
                  <Stack.Screen name="login" options={plain} />
                  <Stack.Screen name="onboarding" options={{ ...plain, gestureEnabled: false }} />
                  <Stack.Screen name="home" options={plain} />
                  <Stack.Screen name="create" options={plain} />
                  <Stack.Screen name="favorites" options={plain} />
                  <Stack.Screen name="chats" options={plain} />
                  <Stack.Screen name="profile" options={plain} />
                  <Stack.Screen name="notifications" options={slide} />
                  <Stack.Screen name="activity_detail" options={slide} />
                  <Stack.Screen name="organizer_info" options={slide} />
                  <Stack.Screen name="manage_event" options={slide} />
                  <Stack.Screen name="legal" options={slide} />
                  <Stack.Screen name="moderation" options={slide} />
                  <Stack.Screen name="payment" options={{ ...plain, presentation: 'modal' }} />
                  <Stack.Screen name="post_event_rating" options={{ ...plain, presentation: 'modal' }} />
                </Stack>
              </ThemeProvider>
            </PlacesProvider>
            <StatusBar style="auto" />
            {/* Above the navigator so an alert covers whatever screen raised it. */}
            <AlertHost />
            {/* Web only; a no-op on native via Analytics.tsx. */}
            <Analytics />
          </UnreadChatsProvider>
        </AuthProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
