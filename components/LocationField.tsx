import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Color, Radius, Shadow, Type } from '../constants/design';
import { searchPlaces, type GeoBias, type PlaceSuggestion } from '../lib/geocoding';
import Icon from './Icon';
import Field from './ui/Field';
import { Loader } from './ui/Ring';
import type { PressState } from './ui/web';

export type LocationValue = { label: string; address?: string; area?: string; latitude?: number; longitude?: number };

/** The place search asks for no more than one request a second. */
const PAUSE = 450;

/**
 * Where it is. Choosing a suggestion puts its area on the map; a place nobody
 * has listed can still be typed, and the field says what that costs.
 */
export default function LocationField({
  value,
  onChange,
  bias,
  error,
}: {
  value: LocationValue;
  onChange: (next: LocationValue) => void;
  bias?: GeoBias;
  error?: string | null;
}) {
  const [found, setFound] = useState<PlaceSuggestion[]>([]);
  const [searching, setSearching] = useState(false);
  const [trouble, setTrouble] = useState(false);
  const request = useRef<AbortController | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const cancel = () => {
    clearTimeout(timer.current);
    request.current?.abort();
    setSearching(false);
  };
  useEffect(() => cancel, []);

  const search = async (text: string) => {
    const controller = new AbortController();
    request.current = controller;
    setSearching(true);
    setTrouble(false);
    try {
      setFound(await searchPlaces(text, { bias, signal: controller.signal }));
    } catch {
      if (!controller.signal.aborted) {
        setFound([]);
        setTrouble(true);
      }
    } finally {
      if (!controller.signal.aborted) setSearching(false);
    }
  };

  const type = (label: string) => {
    // A different name is a different place: the old pin goes with the old one.
    onChange({ label });
    cancel();
    setFound([]);
    if (label.trim().length >= 3) timer.current = setTimeout(() => search(label), PAUSE);
  };

  const pinned = value.latitude !== undefined;
  const hint = pinned
    ? `People see ${value.area || 'only the area'}. The address is for whoever has a place.`
    : trouble
      ? 'The place search isn’t answering. You can still type an address.'
      : value.label.trim().length >= 3 && !searching && !found.length
        ? 'Pick a suggestion to put its area on the map. Without one, people can’t tell where it is until they have a place.'
        : undefined;

  return (
    <View style={{ gap: 8 }}>
      <Field
        icon="pin"
        value={value.label}
        onChangeText={type}
        placeholder="A café, a park, an address"
        accessibilityLabel="Place"
        autoCorrect={false}
        hint={hint}
        error={error}
        trailing={
          searching ? (
            <Loader size={18} />
          ) : pinned ? (
            <Icon name="check" size={18} color={Color.mintInk} />
          ) : value.label ? (
            <Pressable onPress={() => type('')} hitSlop={12} accessibilityRole="button" accessibilityLabel="Clear">
              <Icon name="close" size={14} color={Color.text3} />
            </Pressable>
          ) : null
        }
      />
      {found.length > 0 && !pinned && (
        <View style={styles.list}>
          {found.map((place) => (
            <Pressable
              key={place.id}
              onPress={() => {
                onChange({
                  label: place.name, address: place.address, area: place.area,
                  latitude: place.latitude, longitude: place.longitude,
                });
                setFound([]);
              }}
              accessibilityRole="button"
              accessibilityLabel={`${place.name}, ${place.address}`}
              style={(state) => [
                styles.place,
                ((state as PressState).hovered || state.pressed) && { backgroundColor: Color.raised2 },
              ]}
            >
              <Icon name="pin" size={16} color={Color.indigoInk} />
              <View style={{ flex: 1 }}>
                <Text style={[Type.bodyStrong, { color: Color.text }]} numberOfLines={1}>
                  {place.name}
                </Text>
                <Text style={[Type.small, { color: Color.text2 }]} numberOfLines={1}>
                  {place.address}
                </Text>
              </View>
            </Pressable>
          ))}
          <Text style={[Type.caption, styles.credit]}>Places from OpenStreetMap</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    overflow: 'hidden',
    borderRadius: Radius.control,
    borderWidth: 1,
    borderColor: Color.lineStrong,
    backgroundColor: Color.raised,
    ...Shadow.float,
  },
  place: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 14, paddingVertical: 11 },
  credit: { color: Color.text3, paddingHorizontal: 14, paddingVertical: 8 },
});
