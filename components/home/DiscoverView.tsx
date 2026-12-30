import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Color, Glass, Layout, Night, Radius, Space, Type, type Hue } from '../../constants/design';
import { useAuth } from '../../lib/auth';
import { createClipPlayer, type ClipPlayer } from '../../lib/clipPlayer';
import { formatEventDateLabel, formatEventTimeRange } from '../../lib/eventTime';
import { distanceToEvent, formatDistance } from '../../lib/geo';
import { useReducedMotion } from '../../lib/motion';
import { joinLabel, usePlaces, type Standing } from '../../lib/places';
import { rankEvents, type Reason, type ReasonKind, type ScoredEvent } from '../../lib/recommend';
import { flushSignals, recordSignal } from '../../lib/signals';
import { isKnown, useFamiliarFaces, useHostRatings, useTaste } from '../../lib/taste';
import { categoryByLabel, expandInterests } from '../../lib/taxonomy';
import type { Event } from '../../lib/types';
import { useEventFeed } from '../../lib/useEventFeed';
import { useForecasts } from '../../lib/useForecasts';
import { useNearby } from '../../lib/useNearby';
import { useTrends } from '../../lib/useTrends';
import Avatar from '../Avatar';
import EmptyFeed from '../EmptyFeed';
import EventMediaBackground, { primaryMedia } from '../EventMediaBackground';
import Icon, { type IconName } from '../Icon';
import Button, { IconButton } from '../ui/Button';
import Ring, { Loader } from '../ui/Ring';
import { eased, stateOf, web } from '../ui/web';
import { useSixSeconds } from './useSixSeconds';
import ViewSwitcher, { type ViewMode } from './ViewSwitcher';

/** As many as anyone will sit through, best first. */
const MOST = 20;

/** Theirs already, one way or another: nothing left to recommend, or to learn from. */
const SETTLED: Standing[] = ['hosting', 'in', 'asked', 'waiting'];

/** The longest the first activity waits for a better idea of which it should be. */
const PATIENCE = 800;

const REASON_LOOK: Record<ReasonKind, { icon: IconName; hue: Hue }> = {
  people: { icon: 'people', hue: 'coral' },
  interest: { icon: 'heart', hue: 'indigo' },
  habit: { icon: 'heart', hue: 'indigo' },
  trend: { icon: 'people', hue: 'coral' },
  personality: { icon: 'sparkle', hue: 'indigo' },
  weather: { icon: 'sun', hue: 'mint' },
  near: { icon: 'near', hue: 'mint' },
  soon: { icon: 'clock', hue: 'coral' },
  filling: { icon: 'people', hue: 'coral' },
  rated: { icon: 'star', hue: 'indigo' },
  free: { icon: 'ticket', hue: 'mint' },
};

const wrap = (value: number, length: number) => ((value % length) + length) % length;

/**
 * One activity at a time, each with the whole screen, its picture and its song
 * for six seconds.
 *
 * The order is the app's to choose — interests, personality, weather, distance,
 * who is going — and every activity says why it was picked. Arranging things
 * yourself is what Cards is for.
 */
