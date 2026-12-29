import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';

import { Color, Radius, Type } from '../constants/design';
import { CLIP_SECONDS, createClipPlayer, type ClipPlayer } from '../lib/clipPlayer';
import Icon from './Icon';
import { IconButton } from './ui/Button';
import { web } from './ui/web';

/**
 * Choosing which six seconds of a song an activity plays.
 *
 * A strip of the whole song with a window on it. Drag the window and hear
 * exactly what the feed will play: the same player, the same length, the same
 * fades.
 */
export default function SongMoment({
  uri,
  seconds,
  shape,
  start,
  onChange,
}: {
  uri: string;
  /** Length of the song. */
  seconds: number;
  /** One digit per bar; without one the strip is even. */
  shape?: string;
  start: number;
  onChange: (start: number) => void;
}) {
  const [width, setWidth] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [head, setHead] = useState(0);
  const player = useRef<ClipPlayer | null>(null);

  const latest = Math.max(0, Math.floor(seconds) - CLIP_SECONDS);
  const clamp = useCallback(
    (value: number) => Math.max(0, Math.min(latest, Math.round(value))),
    [latest]
  );

  useEffect(() => {
    player.current = createClipPlayer();
    return () => player.current?.dispose();
  }, []);

  // A different song: stop, rather than carry on with the last one.
  useEffect(() => {
    player.current?.stop();
    setPlaying(false);
  }, [uri]);

  useEffect(() => {
    if (!playing) return;
    player.current?.play({ uri, start });
    const timer = setInterval(() => setHead(player.current?.position() ?? 0), 80);
    return () => clearInterval(timer);
  }, [playing, uri, start]);

  const toggle = () => {
    if (playing) player.current?.stop();
    else player.current?.unlock();
    setPlaying(!playing);
    setHead(0);
  };

  // Held in a ref: the responder is made once and must see today's values.
  const drag = useRef({ from: 0, width: 0, seconds, start, clamp, onChange });
  Object.assign(drag.current, { width, seconds, start, clamp, onChange });
  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (event) => {
          const { width: w, seconds: s, start: at, clamp: fit, onChange: change } = drag.current;
          if (!w) return;
          const touched = (event.nativeEvent.locationX / w) * s;
          // Touching outside the window brings the window there.
          const inside = touched >= at && touched <= at + CLIP_SECONDS;
          drag.current.from = inside ? at : fit(touched - CLIP_SECONDS / 2);
          if (!inside) change(drag.current.from);
        },
        onPanResponderMove: (_event, gesture) => {
          const { width: w, seconds: s, from, clamp: fit, onChange: change } = drag.current;
          if (w) change(fit(from + (gesture.dx / w) * s));
        },
      }),
    []
  );

  const bars = shape || '5'.repeat(60);
  const clock = (value: number) =>
    `${Math.floor(value / 60)}:${String(Math.floor(value % 60)).padStart(2, '0')}`;

  return (
    <View style={styles.wrap}>
      <IconButton
        name={playing ? 'pause' : 'play'}
        label={playing ? 'Stop' : 'Hear this moment'}
        tone="indigo"
        onPress={toggle}
      />
      <View style={{ flex: 1, gap: 6 }}>
        <View
          {...responder.panHandlers}
          onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel="Start of the moment"
          accessibilityValue={{ min: 0, max: latest, now: start, text: clock(start) }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={({ nativeEvent }) =>
            onChange(clamp(start + (nativeEvent.actionName === 'increment' ? 1 : -1)))
          }
          style={[styles.strip, web({ cursor: 'grab', touchAction: 'none', userSelect: 'none' })]}
        >
          {/* Untouchable, so a drag is always measured from the strip itself. */}
          <View style={[StyleSheet.absoluteFill, styles.bars, { pointerEvents: 'none' }]}>
            {[...bars].map((digit, index) => {
              const at = (index / bars.length) * seconds;
              const chosen = at >= start - 0.5 && at < start + CLIP_SECONDS;
              const heard = playing && chosen && at <= start + head;
              return (
                <View
                  key={index}
                  style={[
                    styles.bar,
                    {
                      height: `${18 + Number(digit) * 8}%`,
                      backgroundColor: heard ? Color.coral : chosen ? Color.indigo : Color.lineStrong,
                    },
                  ]}
                />
              );
            })}
          </View>
          <View
            style={[
              styles.window,
              {
                pointerEvents: 'none',
                left: `${(start / seconds) * 100}%`,
                width: `${(CLIP_SECONDS / seconds) * 100}%`,
              },
            ]}
          />
        </View>
        <View style={styles.times}>
          <Text style={[Type.caption, { color: Color.text2 }]}>
            Plays {clock(start)} to {clock(start + CLIP_SECONDS)}
          </Text>
          <View style={styles.nudge}>
            <Nudge icon="left" label="One second earlier" onPress={() => onChange(clamp(start - 1))} />
            <Nudge icon="right" label="One second later" onPress={() => onChange(clamp(start + 1))} />
          </View>
        </View>
      </View>
    </View>
  );
}

function Nudge({ icon, label, onPress }: { icon: 'left' | 'right'; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={8} style={styles.nudgeButton}>
      <Icon name={icon} size={13} color={Color.text2} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  strip: { height: 54, borderRadius: Radius.tile, backgroundColor: Color.ground, overflow: 'hidden' },
  bars: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 3 },
  bar: { width: 2.5, borderRadius: 2 },
  window: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: Color.indigo,
    backgroundColor: Color.indigoWash,
  },
  times: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  nudge: { flexDirection: 'row', gap: 6 },
  nudgeButton: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Color.raised2,
  },
});
