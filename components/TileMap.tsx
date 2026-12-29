import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Image, PanResponder, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { Color, Night, Radius, Shadow, Type } from '../constants/design';
import type { Coords } from '../lib/geo';
import { TILE, latToY, lonToX, xToLon, yToLat, zoomToFit } from '../lib/mercator';
import Icon, { type IconName } from './Icon';
import { IconButton } from './ui/Button';
import { eased, stateOf, web } from './ui/web';

/**
 * A small map built from OpenStreetMap's own picture tiles.
 *
 * react-native-maps has no web version and Google's needs a billed key. Tiles
 * are just images, so one implementation looks the same everywhere. The public
 * tile servers are meant for light use: before any real traffic, point TILE_URL
 * at a provider.
 */
const MIN_ZOOM = 3;
const MAX_ZOOM = 18;
const TILE_URL = (x: number, y: number, z: number) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;

export type MapMarker = Coords & {
  id: string;
  label: string;
  icon: IconName;
  hue: 'indigo' | 'coral' | 'mint';
  selected?: boolean;
};

export default function TileMap({
  markers,
  focus,
  me,
  onMarkerPress,
  onLocate,
}: {
  markers: MapMarker[];
  /** Where to look. The map moves there whenever this changes. */
  focus: Coords;
  /** The person's own position, if they have shared it. */
  me?: Coords | null;
  onMarkerPress?: (marker: MapMarker | null) => void;
  onLocate?: () => void;
}) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [zoom, setZoom] = useState(13);
  const [center, setCenter] = useState(focus);
  const { latitude, longitude } = focus;
  useEffect(() => setCenter({ latitude, longitude }), [latitude, longitude]);

  // As close in as still shows most of what is on, once, before anyone looks.
  const fitted = useRef(false);
  useEffect(() => {
    if (fitted.current || !size.width || !markers.length) return;
    fitted.current = true;
    setZoom(zoomToFit({ latitude, longitude }, markers, size));
  }, [size, markers, latitude, longitude]);

  const view = useRef({ center, zoom });
  view.current = { center, zoom };
  const from = useRef(center);

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_event, gesture) => Math.abs(gesture.dx) + Math.abs(gesture.dy) > 4,
        // Measured from where the drag began. Measuring from the last frame
        // while adding the whole distance again made the map run away.
        onPanResponderGrant: () => {
          from.current = view.current.center;
        },
        onPanResponderMove: (_event, gesture) => {
          const z = view.current.zoom;
          setCenter({
            longitude: xToLon(lonToX(from.current.longitude, z) - gesture.dx, z),
            latitude: yToLat(latToY(from.current.latitude, z) - gesture.dy, z),
          });
        },
      }),
    []
  );

  const zoomBy = (by: number) => setZoom((z) => Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, z + by)));

  const surface = useRef<View>(null);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    let locked = 0;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      if (Date.now() < locked || Math.abs(event.deltaY) < 4) return;
      locked = Date.now() + 180;
      zoomBy(event.deltaY < 0 ? 1 : -1);
    };
    const element = surface.current as unknown as HTMLElement | null;
    element?.addEventListener('wheel', onWheel, { passive: false });
    return () => element?.removeEventListener('wheel', onWheel);
  }, []);

  const { tiles, place } = useMemo(() => {
    const originX = lonToX(center.longitude, zoom) - size.width / 2;
    const originY = latToY(center.latitude, zoom) - size.height / 2;
    const most = 2 ** zoom;
    const list: { key: string; uri: string; left: number; top: number }[] = [];
    if (size.width) {
      for (let x = Math.floor(originX / TILE); x * TILE < originX + size.width; x += 1) {
        for (let y = Math.max(0, Math.floor(originY / TILE)); y < most && y * TILE < originY + size.height; y += 1) {
          list.push({
            key: `${zoom}/${x}/${y}`,
            // Wraps, so going past the date line keeps working.
            uri: TILE_URL(((x % most) + most) % most, y, zoom),
            left: Math.round(x * TILE - originX),
            top: Math.round(y * TILE - originY),
          });
        }
      }
    }
    return {
      tiles: list,
      place: (point: Coords) => ({
        left: lonToX(point.longitude, zoom) - originX,
        top: latToY(point.latitude, zoom) - originY,
      }),
    };
  }, [center, zoom, size]);

  const onScreen = ({ left, top }: { left: number; top: number }) =>
    left > -90 && left < size.width + 90 && top > -30 && top < size.height + 70;

  return (
    <View
      ref={surface}
      style={styles.map}
      onLayout={({ nativeEvent }) => setSize({ width: nativeEvent.layout.width, height: nativeEvent.layout.height })}
    >
      <View style={[StyleSheet.absoluteFill, web({ cursor: 'grab', touchAction: 'none' })]} {...responder.panHandlers}>
        <View style={[StyleSheet.absoluteFill, { pointerEvents: 'none' }, web({ filter: 'var(--ts-map)' })]}>
          {tiles.map((tile) => (
            <Image key={tile.key} source={{ uri: tile.uri }} style={[styles.tile, { left: tile.left, top: tile.top }]} />
          ))}
        </View>
      </View>

      {!!me && onScreen(place(me)) && (
        <View accessibilityLabel="You are here" style={[styles.me, { left: place(me).left - 11, top: place(me).top - 11 }]} />
      )}

      {markers
        .map((marker) => ({ marker, at: place(marker) }))
        .filter(({ at }) => onScreen(at))
        // Southern pins in front of northern ones, and the chosen one on top.
        .sort((a, b) => Number(!!a.marker.selected) - Number(!!b.marker.selected) || a.at.top - b.at.top)
        .map(({ marker, at }) => (
          <Pressable
            key={marker.id}
            onPress={() => onMarkerPress?.(marker)}
            accessibilityRole="button"
            accessibilityLabel={marker.label}
            {...stateOf({ pressed: !!marker.selected })}
            style={[styles.pin, { left: at.left - 80, top: at.top - 52 }]}
          >
            <View style={[styles.bubble, eased, marker.selected && { backgroundColor: Color.indigo, borderColor: Color.indigo }]}>
              <Icon
                name={marker.icon}
                size={17}
                color={marker.selected ? Color.onIndigo : Color[`${marker.hue}Ink`]}
              />
              {(marker.selected || zoom >= 14) && (
                <Text
                  style={[Type.caption, { fontWeight: '600', maxWidth: 116, color: marker.selected ? Color.onIndigo : Color.text }]}
                  numberOfLines={1}
                >
                  {marker.label}
                </Text>
              )}
            </View>
            <View style={[styles.stem, marker.selected && { backgroundColor: Color.indigo }]} />
          </Pressable>
        ))}

      <View style={styles.controls}>
        {!!onLocate && <IconButton name="near" label="Show where I am" onPress={onLocate} tone={me ? 'indigo' : 'surface'} />}
        <IconButton name="plus" label="Zoom in" onPress={() => zoomBy(1)} />
        <IconButton name="minus" label="Zoom out" onPress={() => zoomBy(-1)} />
      </View>
      <Text style={[Type.caption, styles.credit]}>© OpenStreetMap contributors</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  map: { flex: 1, overflow: 'hidden', backgroundColor: Color.raised2 },
  tile: { position: 'absolute', width: TILE, height: TILE },
  me: {
    position: 'absolute',
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 5,
    borderColor: Night.text,
    backgroundColor: Color.mint,
    ...Shadow.float,
  },
  pin: { position: 'absolute', width: 160, alignItems: 'center' },
  bubble: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    minWidth: 42,
    height: 42,
    justifyContent: 'center',
    paddingHorizontal: 11,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: Color.lineStrong,
    backgroundColor: Color.raised,
    ...Shadow.float,
  },
  stem: { width: 3, height: 10, borderBottomLeftRadius: 3, borderBottomRightRadius: 3, backgroundColor: Color.text2 },
  controls: { position: 'absolute', right: 14, bottom: 124, gap: 10 },
  // Clear of the navigation: OpenStreetMap asks for its credit to be seen.
  credit: {
    position: 'absolute',
    left: 8,
    bottom: 100,
    fontSize: 10,
    paddingHorizontal: 6,
    borderRadius: 5,
    overflow: 'hidden',
    color: Color.text2,
    backgroundColor: Color.navFill,
  },
});
