import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';

import { dataService } from '../Backend/firebase';
import CoverPicker from '../components/CoverPicker';
import EventMediaBackground from '../components/EventMediaBackground';
import EventScheduleField, {
  defaultSchedule,
  toDateKey,
  toTimeKey,
  type EventSchedule,
} from '../components/EventScheduleField';
import Icon from '../components/Icon';
import LocationField, { type LocationValue } from '../components/LocationField';
import MusicPicker from '../components/MusicPicker';
import SongMoment from '../components/SongMoment';
import Button, { IconButton } from '../components/ui/Button';
import { Choice } from '../components/ui/Chip';
import Field from '../components/ui/Field';
import Screen, { Card, Empty, Loading, Section } from '../components/ui/Screen';
import Toggle from '../components/ui/Toggle';
import { web } from '../components/ui/web';
import { Color, Night, Radius, Type } from '../constants/design';
import { showAlert } from '../lib/alert';
import { useAuth } from '../lib/auth';
import { ensureConfirmedEmail } from '../lib/confirmEmail';
import { DEFAULT_MAP_CENTER, DEMO_MODE } from '../lib/config';
import { COVERS, coverUrl, findCover, suggestCover, type CoverCategory } from '../lib/coverLibrary';
import { loadEventDefaults, saveEventDefaults } from '../lib/eventDefaults';
import { invalidateEventFeedCache } from '../lib/eventFeed';
import { combineDateAndTime, formatEventDateTime, getEventStart } from '../lib/eventTime';
import { MIN_CHARGE, formatTotal, parsePrice } from '../lib/money';
import { creditLine } from '../lib/musicLicence';
import { readSong } from '../lib/songShape';
import { isRemoteUri, uploadEventAudio, uploadEventMedia } from '../lib/storage';
import { CATEGORIES, categoryByLabel, suggestTags } from '../lib/taxonomy';
import type { Event, EventMedia, EventMusic } from '../lib/types';

type Draft = {
  title: string;
  type: string;
  description: string;
  outdoors: boolean | null;
  /** How many can come, as typed. 0 is no limit. */
  places: string;
  approve: boolean;
  price: string;
  tags: string[];
  media: EventMedia | null;
  coverId: string;
  music: EventMusic | null;
};

const EMPTY: Draft = {
  title: '',
  type: '',
  description: '',
  outdoors: null,
  places: '0',
  approve: false,
  price: '',
  tags: [],
  media: null,
  coverId: '',
  music: null,
};

type Problems = Partial<Record<'title' | 'type' | 'description' | 'when' | 'where' | 'places' | 'price', string>>;

/** Enough for the feed to know who it is for. */
const TAGS_WANTED = 3;

/**
 * Putting something on, or changing something already up.
 *
 * Asks only what nobody else could answer. The background, the tags and
 * whether it is outdoors are filled in from the rest, and can all be changed.
 */
