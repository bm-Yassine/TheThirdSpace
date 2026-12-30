import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { dataService } from '../Backend/firebase';
import AttendeeStrip from '../components/AttendeeStrip';
import EventMediaBackground from '../components/EventMediaBackground';
import Icon, { type IconName } from '../components/Icon';
import PageTitle from '../components/PageTitle';
import PersonRow from '../components/PersonRow';
import ReportDialog from '../components/ReportDialog';
import Button, { IconButton } from '../components/ui/Button';
import { Tag } from '../components/ui/Chip';
import Enter from '../components/ui/Enter';
import { Card, Empty, Loading, Section } from '../components/ui/Screen';
import { web } from '../components/ui/web';
import { Color, Layout, Night, Radius, Space, Type, wash, type Hue } from '../constants/design';
import { showAlert } from '../lib/alert';
import { useAuth } from '../lib/auth';
import { createClipPlayer, type ClipPlayer } from '../lib/clipPlayer';
import { ensureConfirmedEmail } from '../lib/confirmEmail';
import { invalidateEventFeedCache, setBlockedUserIds } from '../lib/eventFeed';
import { formatEventDate, formatEventTimeRange, formatRelativeToNow, hasEventEnded } from '../lib/eventTime';
import { distanceToEvent, formatDistance, hasCoords } from '../lib/geo';
import type { ExactPlace } from '../lib/place';
import { formatPrice } from '../lib/money';
import { confirmCheckout } from '../lib/payments';
import { joinLabel, usePlaces, type Standing } from '../lib/places';
import { shareEvent } from '../lib/share';
import { categoryByLabel } from '../lib/taxonomy';
import type { Event } from '../lib/types';
import { useIsHidden } from '../lib/useEventFeed';
import { useForecasts } from '../lib/useForecasts';
import { useNearby } from '../lib/useNearby';
import { isOutdoors } from '../lib/weather';

