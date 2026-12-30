import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { dataService } from '../Backend/firebase';
import Avatar from '../components/Avatar';
import EventCard from '../components/EventCard';
import Icon from '../components/Icon';
import StampRow from '../components/StampRow';
import Button from '../components/ui/Button';
import Enter from '../components/ui/Enter';
import Mark from '../components/ui/Mark';
import Ring from '../components/ui/Ring';
import Screen, { Empty, Loading } from '../components/ui/Screen';
import { eased, stateOf } from '../components/ui/web';
import { Color, Radius, Type, wash } from '../constants/design';
import { showAlert } from '../lib/alert';
import { useAuth } from '../lib/auth';
import { hasEventEnded } from '../lib/eventTime';
import { usePlaces } from '../lib/places';
import { qualitiesFor, type Quality } from '../lib/ratingQualities';
import { rankEvents } from '../lib/recommend';
import { newlyEarned, type Stamp } from '../lib/stamps';
import { forgetTaste, useTaste } from '../lib/taste';
import { expandInterests } from '../lib/taxonomy';
import type { Attendee, Event } from '../lib/types';
import { useEventFeed } from '../lib/useEventFeed';
import { useTrends } from '../lib/useTrends';

type Person = { uid: string; name: string; photoURL?: string | null; role: 'organizer' | 'attendee' };
type Said = { quality?: Quality; stars?: number };

/** More than this is a form, not a kindness. */
const MOST = 8;

/**
 * After it is over: something good about each person, one at a time.
 *
 * The host is asked about the people who came; everyone else about the host
 * and then each other. Any of them can be passed over.
 */