export default function CreateScreen() {
  const eventId = String(useLocalSearchParams().eventId || '');
  const editing = !!eventId;
  const { user, profile, initializing } = useAuth();

  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [schedule, setSchedule] = useState<EventSchedule>(defaultSchedule);
  const [where, setWhere] = useState<LocationValue>({ label: '' });
  const [original, setOriginal] = useState<Event | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'missing'>(editing ? 'loading' : 'ready');
  const [problems, setProblems] = useState<Problems>({});
  const [saving, setSaving] = useState<string | null>(null);
  const [picking, setPicking] = useState<'cover' | 'song' | null>(null);

  const set = useCallback((changes: Partial<Draft>) => {
    setDraft((current) => ({ ...current, ...changes }));
    setProblems({});
  }, []);

  useEffect(() => {
    if (!initializing && !user) router.replace('/login');
  }, [initializing, user]);

  // A second activity usually looks a lot like the first.
  useEffect(() => {
    if (editing) return;
    loadEventDefaults().then((last) => {
      if (!last) return;
      setDraft((current) => ({
        ...current,
        type: current.type || last.type || '',
        places: current.places === EMPTY.places ? last.maxPeople || EMPTY.places : current.places,
        approve: last.openToAll === false,
      }));
      if (last.location?.label) setWhere((current) => (current.label ? current : last.location!));
      if (last.durationMinutes) setSchedule((current) => ({ ...current, durationMinutes: last.durationMinutes! }));
    });
  }, [editing]);

  useEffect(() => {
    if (!editing || !user) return;
    Promise.all([dataService.getEvent(eventId), dataService.getPlace(eventId)])
      .then(([found, place]) => {
        const event = found as Event | null;
        if (!event || event.createdBy !== user.uid) return setState('missing');
        const start = getEventStart(event);
        setOriginal(event);
        setDraft({
          title: event.title,
          type: event.type ?? '',
          description: event.description ?? '',
          outdoors: event.outdoors ?? null,
          places: String(event.maxAttendees || 0),
          approve: !!event.requiresApproval,
          price: event.cost ? String(event.cost) : '',
          tags: event.tags ?? [],
          media: event.media?.[0] ?? null,
          coverId: COVERS.find((cover) => event.imageUrl?.includes(cover.id))?.id ?? '',
          music: event.music ?? null,
        });
        // Empty if it could not be read: saving the area as the address would
        // send everyone to the wrong place.
        setWhere(place ? { ...place, label: place.location } : { label: '' });
        if (start) {
          setSchedule({ date: toDateKey(start), time: toTimeKey(start), durationMinutes: event.durationMinutes || 120 });
        }
        setState('ready');
      })
      .catch(() => setState('missing'));
  }, [editing, eventId, user]);

  const category = categoryByLabel(draft.type);
  const outdoors = draft.outdoors ?? category?.id === 'outdoor';
  const ideas = useMemo(
    () =>
      suggestTags({ title: draft.title, description: draft.description, type: draft.type, limit: 10 }).filter(
        (tag) => !draft.tags.includes(tag)
      ),
    [draft.title, draft.description, draft.type, draft.tags]
  );

  // Fixed for the life of the form, so the suggested picture stays put while
  // someone types, and two dinners do not get the same one.
  const seed = useRef(Math.random().toString(36).slice(2)).current;
  const cover =
    findCover(draft.coverId) ??
    suggestCover({ categoryId: category?.id ?? 'social', seed: eventId || seed });
  const startsAt = combineDateAndTime(schedule.date, schedule.time);

  const preview = {
    id: 'preview',
    title: draft.title || 'Your activity',
    organizer: { name: '' },
    startsAt: startsAt?.toISOString(),
    imageUrl: coverUrl(cover, 'full'),
    media: draft.media ? [draft.media] : [],
  } as Event;

  if (initializing || state === 'loading') {
    return (
      <Screen back>
        <Loading />
      </Screen>
    );
  }
  if (state === 'missing') {
    return (
      <Screen back>
        <Empty icon="lock" title="You can’t change this one" body="Only its host can, and only while it’s up." />
      </Screen>
    );
  }

  const pickPicture = async () => {
    try {
      const picked = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images', 'videos'],
        allowsMultipleSelection: false,
        quality: 0.9,
      });
      const asset = picked.assets?.[0];
      if (picked.canceled || !asset) return;
      set({
        media: {
          uri: asset.uri,
          type: asset.type === 'video' ? 'video' : 'image',
          width: asset.width,
          height: asset.height,
          durationMs: asset.duration ?? undefined,
        },
      });
    } catch {
      showAlert('Couldn’t open your photos', 'Check that this app is allowed to see them, then try again.');
    }
  };

  const pickSong = async () => {
    try {
      const picked = await DocumentPicker.getDocumentAsync({ type: 'audio/*', copyToCacheDirectory: true });
      const file = picked.assets?.[0];
      if (picked.canceled || !file) return;
      if (file.size && file.size > 15 * 1024 * 1024) {
        return showAlert('That song’s too big', 'Choose one under 15 MB.');
      }
      const { seconds, shape } = await readSong(file.uri);
      set({
        music: {
          title: file.name.replace(/\.[^.]+$/, ''),
          fileName: file.name,
          uri: file.uri,
          startAtSeconds: 0,
          durationSeconds: seconds,
          shape,
        },
      });
    } catch {
      showAlert('Couldn’t read that song', 'Try an MP3 or M4A.');
    }
  };

  const check = (): Problems => {
    const found: Problems = {};
    const places = Number(draft.places);
    const price = parsePrice(draft.price);
    if (!draft.title.trim()) found.title = 'Give it a name.';
    if (!draft.type) found.type = 'Pick the closest one.';
    if (!draft.description.trim()) found.description = 'A line or two about what will happen.';
    if (!startsAt) found.when = 'Pick a day and a time.';
    else if (startsAt.getTime() < Date.now() && startsAt.toISOString() !== getEventStart(original)?.toISOString()) {
      found.when = 'That’s already gone by. Pick a later time.';
    }
    if (!where.label.trim()) found.where = 'Say where to meet.';
    if (places > 0 && places < Number(original?.attendees || 0)) {
      found.places = `${original!.attendees} people already have a place.`;
    }
    if (!price.ok) {
      found.price =
        price.reason === 'too-small'
          ? `The least a card can be charged is ${formatTotal(MIN_CHARGE)}.`
          : 'A number, like 12 or 12.50.';
    }
    return found;
  };

  const submit = async () => {
    const found = check();
    setProblems(found);
    const missing = Object.values(found);
    if (missing.length) {
      return showAlert(missing.length === 1 ? 'One thing first' : `${missing.length} things first`, missing.join('\n'));
    }
    if (!user || !(await ensureConfirmedEmail('host an activity'))) return;

    try {
      let music = draft.music;
      if (music?.uri && !isRemoteUri(music.uri) && !DEMO_MODE) {
        setSaving('Sending your song');
        music = { ...music, uri: await uploadEventAudio(music.uri, music.fileName || 'song') };
      }
      let media = draft.media;
      if (media && !isRemoteUri(media.uri) && !DEMO_MODE) {
        setSaving(media.type === 'video' ? 'Sending your video' : 'Sending your photo');
        [media] = await uploadEventMedia([media]);
      }

      setSaving(editing ? 'Saving' : 'Putting it up');
      const price = parsePrice(draft.price);
      const details = {
        title: draft.title.trim(),
        type: draft.type,
        description: draft.description.trim(),
        place: {
          location: where.label.trim(),
          address: where.address,
          area: where.area,
          latitude: where.latitude,
          longitude: where.longitude,
        },
        outdoors,
        startsAt: startsAt!.toISOString(),
        durationMinutes: schedule.durationMinutes,
        maxAttendees: Number(draft.places),
        requiresApproval: draft.approve,
        cost: price.ok ? price.amount : 0,
        // Topped up from what was written, so nobody has to think in tags for
        // the right people to find it.
        tags: [...draft.tags, ...ideas.slice(0, Math.max(0, TAGS_WANTED - draft.tags.length))],
        music: music ?? undefined,
        media: media ? [media] : [],
        imageUrl: media?.type === 'image' ? media.uri : coverUrl(cover, 'full'),
        organizer: {
          uid: user.uid,
          name: profile?.displayName || user.displayName || 'Someone',
          photoURL: profile?.photoURL ?? null,
        },
      };

      let id = eventId;
      if (editing) await dataService.updateEvent(eventId, details);
      else id = await dataService.createEvent(details);

      invalidateEventFeedCache();
      saveEventDefaults({
        type: draft.type,
        location: where,
        maxPeople: draft.places,
        openToAll: !draft.approve,
        durationMinutes: schedule.durationMinutes,
      });
      router.replace({ pathname: '/activity_detail', params: { eventId: id } });
      showAlert(
        editing ? 'Saved' : 'It’s up',
        editing ? 'Everyone sees the new version.' : 'People can find it now. Send the link to a few who’d like it.'
      );
    } catch (error: any) {
      console.error('Saving the activity failed:', error);
      showAlert(
        editing ? 'That didn’t save' : 'It isn’t up yet',
        `${error?.message || 'Something went wrong.'} Everything you wrote is still here.`
      );
    } finally {
      setSaving(null);
    }
  };

  return (
    <Screen
      title={editing ? 'Change it' : 'Put something on'}
      back={editing}
      nav={editing ? undefined : 'create'}
      footer={editing ? <Button title={saving ?? 'Save changes'} onPress={submit} busy={!!saving} /> : undefined}
    >
      <Section title="What">
        <Field
          value={draft.title}
          onChangeText={(title) => set({ title })}
          placeholder="Sunday walk, supper club, game night"
          accessibilityLabel="Name of the activity"
          maxLength={80}
          error={problems.title}
        />
        <View style={styles.wrap}>
          {CATEGORIES.map((item) => (
            <Choice
              key={item.id}
              label={item.label}
              icon={item.icon}
              selected={draft.type === item.label}
              onPress={() => set({ type: item.label })}
            />
          ))}
        </View>
        {!!problems.type && <Text style={[Type.small, { color: Color.dangerInk }]}>{problems.type}</Text>}
        <Field
          value={draft.description}
          onChangeText={(description) => set({ description })}
          placeholder="What happens, who it’s for, what to bring"
          accessibilityLabel="Description"
          multiline
          maxLength={1200}
          error={problems.description}
        />
      </Section>

      <Section title="When">
        <EventScheduleField
          value={schedule}
          onChange={(next) => {
            setSchedule(next);
            setProblems({});
          }}
        />
        {!!problems.when && <Text style={[Type.small, { color: Color.dangerInk }]}>{problems.when}</Text>}
      </Section>

      <Section title="Where">
        <LocationField
          value={where}
          onChange={(next) => {
            setWhere(next);
            setProblems({});
          }}
          bias={DEFAULT_MAP_CENTER}
          error={problems.where}
        />
        <Row
          title="It’s outdoors"
          body="Then people see the forecast, and it moves up on a clear day"
          control={<Toggle label="It’s outdoors" value={outdoors} onChange={(value) => set({ outdoors: value })} />}
        />
      </Section>

      <Section title="How it looks">
        <View style={styles.preview}>
          <EventMediaBackground event={preview} active style={StyleSheet.absoluteFill} shape="wide" />
          <View style={[StyleSheet.absoluteFill, styles.shade]} />
          <View style={styles.previewWords}>
            {!!category && (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                <Icon name={category.icon} size={15} color={Night[category.hue]} />
                <Text style={[Type.label, { color: Night.text }]}>{category.label}</Text>
              </View>
            )}
            <Text style={[Type.heading, { color: Night.text }]} numberOfLines={2}>
              {preview.title}
            </Text>
            <Text style={[Type.small, { color: Night.text2 }]}>{formatEventDateTime(preview)}</Text>
          </View>
          {!!draft.media && (
            <View style={styles.discard}>
              <IconButton name="close" label="Remove your picture" tone="glass" size={38} onPress={() => set({ media: null })} />
            </View>
          )}
        </View>
        <View style={styles.pair}>
          <Button title="Your own" icon="upload" variant="secondary" grow onPress={pickPicture} />
          <Button
            title="Library"
            icon="image"
            variant="secondary"
            grow
            onPress={() => setPicking('cover')}
          />
        </View>
        <Text style={[Type.small, { color: Color.text3 }]}>
          One photo or a short video. It fills the screen while your activity is up.
        </Text>
      </Section>

      <Section title="How it sounds">
        {draft.music?.uri ? (
          <Card style={{ gap: 14 }}>
            <View style={styles.songHead}>
              <View style={{ flex: 1 }}>
                <Text style={[Type.bodyStrong, { color: Color.text }]} numberOfLines={1}>
                  {draft.music.title}
                </Text>
                <Text style={[Type.small, { color: Color.text2 }]} numberOfLines={2}>
                  {draft.music.attribution || draft.music.artist || 'Your own file'}
                </Text>
              </View>
              <IconButton name="close" label="Remove the song" size={36} onPress={() => set({ music: null })} />
            </View>
            <SongMoment
              uri={draft.music.uri}
              seconds={draft.music.durationSeconds ?? 180}
              shape={draft.music.shape}
              start={draft.music.startAtSeconds ?? 0}
              onChange={(startAtSeconds) => set({ music: { ...draft.music!, startAtSeconds } })}
            />
          </Card>
        ) : (
          <View style={styles.pair}>
            <Button title="Your own" icon="upload" variant="secondary" grow onPress={pickSong} />
            <Button title="Library" icon="music" variant="secondary" grow onPress={() => setPicking('song')} />
          </View>
        )}
        <Text style={[Type.small, { color: Color.text3 }]}>
          Six seconds of it play with your activity. If it’s your own file, make sure you have the rights to it.
        </Text>
      </Section>

      <Section title="Who">
        <View style={styles.pair}>
          <View style={{ flex: 1 }}>
            <Field
              label="Places"
              value={draft.places}
              // Digits only, and typing after the 0 replaces it.
              onChangeText={(typed) => set({ places: typed.replace(/\D/g, '').replace(/^0+(?=\d)/, '') })}
              onBlur={() => !draft.places && set({ places: '0' })}
              selectTextOnFocus
              keyboardType="number-pad"
              maxLength={4}
              hint="0 means no limit"
              error={problems.places}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Field
              label="Price each, in euros"
              value={draft.price}
              onChangeText={(price) => set({ price })}
              placeholder="Free"
              keyboardType="decimal-pad"
              maxLength={8}
              error={problems.price}
            />
          </View>
        </View>
        {!!draft.price.trim() && !problems.price && (
          <Text style={[Type.small, { color: Color.text2 }]}>
            People pay by card to get their place. The Third Space collects it and passes it on to you.
          </Text>
        )}
        <Row
          title="I’ll say who comes"
          body="People ask, and you answer each one"
          control={<Toggle label="I’ll say who comes" value={draft.approve} onChange={(approve) => set({ approve })} />}
        />
      </Section>

      <Section title="Tags">
        <View style={styles.wrap}>
          {draft.tags.map((tag) => (
            <Choice key={tag} label={tag} selected onRemove={() => set({ tags: draft.tags.filter((item) => item !== tag) })} />
          ))}
          {ideas.map((tag) => (
            <Choice key={tag} label={tag} icon="plus" onPress={() => set({ tags: [...draft.tags, tag] })} />
          ))}
        </View>
        <Text style={[Type.small, { color: Color.text3 }]}>
          {ideas.length || draft.tags.length
            ? 'Leave these and the first few are used.'
            : 'Suggestions appear once you’ve picked a kind.'}
        </Text>
      </Section>

      {!editing && <Button title={saving ?? 'Put it up'} icon="check" onPress={submit} busy={!!saving} />}

      <CoverPicker
        visible={picking === 'cover'}
        onClose={() => setPicking(null)}
        selectedId={draft.media ? undefined : cover.id}
        initialCategory={(category?.id as CoverCategory) ?? null}
        onSelect={(chosen) => {
          set({ coverId: chosen.id, media: null });
          setPicking(null);
        }}
      />
      <MusicPicker
        visible={picking === 'song'}
        onClose={() => setPicking(null)}
        onSelect={(track) =>
          set({
            music: {
              title: track.title,
              artist: track.artist,
              uri: track.uri,
              startAtSeconds: track.moment ?? 0,
              durationSeconds: track.durationSeconds,
              shape: track.shape,
              // Copied onto the activity, so the credit outlives any change to
              // the library.
              attribution: creditLine(track) ?? undefined,
            },
          })
        }
      />
    </Screen>
  );
}

function Row({ title, body, control }: { title: string; body: string; control: React.ReactNode }) {
  return (
    <Card style={styles.setting}>
      <View style={{ flex: 1 }}>
        <Text style={[Type.bodyStrong, { color: Color.text }]}>{title}</Text>
        <Text style={[Type.small, { color: Color.text2 }]}>{body}</Text>
      </View>
      {control}
    </Card>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pair: { flexDirection: 'row', gap: 10 },
  setting: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  preview: { height: 220, borderRadius: Radius.card, overflow: 'hidden', backgroundColor: Night.ground },
  shade: {
    backgroundColor: 'rgba(11,15,26,0.28)',
    ...web({ backgroundImage: 'linear-gradient(180deg, rgba(11,15,26,0) 30%, rgba(11,15,26,.8))' }),
  },
  previewWords: { flex: 1, justifyContent: 'flex-end', gap: 4, padding: 16 },
  discard: { position: 'absolute', top: 12, right: 12 },
  songHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