export default function DiscoverView({
  startAt,
  onIndex,
  viewMode,
  setViewMode,
}: {
  /** Which activity to open on, kept while looking at another view. */
  startAt: number;
  onIndex: (index: number) => void;
  viewMode: ViewMode;
  setViewMode: (mode: ViewMode) => void;
}) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const wide = width >= Layout.wide;
  const reduced = useReducedMotion();
  const { user, profile, initializing, loadingProfile } = useAuth();
  const { events, loading, failed, retry } = useEventFeed();
  const nearby = useNearby();
  const taste = useTaste();
  const { weatherFor, settled: forecastIn } = useForecasts(events);
  const familiarCount = useFamiliarFaces(events, taste.met);
  const ratingOf = useHostRatings(events);
  const { standing } = usePlaces();
  const trends = useTrends();

  // The first one shown stays put whatever arrives afterwards, so it is worth a
  // moment to choose it knowing who is looking, where they are, and the weather.
  const informed =
    !loading &&
    !initializing &&
    !loadingProfile &&
    (!user || isKnown(taste)) &&
    nearby.status !== 'requesting' &&
    trends !== undefined &&
    forecastIn;
  const [ready, setReady] = useState(informed);
  useEffect(() => {
    if (ready || loading) return;
    const timer = setTimeout(() => setReady(true), informed ? 0 : PATIENCE);
    return () => clearTimeout(timer);
  }, [ready, loading, informed]);

  const ranked = useMemo<ScoredEvent[]>(
    () =>
      !ready ? [] : rankEvents(events, {
        // Widened through the taxonomy: someone who picked "Music" should
        // match something tagged only "Live Music".
        interests: expandInterests(profile?.interests || []),
        personality: profile?.personality,
        coords: nearby.coords,
        now: new Date(),
        affinityTags: taste.affinityTags,
        pastTypes: taste.pastTypes,
        typicalSpend: taste.typicalSpend,
        weatherFor,
        familiarCount,
        ratingOf,
        habits: taste.habits,
        trends,
        settled: (event) => SETTLED.includes(standing(event)),
      }).slice(0, MOST),
    [events, profile?.interests, profile?.personality, nearby.coords, taste, weatherFor, familiarCount, ratingOf, standing, trends, ready]
  );

  /**
   * Counts every turn, backwards and forwards, without going back to zero, so
   * the last activity leads on to the first instead of rewinding past them all.
   */
  const [turn, setTurn] = useState(startAt);
  const count = ranked.length;
  const index = count ? wrap(turn, count) : 0;
  const current = ranked[index];

  const [height, setHeight] = useState(0);
  const [position] = useState(() => new Animated.Value(0));
  const settled = useRef(startAt);

  // Better information arriving — a forecast, a location — reorders the list.
  // Whatever is on screen stays there; only what comes after it changes.
  const order = useRef<string[]>([]);
  const list = useMemo(() => {
    if (!count) return [];
    const shownId = order.current[wrap(turn, order.current.length || 1)];
    const at = ranked.findIndex((item) => String(item.event.id) === shownId);
    const place = wrap(turn, count);
    const next = [...ranked];
    if (at >= 0 && at !== place) {
      const [kept] = next.splice(at, 1);
      next.splice(place, 0, kept);
    }
    order.current = next.map((item) => String(item.event.id));
    return next;
    // Not on every turn: moving through the list must not rearrange it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ranked, count]);

  const showing = list[index] ?? current;

  const go = useCallback(
    (to: number, velocity = 0) => {
      settled.current = to;
      Animated.timing(position, {
        toValue: to * height,
        duration: reduced ? 0 : Math.max(200, 380 - Math.abs(velocity) * 90),
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
      setTurn(to);
    },
    [height, position, reduced]
  );

  useEffect(() => {
    if (count) onIndex(index);
  }, [index, count, onIndex]);

  // ---- holding, pausing, and not running when nobody is looking

  const [paused, setPaused] = useState(false);
  const [holding, setHolding] = useState(false);
  const [focused, setFocused] = useState(true);
  useEffect(() => setPaused(reduced), [reduced]);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => {
        setFocused(false);
        flushSignals();
      };
    }, [])
  );

  const progress = useSixSeconds({
    turn,
    running: focused && !paused && !holding && count > 1 && height > 0,
    onDone: () => go(turn + 1),
  });

  // ---- the song

  const player = useRef<ClipPlayer | null>(null);
  // A browser will not make a sound until the page has been touched.
  const [sound, setSound] = useState(Platform.OS !== 'web');
  useEffect(() => {
    player.current = createClipPlayer();
    return () => player.current?.dispose();
  }, []);

  const clipOf = (event?: Event) =>
    event?.music?.uri ? { uri: event.music.uri, start: event.music.startAtSeconds ?? 0 } : null;

  const nowPlaying = clipOf(showing?.event);
  const upNext = count > 1 ? clipOf(list[wrap(turn + 1, count)]?.event) : null;
  useEffect(() => {
    if (sound && focused && nowPlaying) player.current?.play(nowPlaying);
    else player.current?.stop();
    // By value: a new object every render is still the same song.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sound, focused, nowPlaying?.uri, nowPlaying?.start, turn]);
  useEffect(() => {
    if (!sound || !upNext) return;
    // Once this one has started, so the two do not compete for the connection.
    const timer = setTimeout(() => player.current?.preload(upNext), 1200);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sound, upNext?.uri, upNext?.start, turn]);

  const toggleSound = () => {
    if (!sound) player.current?.unlock();
    setSound(!sound);
  };

  // ---- moving by hand: swipe, wheel, arrow keys

  const live = useRef({ go, height, count });
  live.current = { go, height, count };
  const responder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_event, gesture) =>
          Math.abs(gesture.dy) > 10 && Math.abs(gesture.dy) > Math.abs(gesture.dx) * 1.3,
        onPanResponderMove: (_event, gesture) =>
          position.setValue(settled.current * live.current.height - gesture.dy),
        onPanResponderRelease: (_event, gesture) => {
          const far = Math.abs(gesture.dy) > live.current.height * 0.16 || Math.abs(gesture.vy) > 0.45;
          live.current.go(
            settled.current + (far && live.current.count > 1 ? (gesture.dy < 0 ? 1 : -1) : 0),
            gesture.vy
          );
        },
        onPanResponderTerminate: () => live.current.go(settled.current),
      }),
    [position]
  );

  const stage = useRef<View>(null);
  useEffect(() => {
    if (Platform.OS !== 'web' || !focused) return;
    let locked = 0;
    const step = (by: number) => {
      const now = Date.now();
      // One turn per flick: a trackpad sends dozens of events for each.
      if (now < locked || live.current.count < 2) return;
      locked = now + 700;
      live.current.go(settled.current + by);
    };
    const onWheel = (event: WheelEvent) => {
      if (Math.abs(event.deltaY) > 12) step(Math.sign(event.deltaY));
    };
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('input,textarea,[role=dialog],[aria-modal=true]')) return;
      if (event.key === 'ArrowDown' || event.key === 'ArrowRight') step(1);
      else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') step(-1);
      else return;
      event.preventDefault();
    };
    const element = stage.current as unknown as HTMLElement | null;
    element?.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('keydown', onKey);
    return () => {
      element?.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKey);
    };
  }, [focused, height]);

  // Holding anywhere stops the clock. Set after a beat, so a tap is not a hold.
  const holdTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const hold = {
    onTouchStart: () => {
      holdTimer.current = setTimeout(() => setHolding(true), 160);
    },
    onTouchEnd: () => {
      clearTimeout(holdTimer.current);
      setHolding(false);
    },
    onTouchCancel: () => {
      clearTimeout(holdTimer.current);
      setHolding(false);
    },
    ...web({
      onMouseDown: () => {
        holdTimer.current = setTimeout(() => setHolding(true), 160);
      },
      onMouseUp: () => {
        clearTimeout(holdTimer.current);
        setHolding(false);
      },
      onMouseLeave: () => {
        clearTimeout(holdTimer.current);
        setHolding(false);
      },
    }),
  };

  // ---- what gets shown is what the ranking can learn from

  useEffect(() => {
    if (showing && !SETTLED.includes(standing(showing.event))) recordSignal(showing.event, 'impression', showing.features);
    // Once per turn, whatever else re-renders.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turn, showing?.event.id]);

  // The browser's own frame matches the picture, and is handed back after.
  useChrome(focused);

  if (loading || !ready) {
    return (
      <View style={styles.blank}>
        <Loader size={46} overPhoto />
      </View>
    );
  }
  if (!showing) {
    return (
      <View style={{ flex: 1 }}>
        <EmptyFeed failed={failed} onRetry={retry} />
        <View style={[styles.floatingSwitcher, { top: insets.top + 14 }]}>
          <ViewSwitcher mode={viewMode} onChange={setViewMode} />
        </View>
      </View>
    );
  }

  const backdrop = primaryMedia(showing.event);
  return (
    <View style={styles.root}>
      {wide && !!backdrop && (
        <>
          <EventMediaBackground
            event={showing.event}
            active={false}
            shape="small"
            blurRadius={46}
            style={styles.wideBackdrop}
          />
          <View style={styles.wideShade} />
        </>
      )}

      <View style={[styles.columns, wide && styles.columnsWide]}>
        <View
          ref={stage}
          style={[styles.stage, wide && styles.stageWide]}
          onLayout={(event) => {
            const next = Math.round(event.nativeEvent.layout.height);
            if (next && next !== height) {
              setHeight(next);
              position.setValue(settled.current * next);
            }
          }}
          {...responder.panHandlers}
          {...hold}
        >
          {height > 0 && (
            <Animated.View
              style={[StyleSheet.absoluteFill, { transform: [{ translateY: Animated.multiply(position, -1) }] }]}
            >
              {[turn - 1, turn, turn + 1]
                .filter((slot) => count > 1 || slot === turn)
                .map((slot) => {
                  const item = list[wrap(slot, count)];
                  if (!item) return null;
                  return (
                    <View key={slot} style={[styles.page, { height, top: slot * height }]}>
                      <Page
                        item={item}
                        active={slot === turn}
                        topInset={wide ? 0 : insets.top}
                        bottomInset={wide ? 0 : insets.bottom}
                        distance={distanceToEvent(nearby.coords, item.event)}
                      />
                    </View>
                  );
                })}
            </Animated.View>
          )}

          <View style={[styles.top, { top: (wide ? 0 : insets.top) + 12, pointerEvents: 'box-none' }]}>
            <Story count={count} index={index} progress={progress} onPick={(to) => go(turn - index + to)} />
            <View style={[styles.topRow, { pointerEvents: 'box-none' }]}>
              <ViewSwitcher mode={viewMode} onChange={setViewMode} />
              <View style={{ flex: 1 }} />
              {count > 1 && (
                <IconButton
                  name={paused ? 'play' : 'pause'}
                  label={paused ? 'Move on by itself' : 'Stay on this one'}
                  tone="glass"
                  size={44}
                  onPress={() => setPaused(!paused)}
                />
              )}
              <SoundButton on={sound} hasSong={!!nowPlaying} progress={progress} onPress={toggleSound} />
            </View>
          </View>
        </View>

        {width >= 1120 && count > 1 && (
          <UpNext
            items={Array.from({ length: Math.min(4, count - 1) }, (_, offset) => ({
              item: list[wrap(turn + 1 + offset, count)],
              turn: turn + 1 + offset,
            }))}
            onPick={go}
          />
        )}
      </View>
    </View>
  );
}

/** One activity, full screen. */
const Page = React.memo(function Page({
  item,
  active,
  topInset,
  bottomInset,
  distance,
}: {
  item: ScoredEvent;
  active: boolean;
  topInset: number;
  bottomInset: number;
  distance: number | null;
}) {
  const { event, reasons } = item;
  const { standing, join, toggleSaved, isSaved, busyId } = usePlaces();
  const state = standing(event);
  const saved = isSaved(event.id);
  const category = categoryByLabel(event.type);
  const capacity = Number(event.maxAttendees || 0);
  const going = Number(event.attendees || 0);
  const left = capacity > 0 ? capacity - going : null;

  // The two best, and not "filling up" right above the number of places left.
  const why = reasons.filter((reason) => reason.kind !== 'filling').slice(0, 2);

  const open = () => {
    recordSignal(event, 'open');
    router.push({ pathname: '/activity_detail', params: { eventId: String(event.id) } });
  };

  return (
    <View style={StyleSheet.absoluteFill} aria-hidden={!active}>
      <EventMediaBackground event={event} active={active} style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, styles.shade]} />

      <View style={[styles.words, { paddingTop: topInset + 92, paddingBottom: bottomInset + 104 }]}>
        <Pressable onPress={open} accessibilityRole="link" accessibilityLabel={`Open ${event.title}`} style={{ gap: 8 }}>
          {!!category && (
            <View style={styles.kicker}>
              <Icon name={category.icon} size={15} color={Night[category.hue]} />
              <Text style={[Type.label, { color: Night.text2 }]}>{category.label}</Text>
            </View>
          )}
          <Text style={[Type.hero, styles.title]} numberOfLines={3}>
            {event.title}
          </Text>
        </Pressable>

        <Pressable
          onPress={() =>
            router.push({
              pathname: '/organizer_info',
              params: { uid: event.createdBy || event.organizer.uid || '', name: event.organizer.name },
            })
          }
          accessibilityRole="link"
          accessibilityLabel={`Hosted by ${event.organizer.name}`}
          style={styles.host}
        >
          <Avatar uid={event.createdBy || event.organizer.uid} name={event.organizer.name} photoURL={event.organizer.photoURL} size={32} />
          <Text style={[Type.bodyStrong, styles.onPhoto]}>{event.organizer.name}</Text>
        </Pressable>

        {!!event.description && (
          <Text style={[Type.body, styles.onPhoto, { color: Night.text2 }]} numberOfLines={3}>
            {event.description}
          </Text>
        )}

        <View style={{ flex: 1 }} />

        {why.length > 0 && (
          <View style={styles.reasons}>
            {why.map((reason) => (
              <Why key={reason.text} reason={reason} />
            ))}
          </View>
        )}

        {/* The title is the link; this is only a bigger place to press. */}
        <Pressable onPress={open} focusable={false} style={[styles.facts, Glass.panel]}>
          <Fact icon="clock" text={`${formatEventDateLabel(event)}, ${formatEventTimeRange(event)}`} />
          {!!event.location && (
            <Fact icon="pin" text={event.location} aside={distance === null ? undefined : formatDistance(distance)} />
          )}
          <Fact
            icon="people"
            text={
              capacity > 0
                ? `${going} of ${capacity} going`
                : going > 0
                  ? `${going} going`
                  : 'Be the first'
            }
            aside={left !== null && left > 0 && left <= 5 ? (left === 1 ? 'Last place' : `${left} places left`) : undefined}
            asideHue="coral"
          />
        </Pressable>

        <View style={styles.actions}>
          <Button
            title={saved ? 'Saved' : 'Save'}
            icon="heart"
            iconFilled={saved}
            variant="glass"
            grow
            onPress={() => toggleSaved(event)}
          />
          <Button
            title={joinLabel(event, state)}
            icon={state === 'in' ? 'check' : state === 'hosting' ? 'settings' : undefined}
            variant={state === 'in' ? 'joined' : ['asked', 'waiting'].includes(state) ? 'glass' : 'light'}
            busy={busyId === String(event.id)}
            style={{ flex: 1.35 }}
            onPress={() => join(event)}
          />
        </View>

        {!!event.music?.title && (
          <View style={styles.song}>
            <Icon name="music" size={13} color={Night.text3} />
            {/* A CC BY song has to be credited wherever it plays, and this is where. */}
            <Text style={[Type.caption, { color: Night.text3, flexShrink: 1 }]} numberOfLines={2}>
              {event.music.attribution || [event.music.title, event.music.artist].filter(Boolean).join(', ')}
            </Text>
          </View>
        )}
      </View>
    </View>
  );
});

