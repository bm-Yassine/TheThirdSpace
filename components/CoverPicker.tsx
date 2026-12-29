import React, { useEffect, useMemo, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Color, Radius, Space, Type } from '../constants/design';
import { COVERS, coverUrl, searchCovers, type Cover, type CoverCategory } from '../lib/coverLibrary';
import { CATEGORIES } from '../lib/taxonomy';
import Icon from './Icon';
import { Choice } from './ui/Chip';
import Field from './ui/Field';
import Sheet from './ui/Sheet';
import { stateOf } from './ui/web';

/** Picking a background from the library. Opens on the activity's own kind. */
export default function CoverPicker({
  visible,
  onClose,
  onSelect,
  selectedId,
  initialCategory,
}: {
  visible: boolean;
  onClose: () => void;
  onSelect: (cover: Cover) => void;
  selectedId?: string;
  initialCategory?: CoverCategory | null;
}) {
  const [text, setText] = useState('');
  const [category, setCategory] = useState<CoverCategory | null>(initialCategory ?? null);

  // Reopening after changing the kind of activity should land on the new one.
  useEffect(() => {
    if (visible) {
      setCategory(initialCategory ?? null);
      setText('');
    }
  }, [visible, initialCategory]);

  const covers = useMemo(() => {
    // A search is a deliberate act: let it reach outside the category.
    if (text.trim()) return searchCovers(text);
    return category ? COVERS.filter((cover) => cover.category === category) : COVERS;
  }, [text, category]);

  return (
    <Sheet visible={visible} title="Choose a background" onClose={onClose} tall>
      <Field icon="search" value={text} onChangeText={setText} placeholder="Search pictures" />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.filters}
        contentContainerStyle={styles.filterRow}
      >
        <Choice label="All" selected={category === null} onPress={() => setCategory(null)} />
        {CATEGORIES.map((item) => (
          <Choice
            key={item.id}
            label={item.label}
            icon={item.icon}
            selected={category === item.id}
            onPress={() => setCategory(item.id === category ? null : (item.id as CoverCategory))}
          />
        ))}
      </ScrollView>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.grid}>
        {covers.length === 0 && (
          <Text style={[Type.body, styles.none]}>No pictures match that. Try another word.</Text>
        )}
        {covers.map((cover) => (
          <Pressable
            key={cover.id}
            onPress={() => onSelect(cover)}
            accessibilityRole="button"
            accessibilityLabel={cover.label}
            {...stateOf({ pressed: cover.id === selectedId })}
            style={({ pressed }) => [styles.tile, pressed && { transform: [{ scale: 0.97 }] }]}
          >
            <Image
              source={{ uri: coverUrl(cover, 'thumb') }}
              style={[styles.thumb, cover.id === selectedId && styles.picked]}
              resizeMode="cover"
            />
            {cover.id === selectedId && (
              <View style={styles.tick}>
                <Icon name="check" size={14} color={Color.onIndigo} />
              </View>
            )}
            <Text style={[Type.caption, { color: Color.text2 }]} numberOfLines={1}>
              {cover.label}
            </Text>
          </Pressable>
        ))}
        <Text style={[Type.caption, styles.licence]}>Photographs from Unsplash.</Text>
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  // Without flexGrow the row takes a share of the sheet's spare height.
  filters: { flexGrow: 0, flexShrink: 0 },
  filterRow: { gap: 8, alignItems: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', paddingBottom: 24 },
  tile: { width: '48.5%', marginBottom: Space.lg, gap: 6 },
  thumb: { width: '100%', aspectRatio: 3 / 2, borderRadius: Radius.control, backgroundColor: Color.raised2 },
  picked: { borderWidth: 3, borderColor: Color.indigo },
  tick: {
    position: 'absolute',
    top: 9,
    right: 9,
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Color.indigo,
  },
  none: { width: '100%', color: Color.text2, textAlign: 'center', paddingVertical: 32 },
  licence: { width: '100%', color: Color.text3 },
});