/** Everything about one activity. Open to anyone; joining takes an account. */
export default function ActivityScreen() {
  const params = useLocalSearchParams<{ eventId?: string; payment?: string; session_id?: string }>();
  const eventId = String(params.eventId || '');
  const { user, initializing } = useAuth();
  const { standing, placeAt, join, leave, isSaved, toggleSaved, busyId, refresh } = usePlaces();
  const insets = useSafeAreaInsets();
  const nearby = useNearby();

  const [event, setEvent] = useState<Event | null>(null);
  const [place, setPlace] = useState<ExactPlace | null>(null);
  const [loading, setLoading] = useState(true);
  const [settling, setSettling] = useState(false);
  const [rated, setRated] = useState(true);
  const [reporting, setReporting] = useState(false);

  const load = useCallback(async () => {
    const found = eventId ? ((await dataService.getEvent(eventId)) as Event | null) : null;
    setEvent(found);
    setLoading(false);
    if (user && found) dataService.hasRatedEvent(eventId).then(setRated).catch(() => undefined);
  }, [eventId, user]);

  // On every return: a payment, an approval or an edit may have happened.
  useFocusEffect(
    useCallback(() => {
      if (initializing) return;
      load();
      refresh();
    }, [initializing, load, refresh])
  );

  // Back from Stripe. Its own message to the server is what counts, but asking
  // as well closes the gap of a second or two before that arrives.
  const { payment, session_id: sessionId } = params;
  useEffect(() => {
    if (!user || payment !== 'success' || !sessionId) return;
    setSettling(true);
    confirmCheckout(sessionId)
      .then(async ({ paid, goingBack }) => {
        invalidateEventFeedCache();
        await Promise.all([load(), refresh()]);
        if (!paid) return showAlert('Not paid yet', 'You haven’t been charged, and your place isn’t confirmed. You can pay from here whenever you’re ready.');
        if (goingBack === 'twice') return showAlert('You’d already paid', 'You have your place, and this second payment goes back to you.');
        if (goingBack) return showAlert('You’re not in this time', 'The place was gone by the time you paid. You’ll get back everything you paid.');
        showAlert('You’re in', 'Payment received. Your receipt comes by email.');
      })
      .catch(() => showAlert('Still checking', 'Your payment is being confirmed. This page will catch up in a minute.'))
      .finally(() => {
        setSettling(false);
        // So that reloading the page does not do this again.
        router.setParams({ payment: undefined, session_id: undefined });
      });
  }, [user, payment, sessionId, load, refresh]);

  // The address, once there is a place to go with it.
  const mayKnow = !!user && (event?.createdBy === user.uid || placeAt(eventId)?.status === 'confirmed');
  useEffect(() => {
    if (!mayKnow) return setPlace(null);
    let active = true;
    dataService.getPlace(eventId).then((found) => active && setPlace(found));
    return () => {
      active = false;
    };
  }, [mayKnow, eventId, event]);

  const hidden = useIsHidden(event?.createdBy ?? '');
  const events = useMemo(() => (event ? [event] : []), [event]);
  const { weatherFor: weather } = useForecasts(events);

  if (initializing || loading || settling) {
    return (
      <View role="main" style={styles.wait}>
        <Loading label={settling ? 'Confirming your payment' : undefined} />
      </View>
    );
  }
  if (!event || event.status === 'removed' || (hidden && !hasEventEnded(event))) {
    return (
      <View role="main" style={styles.wait}>
        <Empty
          icon="compass"
          title="This one’s gone"
          body="It may have been taken down, or the link may be wrong."
          action={<Button title="See what’s on" onPress={() => router.replace('/home')} />}
        />
      </View>
    );
  }

  const state = standing(event);
  const host = state === 'hosting';
  const category = categoryByLabel(event.type);
  const hostUid = event.createdBy || event.organizer.uid || '';
  const capacity = Number(event.maxAttendees || 0);
  const going = Number(event.attendees || 0);
  const left = capacity ? Math.max(0, capacity - going) : null;
  const distance = distanceToEvent(nearby.coords, place ?? event);
  const sky = weather(event);
  const here = ['in', 'asked', 'pay', 'waiting'].includes(state);

  const message = async () => {
    if (!user) return join(event);
    if (await ensureConfirmedEmail('write to someone')) {
      router.push({ pathname: '/chats', params: { otherUserId: hostUid } });
    }
  };

  const block = () =>
    showAlert(`Block ${event.organizer.name}?`, 'You won’t see or hear from each other, and they lose any place they have at something you host. They aren’t told why.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Block',
        style: 'destructive',
        onPress: async () => {
          try {
            await dataService.blockUser(hostUid);
            setBlockedUserIds(await dataService.getBlockedUserIds());
            router.replace('/home');
          } catch {
            showAlert('That didn’t work', 'Try again in a moment.');
          }
        },
      },
    ]);

  return (
    <View role="main" style={styles.screen}>
      <PageTitle>{event.title}</PageTitle>
      <ScrollView contentContainerStyle={{ paddingBottom: 130 + insets.bottom }}>
        <View style={styles.hero}>
          <EventMediaBackground event={event} active style={StyleSheet.absoluteFill} />
          <View style={[StyleSheet.absoluteFill, styles.shade]} />
          <View style={[styles.heroTop, { paddingTop: insets.top + 14 }]}>
            <IconButton
              name="back"
              label="Go back"
              tone="glass"
              onPress={() => (router.canGoBack() ? router.back() : router.replace('/home'))}
            />
            <View style={{ flex: 1 }} />
            <IconButton
              name="share"
              label="Share"
              tone="glass"
              onPress={async () => {
                const outcome = await shareEvent(event);
                if (outcome === 'copied') showAlert('Link copied', 'Paste it to whoever should come.');
                if (outcome === 'failed') showAlert('That didn’t copy', 'Copy the address from your browser instead.');
              }}
            />
            <IconButton
              name="heart"
              label={isSaved(event.id) ? 'Remove from saved' : 'Save'}
              tone="glass"
              filled={isSaved(event.id)}
              color={isSaved(event.id) ? Night.coral : Night.text}
              onPress={() => toggleSaved(event)}
            />
          </View>
          <View style={styles.heroWords}>
            {!!category && (
              <View style={styles.kicker}>
                <Icon name={category.icon} size={16} color={Night[category.hue]} />
                <Text style={[Type.label, { color: Night.text }]}>{category.label}</Text>
              </View>
            )}
            <Text accessibilityRole="header" style={[Type.hero, { color: Night.text }, web({ textWrap: 'balance' })]}>
              {event.title}
            </Text>
          </View>
        </View>

        <Enter style={styles.column}>
          <Banner event={event} state={state} rated={rated} />

          <Card style={{ gap: 14 }}>
            <Fact
              icon="calendar"
              title={formatEventDate(event)}
              body={`${formatEventTimeRange(event)}${event.timeFlexible ? ', the start is flexible' : ''}`}
              aside={formatRelativeToNow(event)}
            />
            <Fact
              icon="pin"
              title={place?.location || event.location || 'You’ll see where once you have a place'}
              body={[
                place?.address,
                [distance !== null && `${formatDistance(distance)} from you`, isOutdoors(event) && 'outdoors']
                  .filter(Boolean)
                  .join(', '),
                !place && !!event.location && !mayKnow && 'You get the address with your place',
                !place && mayKnow && 'The address didn’t load. Open this page again to see it.',
              ]
                .filter(Boolean)
                .map((line) => String(line).charAt(0).toUpperCase() + String(line).slice(1))
                .join('\n')}
              onPress={place && hasCoords(place) ? () => openMap(place.latitude!, place.longitude!) : undefined}
            />
            {!!sky && (
              <Fact
                icon={sky.sky === 'rain' ? 'rain' : sky.sky === 'clear' ? 'sun' : 'cloud'}
                title={{ rain: 'Rain likely', clear: 'Clear sky', cloudy: 'Cloudy' }[sky.sky]}
                body={`${sky.temperature}° when it starts`}
              />
            )}
            <Fact
              icon="people"
              title={capacity ? `${going} of ${capacity} going` : going ? `${going} going` : 'Nobody yet. Be the first.'}
              body={
                left === 0
                  ? 'It’s full, but there’s a waitlist'
                  : left !== null && left <= 5
                    ? left === 1 ? 'Last place' : `${left} places left`
                    : event.requiresApproval ? 'The host approves who comes' : undefined
              }
            />
            <Fact icon="ticket" title={formatPrice(event.cost)} body={Number(event.cost) > 0 ? 'Per person, paid by card' : undefined} />
          </Card>

          {!!event.description && (
            <Section title="What it is">
              <Text style={[Type.body, { color: Color.text2 }]}>{event.description}</Text>
              {!!event.tags?.length && (
                <View style={styles.tags}>
                  {event.tags.map((tag) => (
                    <Tag key={tag} label={tag} />
                  ))}
                </View>
              )}
            </Section>
          )}

          {!!event.music?.uri && <Song event={event} />}

          <Section title="Hosted by">
            <PersonRow
              uid={hostUid}
              name={event.organizer.name}
              photoURL={event.organizer.photoURL}
              detail={host ? 'That’s you' : 'See what they’ve done'}
              actions={
                host ? null : <IconButton name="chat" label={`Write to ${event.organizer.name}`} onPress={message} />
              }
            />
          </Section>

          {going > 0 && !!user && (
            <Section title="Who’s going">
              <AttendeeStrip eventId={String(event.id)} version={state} />
            </Section>
          )}

          {!host && !!user && (
            <View style={styles.safety}>
              <Button title="Report" icon="flag" variant="quiet" size="sm" onPress={() => setReporting(true)} />
              <Button title={`Block ${event.organizer.name.split(' ')[0]}`} icon="ban" variant="quiet" size="sm" onPress={block} />
            </View>
          )}
        </Enter>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 14) }]}>
        <View style={styles.footerInside}>
          {here && (
            <Button
              title={state === 'in' ? 'Give up my place' : 'Withdraw'}
              variant="secondary"
              grow
              onPress={async () => {
                if (await leave(event)) load();
              }}
            />
          )}
          {state === 'in' ? (
            <Button title="Write to the host" icon="chat" grow onPress={message} />
          ) : state === 'over' ? (
            <Button title="See what’s on next" grow onPress={() => router.replace('/home')} />
          ) : state === 'off' ? (
            <Button title="Find something else" grow onPress={() => router.replace('/home')} />
          ) : ['asked', 'waiting'].includes(state) ? null : (
            <Button
              title={host ? 'Manage who’s coming' : joinLabel(event, state)}
              icon={host ? 'people' : undefined}
              grow
              busy={busyId === String(event.id)}
              onPress={async () => {
                await join(event);
                load();
              }}
            />
          )}
        </View>
      </View>

      <ReportDialog
        visible={reporting}
        onClose={() => setReporting(false)}
        targetType="event"
        targetId={String(event.id)}
        targetLabel={event.title}
      />
    </View>
  );
}