function Why({ reason }: { reason: Reason }) {
  const look = REASON_LOOK[reason.kind];
  const wet = reason.kind === 'weather' && /rain/i.test(reason.text);
  const glass = { coral: Night.coralGlass, mint: Night.mintGlass, indigo: Night.indigoGlass } as Record<Hue, string>;
  return (
    <View style={[styles.why, { backgroundColor: glass[wet ? 'indigo' : look.hue] }]}>
      <Icon name={wet ? 'rain' : look.icon} size={14} color={Night.text} />
      <Text style={[Type.smallStrong, { color: Night.text }]}>{reason.text}</Text>
    </View>
  );
}

function Fact({
  icon,
  text,
  aside,
  asideHue = 'mint',
}: {
  icon: IconName;
  text: string;
  aside?: string;
  asideHue?: 'mint' | 'coral';
}) {
  return (
    <View style={styles.fact}>
      <Icon name={icon} size={16} color={Night.text2} />
      <Text style={[Type.small, { color: Night.text, flexShrink: 1 }]} numberOfLines={1}>
        {text}
      </Text>
      {!!aside && <Text style={[Type.smallStrong, { color: Night[asideHue], marginLeft: 'auto' }]}>{aside}</Text>}
    </View>
  );
}

/** Where you are in the list, with the current one filling up. */
function Story({
  count,
  index,
  progress,
  onPick,
}: {
  count: number;
  index: number;
  progress: Animated.Value;
  onPick: (index: number) => void;
}) {
  if (count < 2) return null;
  return (
    <View style={styles.story}>
      {Array.from({ length: count }, (_, position) => (
        <Pressable
          key={position}
          onPress={() => onPick(position)}
          accessibilityRole="button"
          accessibilityLabel={`Activity ${position + 1} of ${count}`}
          hitSlop={{ top: 10, bottom: 10 }}
          style={styles.storyBar}
        >
          {position < index && <View style={[StyleSheet.absoluteFill, { backgroundColor: Night.text }]} />}
          {position === index && (
            <Animated.View
              style={[
                styles.storyFill,
                { width: progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) },
              ]}
            />
          )}
        </Pressable>
      ))}
    </View>
  );
}

