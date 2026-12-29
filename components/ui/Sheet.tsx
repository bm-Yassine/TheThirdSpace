import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Color, Layout, Radius, Space, Type } from '../../constants/design';
import { IconButton } from './Button';

/** A panel over the current screen, for a choice that belongs to it. */
export default function Sheet({
  visible,
  title,
  onClose,
  children,
  tall = false,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  /** Fill most of the height, for a long list. */
  tall?: boolean;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal aria-label={title} visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.wrap}>
        <Pressable style={styles.scrim} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" />
        <View
          style={[
            styles.sheet,
            { paddingBottom: Math.max(insets.bottom, 18) },
            tall && { height: '86%' },
          ]}
        >
          <View style={styles.head}>
            <Text accessibilityRole="header" style={[Type.heading, { flex: 1, color: Color.text }]}>
              {title}
            </Text>
            <IconButton name="close" label="Close" onPress={onClose} size={38} />
          </View>
          {children}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  scrim: { ...StyleSheet.absoluteFillObject, backgroundColor: Color.scrim },
  sheet: {
    width: '100%',
    maxWidth: Layout.page,
    maxHeight: '88%',
    backgroundColor: Color.ground,
    borderTopLeftRadius: Radius.sheet,
    borderTopRightRadius: Radius.sheet,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: Color.lineStrong,
    paddingTop: 18,
    paddingHorizontal: Space.gutter,
    gap: Space.md,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
