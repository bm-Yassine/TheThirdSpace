import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Color, Glass, Night, Shadow, backdropBlur } from '../constants/design';
import { showAlert } from '../lib/alert';
import { useAuth } from '../lib/auth';
import { useUnreadChats } from '../lib/useUnreadChats';
import Icon, { type IconName } from './Icon';
import { CountDot } from './ui/Button';
import Loop from './ui/Loop';
import { eased, type PressState, stateOf, web } from './ui/web';

export type NavButton = 'home' | 'create' | 'favorites' | 'chats' | 'profile';

const BUTTONS: { id: NavButton; icon: IconName; label: string; route: string; size: number }[] = [
  { id: 'create', icon: 'plus', label: 'Create an activity', route: '/create', size: 50 },
  { id: 'favorites', icon: 'heart', label: 'Saved activities', route: '/favorites', size: 50 },
  { id: 'home', icon: 'feed', label: 'Activities', route: '/home', size: 68 },
  { id: 'chats', icon: 'chat', label: 'Chats', route: '/chats', size: 50 },
  { id: 'profile', icon: 'me', label: 'Your profile', route: '/profile', size: 50 },
];

/**
 * The app's navigation: five shapes floating over whatever is on screen.
 *
 * `overPhoto` is for the feed, cards and map, which are dark in both modes.
 */
export default function FloatingNavigation({
  activeScreen,
  overPhoto = false,
}: {
  activeScreen: NavButton;
  overPhoto?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const unread = useUnreadChats();

  const go = (button: (typeof BUTTONS)[number]) => {
    if (button.id === activeScreen) return;
    if (button.id !== 'home' && !user) {
      showAlert('Sign in to continue', 'You can look around without an account. This part needs one.', [
        { text: 'Not now', style: 'cancel' },
        { text: 'Sign in', onPress: () => router.push('/login') },
      ]);
      return;
    }
    router.push(button.route as any);
  };

  return (
    <>
    {/* On a page, what scrolls underneath fades out instead of colliding. */}
    {!overPhoto && <View style={styles.fade} />}
    <Loop
      kind="float"
      accessibilityRole="tablist"
      style={[styles.bar, { bottom: Math.max(insets.bottom - 4, 12), pointerEvents: 'box-none' }]}
    >
      {BUTTONS.map((button) => {
        const active = button.id === activeScreen;
        const ink = active
          ? overPhoto
            ? Night.onAccent
            : Color.onIndigo
          : overPhoto
            ? Night.text
            : Color.text;
        return (
          <Pressable
            key={button.id}
            onPress={() => go(button)}
            accessibilityRole="tab"
            {...stateOf({ selected: active })}
            accessibilityLabel={
              button.id === 'chats' && unread ? `${button.label}, ${unread} unread` : button.label
            }
            style={(state) => [
              styles.button,
              eased,
              { width: button.size, height: button.size, borderRadius: button.size / 2 },
              overPhoto ? Glass.control : styles.onPage,
              active && {
                backgroundColor: overPhoto ? Night.text : Color.indigo,
                borderColor: 'transparent',
              },
              (state as PressState).hovered && web({ transform: 'scale(1.06)' }),
              state.pressed && { transform: [{ scale: 0.93 }] },
            ]}
          >
            <Icon name={button.icon} size={button.size * 0.43} color={ink} />
            {button.id === 'chats' && unread > 0 && <CountDot count={unread} />}
          </Pressable>
        );
      })}
    </Loop>
    </>
  );
}

const styles = StyleSheet.create({
  fade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 130,
    zIndex: 999,
    pointerEvents: 'none',
    ...web({ backgroundImage: `linear-gradient(to top, ${Color.ground} 22%, transparent)` }),
  },
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 13,
    zIndex: 1000,
  },
  button: { alignItems: 'center', justifyContent: 'center', ...Shadow.float },
  onPage: {
    backgroundColor: Color.navFill,
    borderWidth: 1,
    borderColor: Color.navLine,
    ...backdropBlur(14),
  },
});
