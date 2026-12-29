import React from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Color, Layout, NAV_CLEARANCE, Radius, Shadow, Space, Type } from '../../constants/design';
import FloatingNavigation, { type NavButton } from '../FloatingNavigation';
import Icon, { type IconName } from '../Icon';
import PageTitle from '../PageTitle';
import Enter from './Enter';
import { IconButton } from './Button';
import { Loader } from './Ring';
import { web } from './web';

/**
 * The frame every page outside the feed sits in: the ground, the header, one
 * centred column, and the floating navigation on the screens that have it.
 */
export default function Screen({
  title,
  subtitle,
  back,
  actions,
  belowHeader,
  nav,
  footer,
  scroll = true,
  embedded = false,
  reading = false,
  contentStyle,
  children,
}: {
  title?: string;
  subtitle?: string;
  /** Shows a back arrow. `true` goes back; a function does what it says. */
  back?: boolean | (() => void);
  actions?: React.ReactNode;
  /** Pinned under the title: tabs, search. */
  belowHeader?: React.ReactNode;
  nav?: NavButton;
  /** Pinned to the bottom, for a screen's main action. */
  footer?: React.ReactNode;
  scroll?: boolean;
  /** Inside a sheet, which already has the title and the gutters. */
  embedded?: boolean;
  /** Mostly text: lets the keyboard reach it, to scroll. */
  reading?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const goBack =
    typeof back === 'function'
      ? back
      : () => (router.canGoBack() ? router.back() : router.replace('/home'));

  return (
    <View role={embedded ? undefined : 'main'} style={styles.screen}>
      {!embedded && <PageTitle>{title}</PageTitle>}
      {!embedded && (
        <View style={[styles.header, { paddingTop: insets.top + 16 }]}>
        <View style={styles.headerRow}>
          {!!back && <IconButton name="back" label="Go back" onPress={goBack} />}
          <View style={{ flex: 1 }}>
            {!!title && (
              <Text
                accessibilityRole="header"
                style={[back ? Type.heading : Type.title, styles.title]}
                numberOfLines={1}
              >
                {title}
              </Text>
            )}
            {!!subtitle && (
              <Text style={[Type.small, { color: Color.text2 }]} numberOfLines={1}>
                {subtitle}
              </Text>
            )}
          </View>
          {!!actions && <View style={styles.actions}>{actions}</View>}
        </View>
        {belowHeader}
      </View>
      )}

      {scroll ? (
        <ScrollView
          {...(reading ? web({ tabIndex: 0 }) : null)}
          style={{ flex: 1 }}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            styles.column,
            styles.content,
            embedded && { paddingHorizontal: 2 },
            { paddingBottom: nav ? NAV_CLEARANCE + insets.bottom : Space.xxl + insets.bottom },
            contentStyle,
          ]}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.column, { flex: 1 }, contentStyle]}>{children}</View>
      )}

      {!!footer && (
        <View
          style={[
            styles.footer,
            { paddingBottom: embedded ? 0 : Math.max(insets.bottom, 14) },
            embedded && { paddingHorizontal: 0 },
          ]}
        >
          <View style={styles.column}>{footer}</View>
        </View>
      )}
      {!!nav && <FloatingNavigation activeScreen={nav} />}
    </View>
  );
}

/** A surface resting on the ground. */
export function Card({
  children,
  style,
  onPress,
  label,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  label?: string;
}) {
  if (!onPress) return <View style={[styles.card, style]}>{children}</View>;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.card, style, pressed && { transform: [{ scale: 0.985 }] }]}
    >
      {children}
    </Pressable>
  );
}

/** A titled group within a page. */
export function Section({
  title,
  icon,
  count,
  children,
}: {
  title: string;
  icon?: IconName;
  count?: number;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        {!!icon && <Icon name={icon} size={16} color={Color.text2} />}
        <Text accessibilityRole="header" style={[Type.subhead, { color: Color.text }]}>
          {title}
        </Text>
        {typeof count === 'number' && (
          <View style={styles.count}>
            <Text style={[Type.caption, { color: Color.text2 }]}>{count}</Text>
          </View>
        )}
      </View>
      {children}
    </View>
  );
}

/** Nothing here yet: what this place is for, and the way to fill it. */
export function Empty({
  icon,
  title,
  body,
  action,
}: {
  icon: IconName;
  title: string;
  body?: string;
  action?: React.ReactNode;
}) {
  return (
    <Enter style={styles.empty}>
      <View style={styles.emptyRings}>
        <View style={[styles.emptyRing, { borderColor: Color.coralLine, top: 0, left: 24 }]} />
        <View style={[styles.emptyRing, { borderColor: Color.mintLine, bottom: 0, left: 0 }]} />
        <View style={[styles.emptyRing, { borderColor: Color.indigoLine, bottom: 0, right: 0 }]} />
        <Icon name={icon} size={28} color={Color.indigoInk} />
      </View>
      <Text style={[Type.heading, { color: Color.text, textAlign: 'center' }]}>{title}</Text>
      {!!body && (
        <Text style={[Type.body, { color: Color.text2, textAlign: 'center', maxWidth: 340 }]}>{body}</Text>
      )}
      {!!action && <View style={{ marginTop: 10 }}>{action}</View>}
    </Enter>
  );
}

export function Loading({ label }: { label?: string }) {
  return (
    <View style={styles.empty}>
      <Loader size={40} />
      {!!label && <Text style={[Type.small, { color: Color.text2 }]}>{label}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Color.ground },
  column: { width: '100%', maxWidth: Layout.page, alignSelf: 'center' },
  header: {
    width: '100%',
    maxWidth: Layout.page,
    alignSelf: 'center',
    paddingHorizontal: Space.gutter,
    paddingBottom: Space.md,
    gap: Space.md,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 42 },
  title: { color: Color.text },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  content: { paddingHorizontal: Space.gutter, paddingTop: Space.xs, gap: Space.lg },
  footer: {
    paddingTop: 12,
    paddingHorizontal: Space.gutter,
    borderTopWidth: 1,
    borderTopColor: Color.line,
    backgroundColor: Color.ground,
  },

  card: {
    backgroundColor: Color.raised,
    borderRadius: Radius.card,
    borderWidth: 1,
    borderColor: Color.line,
    padding: Space.lg,
    ...Shadow.card,
  },

  section: { gap: Space.md },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  count: {
    minWidth: 24,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: Radius.pill,
    alignItems: 'center',
    backgroundColor: Color.raised2,
  },

  empty: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 56,
    paddingHorizontal: Space.xl,
  },
  emptyRings: { width: 104, height: 98, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  emptyRing: { position: 'absolute', width: 56, height: 56, borderRadius: 28, borderWidth: 3 },
});