const openMap = (latitude: number, longitude: number) => {
  Linking.openURL(`https://www.openstreetmap.org/directions?to=${latitude}%2C${longitude}`);
};

/** Where you stand, in a sentence, when there is something to say. */
function Banner({
  event,
  state,
  rated,
}: {
  event: Event;
  state: Standing;
  rated: boolean;
}) {
  const { placeAt } = usePlaces();
  const { user } = useAuth();
  const place = placeAt(event.id);
  const pending = Number(event.pendingCount || 0);

  const say: { hue: Hue; icon: IconName; title: string; body?: string; action?: React.ReactNode } | null =
    state === 'off'
      ? {
          hue: 'danger',
          icon: 'ban',
          title: 'Cancelled',
          body: (event as any).cancellationReason || 'The host had to call this one off.',
        }
      : state === 'in'
        ? { hue: 'mint', icon: 'check', title: 'You’re in', body: 'Your place is confirmed. See you there.' }
        : state === 'pay'
          ? {
              hue: 'coral',
              icon: 'payment',
              title: 'Your place is waiting',
              body: `Pay ${formatPrice(event.cost)} to confirm it. It isn’t held until you do.`,
            }
          : state === 'asked'
            ? { hue: 'indigo', icon: 'waiting', title: 'You’ve asked to join', body: 'You’ll hear as soon as the host decides.' }
            : state === 'waiting'
              ? { hue: 'indigo', icon: 'waiting', title: 'You’re on the waitlist', body: 'If a place opens up, it goes to whoever has waited longest.' }
              : state === 'hosting' && pending > 0
                ? {
                    hue: 'coral',
                    icon: 'person',
                    title: pending === 1 ? 'Someone wants to come' : `${pending} people want to come`,
                    body: 'They’re waiting to hear from you.',
                  }
                : state === 'over' && place?.status === 'confirmed' && !rated && !!user
                  ? {
                      hue: 'gold',
                      icon: 'star',
                      title: 'How was it?',
                      body: 'Say something nice about the people who were there.',
                      action: (
                        <Button
                          title="Rate it"
                          size="sm"
                          onPress={() => router.push({ pathname: '/post_event_rating', params: { eventId: String(event.id) } })}
                        />
                      ),
                    }
                  : state === 'over'
                    ? { hue: 'indigo', icon: 'history', title: 'This one’s over', body: place ? 'You were there.' : undefined }
                    : null;

  if (!say) return null;
  const look = wash(say.hue);
  return (
    <View style={[styles.banner, { backgroundColor: look.fill, borderColor: look.border }]}>
      <Icon name={say.icon} size={22} color={look.ink} />
      <View style={{ flex: 1 }}>
        <Text style={[Type.subhead, { color: look.ink }]}>{say.title}</Text>
        {!!say.body && <Text style={[Type.small, { color: Color.text2 }]}>{say.body}</Text>}
      </View>
      {say.action}
    </View>
  );
}