export default function RatingScreen() {
  const eventId = String(useLocalSearchParams().eventId || '');
  const { user, initializing } = useAuth();
  const { met } = useTaste();
  const [event, setEvent] = useState<Event | null>(null);
  const [people, setPeople] = useState<Person[]>([]);
  const [at, setAt] = useState(0);
  const [said, setSaid] = useState<Record<string, Said>>({});
  const [state, setState] = useState<'loading' | 'asking' | 'saving' | 'done' | { cannot: string }>('loading');
  const [stamps, setStamps] = useState<Stamp[]>([]);

  const load = useCallback(async () => {
    if (!user) return setState({ cannot: 'Sign in to rate the people you met.' });
    const found = (await dataService.getEvent(eventId)) as Event | null;
    if (!found) return setState({ cannot: 'This activity is no longer here.' });
    setEvent(found);
    if (!hasEventEnded(found)) return setState({ cannot: 'You can rate people once it’s over.' });
    if (await dataService.hasRatedEvent(eventId)) return setState({ cannot: 'You’ve already done this one. Thank you.' });

    const came: Attendee[] = await dataService.getEventParticipants(eventId, 'confirmed');
    const hosting = found.createdBy === user.uid;
    if (!hosting && !came.some((person) => person.uid === user.uid)) {
      return setState({ cannot: 'Only people who were there can rate it.' });
    }

    const others: Person[] = came
      .filter((person) => person.uid !== user.uid && person.uid !== found.createdBy)
      // People you already know first: you are likelier to have something to say.
      .sort((a, b) => Number(met.has(b.uid)) - Number(met.has(a.uid)))
      .map((person) => ({ uid: person.uid, name: person.name, photoURL: person.photoURL, role: 'attendee' }));
    const host: Person[] =
      hosting || !found.createdBy
        ? []
        : [{ uid: found.createdBy, name: found.organizer.name, photoURL: found.organizer.photoURL, role: 'organizer' }];
    const list = [...host, ...others].slice(0, MOST);
    if (!list.length) return setState({ cannot: 'There was nobody else there to rate.' });
    setPeople(list);
    setState('asking');
  }, [eventId, user, met]);

  useEffect(() => {
    if (!initializing && state === 'loading') load().catch(() => setState({ cannot: 'That didn’t load. Try again in a moment.' }));
  }, [initializing, load, state]);

  const save = async (final: Record<string, Said>) => {
    const entries = people
      .filter((person) => final[person.uid]?.quality)
      .map((person) => ({
        rateeUid: person.uid,
        rateeRole: person.role,
        qualityId: final[person.uid].quality!.id,
        qualityLabel: final[person.uid].quality!.label,
        stars: final[person.uid].stars ?? 5,
      }));

    setState('saving');
    try {
      await dataService.submitRatings(eventId, entries);
      forgetTaste();
      if (user) setStamps(await stampsFrom(user.uid, eventId).catch(() => []));
      setState('done');
    } catch (error: any) {
      setState('asking');
      showAlert('That didn’t save', error?.message || 'Your answers are still here. Try again.');
    }
  };

  if (typeof state === 'object') {
    return (
      <Screen back title="How was it?">
        <Empty icon="star" title="Nothing to rate here" body={state.cannot} action={<Button title="Go back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/home'))} />} />
      </Screen>
    );
  }
  if (state === 'loading' || state === 'saving' || !event) {
    return (
      <Screen back title="How was it?">
        <Loading label={state === 'saving' ? 'Passing it on' : undefined} />
      </Screen>
    );
  }
  if (state === 'done') return <Afterwards stamps={stamps} justDone={String(event.id)} said={Object.keys(said).length > 0} />;

  const person = people[at];
  const answer = said[person.uid] ?? {};
  const last = at === people.length - 1;
  const first = person.name.split(' ')[0];
  const next = (values: Record<string, Said>) => (last ? save(values) : setAt(at + 1));

  return (
    <Screen
      back={at > 0 ? () => setAt(at - 1) : true}
      title={event.title}
      subtitle={people.length > 1 ? `${at + 1} of ${people.length}` : undefined}
      footer={
        <View style={styles.footer}>
          <Button
            title={last ? 'Finish without' : 'Skip'}
            variant="secondary"
            grow
            onPress={() => {
              const without = { ...said };
              delete without[person.uid];
              setSaid(without);
              next(without);
            }}
          />
          <Button title={last ? 'Done' : 'Next'} grow disabled={!answer.quality} onPress={() => next(said)} />
        </View>
      }
    >
      <Enter key={person.uid} style={{ gap: 22 }}>
        <View style={styles.who}>
          <Ring progress={(at + (answer.quality ? 1 : 0.5)) / people.length} size={112} thickness={5}>
            <Avatar uid={person.uid} name={person.name} photoURL={person.photoURL} size={90} />
          </Ring>
          <Text accessibilityRole="header" style={[Type.title, { color: Color.text, textAlign: 'center' }]}>
            What stood out about {first}?
          </Text>
          <Text style={[Type.body, { color: Color.text2 }]}>{person.role === 'organizer' ? 'Hosted it' : 'Was there too'}</Text>
        </View>

        <View style={styles.qualities}>
          {qualitiesFor(person.role).map((quality) => {
            const on = answer.quality?.id === quality.id;
            const look = wash(quality.hue);
            return (
              <Pressable
                key={quality.id}
                onPress={() => setSaid({ ...said, [person.uid]: { ...answer, quality } })}
                accessibilityRole="radio"
                {...stateOf({ checked: on })}
                accessibilityLabel={quality.label}
                style={({ pressed }) => [
                  styles.quality,
                  eased,
                  on && { borderColor: look.ink, backgroundColor: look.fill },
                  pressed && { transform: [{ scale: 0.97 }] },
                ]}
              >
                <View style={[styles.qualityIcon, { backgroundColor: look.fill }]}>
                  <Icon name={quality.icon} size={22} color={look.ink} />
                </View>
                <Text style={[Type.smallStrong, { color: Color.text, textAlign: 'center' }]}>{quality.label}</Text>
              </Pressable>
            );
          })}
        </View>

        {!!answer.quality && (
          <Enter style={styles.stars}>
            <Text style={[Type.small, { color: Color.text2 }]}>And overall?</Text>
            <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: 6 }}>
              {[1, 2, 3, 4, 5].map((value) => {
                const on = value <= (answer.stars ?? 5);
                return (
                  <Pressable
                    key={value}
                    onPress={() => setSaid({ ...said, [person.uid]: { ...answer, stars: value } })}
                    accessibilityRole="radio"
                    {...stateOf({ checked: value === (answer.stars ?? 5) })}
                    accessibilityLabel={`${value} out of 5`}
                    hitSlop={5}
                    style={{ padding: 3 }}
                  >
                    <Icon name="star" size={30} color={on ? Color.gold : Color.lineStrong} filled={on} />
                  </Pressable>
                );
              })}
            </View>
          </Enter>
        )}
      </Enter>
    </Screen>
  );
}