/** Sound on or off, inside the ring that counts the six seconds. */
function SoundButton({
  on,
  hasSong,
  progress,
  onPress,
}: {
  on: boolean;
  hasSong: boolean;
  progress: Animated.Value;
  onPress: () => void;
}) {
  const [reached, setReached] = useState(0);
  useEffect(() => {
    let last = 0;
    const id = progress.addListener(({ value }) => {
      // Thirty a second is smooth enough for a ring this size.
      const now = Date.now();
      if (now - last < 33 && value !== 0) return;
      last = now;
      setReached(value);
    });
    return () => progress.removeListener(id);
  }, [progress]);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="switch"
      {...stateOf({ checked: on })}
      accessibilityLabel={hasSong ? 'Song' : 'Sound, no song on this one'}
      style={({ pressed }) => [styles.sound, Glass.panel, eased, pressed && { transform: [{ scale: 0.94 }] }]}
    >
      <Ring progress={reached} size={50} thickness={7} overPhoto>
        <Icon name={on ? 'soundOn' : 'soundOff'} size={18} color={hasSong ? Night.text : Night.text3} />
      </Ring>
    </Pressable>
  );
}

/** On a wide screen, what is coming, beside what is on. */
function UpNext({
  items,
  onPick,
}: {
  items: { item: ScoredEvent; turn: number }[];
  onPick: (turn: number) => void;
}) {
  return (
    <View style={styles.upNext}>
      <Text accessibilityRole="header" style={[Type.heading, { color: Night.text }]}>
        Up next
      </Text>
      {items.map(({ item, turn }) => (
        <Pressable
          key={turn}
          onPress={() => onPick(turn)}
          accessibilityRole="button"
          accessibilityLabel={`Go to ${item.event.title}`}
          style={(state) => [
            styles.nextRow,
            Glass.panel,
            eased,
            (state as any).hovered && { borderColor: Night.lineStrong },
            state.pressed && { transform: [{ scale: 0.98 }] },
          ]}
        >
          <View style={styles.nextPicture}>
            <EventMediaBackground event={item.event} active={false} shape="small" style={StyleSheet.absoluteFill} />
          </View>
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={[Type.subhead, { color: Night.text }]} numberOfLines={2}>
              {item.event.title}
            </Text>
            <Text style={[Type.small, { color: Night.text2 }]} numberOfLines={1}>
              {formatEventDateLabel(item.event)}
            </Text>
            {!!item.reasons[0] && (
              <Text style={[Type.small, { color: Night[REASON_LOOK[item.reasons[0].kind].hue] }]} numberOfLines={1}>
                {item.reasons[0].text}
              </Text>
            )}
          </View>
        </Pressable>
      ))}
    </View>
  );
}