function Fact({
  icon,
  title,
  body,
  aside,
  onPress,
}: {
  icon: IconName;
  title: string;
  body?: string;
  aside?: string;
  onPress?: () => void;
}) {
  const inside = (
    <>
      <View style={styles.factIcon}>
        <Icon name={icon} size={18} color={Color.indigoInk} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[Type.bodyStrong, { color: Color.text }]}>{title}</Text>
        {!!body && <Text style={[Type.small, { color: Color.text2 }]}>{body}</Text>}
      </View>
      {!!aside && <Tag label={aside} hue="coral" small />}
      {!!onPress && <Icon name="right" size={16} color={Color.text3} />}
    </>
  );
  return onPress ? (
    <Pressable onPress={onPress} accessibilityRole="link" accessibilityLabel={`Directions to ${title}`} style={styles.fact}>
      {inside}
    </Pressable>
  ) : (
    <View style={styles.fact}>{inside}</View>
  );
}

/** The activity's song: the same six seconds the feed plays, with its credit. */
function Song({ event }: { event: Event }) {
  const player = useRef<ClipPlayer | null>(null);
  const [playing, setPlaying] = useState(false);
  const music = event.music!;

  useFocusEffect(
    useCallback(() => {
      player.current = createClipPlayer();
      return () => {
        player.current?.dispose();
        setPlaying(false);
      };
    }, [])
  );

  const toggle = () => {
    if (playing) player.current?.stop();
    else {
      player.current?.unlock();
      player.current?.play({ uri: music.uri!, start: music.startAtSeconds ?? 0 });
    }
    setPlaying(!playing);
  };

  return (
    <Card style={styles.song}>
      <IconButton name={playing ? 'pause' : 'play'} label={playing ? 'Stop the song' : 'Play the song'} tone="indigo" onPress={toggle} />
      <View style={{ flex: 1 }}>
        <Text style={[Type.bodyStrong, { color: Color.text }]} numberOfLines={1}>
          {music.title}
        </Text>
        <Text style={[Type.small, { color: Color.text2 }]} numberOfLines={2}>
          {music.attribution || music.artist || 'Picked by the host'}
        </Text>
      </View>
      <Icon name="music" size={18} color={Color.text3} />
    </Card>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Color.ground },
  wait: { flex: 1, justifyContent: 'center', backgroundColor: Color.ground },
  hero: { height: 380, width: '100%', maxWidth: 1000, alignSelf: 'center', overflow: 'hidden', backgroundColor: Night.ground },
  shade: {
    backgroundColor: 'rgba(11,15,26,0.3)',
    ...web({ backgroundImage: 'linear-gradient(180deg, rgba(11,15,26,.5), rgba(11,15,26,0) 34%, rgba(11,15,26,.82))' }),
  },
  heroTop: { flexDirection: 'row', gap: 9, paddingHorizontal: Space.gutter },
  heroWords: { position: 'absolute', left: 0, right: 0, bottom: 40, gap: 7, width: '100%', maxWidth: Layout.page, marginHorizontal: 'auto', paddingHorizontal: Space.gutter },
  kicker: { flexDirection: 'row', alignItems: 'center', gap: 7 },

  column: {
    width: '100%',
    maxWidth: Layout.page,
    alignSelf: 'center',
    marginTop: -22,
    paddingTop: 22,
    paddingHorizontal: Space.gutter,
    gap: Space.xl,
    borderTopLeftRadius: Radius.sheet,
    borderTopRightRadius: Radius.sheet,
    backgroundColor: Color.ground,
  },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 13, padding: 15, borderRadius: Radius.card, borderWidth: 1 },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  factIcon: {
    width: 40,
    height: 40,
    borderRadius: Radius.tile,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Color.indigoWash,
  },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  song: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  safety: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap' },

  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: 12,
    paddingHorizontal: Space.gutter,
    borderTopWidth: 1,
    borderTopColor: Color.line,
    backgroundColor: Color.ground,
  },
  footerInside: { flexDirection: 'row', gap: 10, width: '100%', maxWidth: Layout.page - Space.gutter * 2, alignSelf: 'center' },
});