/** What this one activity completed. */
const stampsFrom = async (uid: string, eventId: string): Promise<Stamp[]> => {
  const [attended, hosted, reputation] = await Promise.all([
    dataService.getAttendedEvents(uid) as Promise<Event[]>,
    dataService.getEvents({ organizerId: uid }) as Promise<Event[]>,
    dataService.getReputation(uid),
  ]);
  const over = hosted.filter((event) => hasEventEnded(event));
  const without = (events: Event[]) => events.filter((event) => String(event.id) !== eventId);
  const ratingCount = reputation.ratingCount;
  return newlyEarned(
    { attended: without(attended), hosted: without(over), ratingCount },
    { attended, hosted: over, ratingCount }
  );
};

/** Thank you, anything earned, and the next thing worth going to. */
function Afterwards({ stamps, justDone, said }: { stamps: Stamp[]; justDone: string; said: boolean }) {
  const { profile } = useAuth();
  const { events } = useEventFeed();
  const { standing } = usePlaces();
  const taste = useTaste();
  const trends = useTrends();

  const open = events.filter((event) => String(event.id) !== justDone && ['open', 'ask'].includes(standing(event)));
  const [pick] = rankEvents(open, {
    interests: expandInterests(profile?.interests || []),
    personality: profile?.personality,
    coords: null,
    now: new Date(),
    affinityTags: taste.affinityTags,
    pastTypes: taste.pastTypes,
    habits: taste.habits,
    trends,
  });

  return (
    <Screen
      footer={<Button title="Back to activities" variant={pick ? 'secondary' : 'primary'} onPress={() => router.replace('/home')} />}
    >
      <Enter style={styles.thanks}>
        <Mark size={88} breathing />
        <Text accessibilityRole="header" style={[Type.hero, { color: Color.text, textAlign: 'center' }]}>
          {said ? 'Passed on' : 'All done'}
        </Text>
        <Text style={[Type.body, { color: Color.text2, textAlign: 'center' }]}>{said ? 'They’ll see it on their profile.' : 'We won’t ask about this one again.'}</Text>
      </Enter>
      {stamps.length > 0 && (
        <Enter index={2} style={{ gap: 12 }}>
          <Text accessibilityRole="header" style={[Type.heading, { color: Color.text }]}>
            {stamps.length === 1 ? 'A new stamp' : `${stamps.length} new stamps`}
          </Text>
          <StampRow stamps={stamps} />
        </Enter>
      )}
      {!!pick && (
        <Enter index={4} style={{ gap: 12 }}>
          <Text accessibilityRole="header" style={[Type.heading, { color: Color.text }]}>
            Next for you
          </Text>
          {!!pick.reasons[0] && <Text style={[Type.body, { color: Color.text2, marginTop: -6 }]}>{pick.reasons[0].text}</Text>}
          <EventCard event={pick.event} />
        </Enter>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  footer: { flexDirection: 'row', gap: 10 },
  who: { alignItems: 'center', gap: 8, paddingTop: 8 },
  qualities: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10 },
  quality: {
    width: '48.4%',
    alignItems: 'center',
    gap: 9,
    paddingVertical: 16,
    paddingHorizontal: 8,
    borderRadius: Radius.card,
    borderWidth: 1.5,
    borderColor: Color.line,
    backgroundColor: Color.raised,
  },
  qualityIcon: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  stars: { alignItems: 'center', gap: 6 },
  thanks: { alignItems: 'center', gap: 10, paddingTop: 34, paddingBottom: 10 },
});