/** Colours the browser's address bar to match the night while the feed is up. */
const useChrome = (on: boolean) => {
  useEffect(() => {
    if (Platform.OS !== 'web' || !on) return;
    const metas = Array.from(document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]'));
    const before = metas.map((meta) => meta.content);
    metas.forEach((meta) => {
      meta.content = Night.ground;
    });
    return () =>
      metas.forEach((meta, index) => {
        meta.content = before[index];
      });
  }, [on]);
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Night.ground, overflow: 'hidden' },
  blank: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: Night.ground },
  wideBackdrop: { position: 'absolute', top: -80, left: -80, right: -80, bottom: -80, width: 'auto', height: 'auto' },
  wideShade: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(8,11,20,0.66)' },

  columns: { flex: 1 },
  columnsWide: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 40, padding: 24, paddingBottom: 104 },
  stage: { flex: 1, overflow: 'hidden', ...web({ touchAction: 'none', userSelect: 'none' }) },
  // A phone's shape, whatever the window's.
  stageWide: {
    flex: 0,
    height: '100%',
    maxHeight: 860,
    aspectRatio: 0.56,
    minWidth: 390,
    borderRadius: Radius.sheet,
    borderWidth: 1,
    borderColor: Night.line,
  },
  page: { position: 'absolute', left: 0, right: 0, overflow: 'hidden' },
  // Dark where there are words, clear where there is picture.
  shade: Platform.select<any>({
    web: {
      backgroundImage:
        'linear-gradient(180deg, rgba(11,15,26,.78) 0%, rgba(11,15,26,.58) 30%, rgba(11,15,26,.14) 48%, rgba(11,15,26,.52) 68%, rgba(11,15,26,.92) 100%)',
    },
    default: { backgroundColor: 'rgba(11,15,26,0.42)' },
  }),
  words: { flex: 1, paddingHorizontal: Space.gutter, gap: 12 },
  title: { color: Night.text, ...web({ textWrap: 'balance' }), textShadowColor: 'rgba(0,0,0,0.35)', textShadowRadius: 18 },
  onPhoto: { color: Night.text, textShadowColor: 'rgba(0,0,0,0.4)', textShadowRadius: 10 },
  kicker: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  host: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 10, minHeight: 40 },
  reasons: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  why: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radius.pill,
    ...web({ backdropFilter: 'blur(12px)' }),
  },
  facts: { gap: 9, paddingHorizontal: 15, paddingVertical: 13, borderRadius: Radius.card },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  actions: { flexDirection: 'row', gap: 10 },
  song: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },

  top: { position: 'absolute', left: 0, right: 0, gap: 12, paddingHorizontal: Space.gutter - 4 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  story: { flexDirection: 'row', gap: 4 },
  storyBar: { flex: 1, height: 3.5, borderRadius: 4, overflow: 'hidden', backgroundColor: Night.lineStrong },
  storyFill: {
    height: '100%',
    borderRadius: 4,
    backgroundColor: Night.text,
    ...web({ backgroundImage: `linear-gradient(90deg, ${Night.coral}, ${Night.indigo}, ${Night.mint})` }),
  },
  sound: { borderRadius: 27, padding: 1 },
  floatingSwitcher: { position: 'absolute', alignSelf: 'center' },

  upNext: { width: 330, gap: 12 },
  nextRow: { flexDirection: 'row', alignItems: 'center', gap: 13, padding: 10, borderRadius: Radius.card },
  nextPicture: { width: 74, height: 74, borderRadius: Radius.tile, overflow: 'hidden', backgroundColor: Color.raised2 },
});

