import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { router, useFocusEffect } from 'expo-router';

import { authService, dataService } from '../Backend/firebase';
import BlockedPeople from '../components/BlockedPeople';
import DeleteAccountDialog from '../components/DeleteAccountDialog';
import EventRow from '../components/EventRow';
import Icon from '../components/Icon';
import NotificationBell from '../components/NotificationBell';
import { PersonHeader, Praise } from '../components/PersonSummary';
import StampRow from '../components/StampRow';
import { InterestsField, PersonalityField } from '../components/TasteFields';
import Button, { IconButton } from '../components/ui/Button';
import { Choice, Tag } from '../components/ui/Chip';
import Enter from '../components/ui/Enter';
import Field from '../components/ui/Field';
import Screen, { Card, Empty, Loading, Section } from '../components/ui/Screen';
import Sheet from '../components/ui/Sheet';
import Toggle from '../components/ui/Toggle';
import { Color, Type, type Hue } from '../constants/design';
import { showAlert } from '../lib/alert';
import { useAuth } from '../lib/auth';
import { DEMO_MODE } from '../lib/config';
import { DEFAULT_CHOICES, loadEmailChoices, saveEmailChoices, type EmailChoices } from '../lib/emailChoices';
import { byStartAscending, hasEventEnded } from '../lib/eventTime';
import type { Personality } from '../lib/personality';
import { usePlaces } from '../lib/places';
import { uploadProfilePhoto } from '../lib/storage';
import { categoryByLabel } from '../lib/taxonomy';
import type { Event } from '../lib/types';
import { usePerson } from '../lib/usePerson';

type Tab = 'overview' | 'activity' | 'hosting';

const TABS: { key: Tab; label: string }[] = [
  { key: 'overview', label: 'Overview' },
  { key: 'activity', label: 'Activity' },
  { key: 'hosting', label: 'Hosting' },
];

const STANDING: Record<string, { label: string; hue: Hue }> = {
  in: { label: 'You’re in', hue: 'mint' },
  pay: { label: 'Pay to confirm', hue: 'coral' },
  asked: { label: 'Waiting for the host', hue: 'indigo' },
  waiting: { label: 'On the waitlist', hue: 'indigo' },
  off: { label: 'Cancelled', hue: 'danger' },
};

/** Your own page: your level, what you have been to, what is next. */
export default function ProfileScreen() {
  const { user, profile, initializing, patchProfile, refreshProfile, signOut } = useAuth();
  const { standing, refresh } = usePlaces();
  const person = usePerson(user?.uid ?? '');
  const { reload } = person;

  const [tab, setTab] = useState<Tab>('overview');
  const [upcoming, setUpcoming] = useState<Event[]>([]);
  const [toRate, setToRate] = useState<{ event: Event }[]>([]);
  const [editing, setEditing] = useState(false);
  // Never an empty form over a profile that didn't load: saving it would blank theirs.
  const edit = async () => {
    if (profile || (await refreshProfile())) setEditing(true);
    else showAlert('Your profile didn’t load', 'Check your connection and try again.');
  };
  const [deleting, setDeleting] = useState(false);
  const [seeingBlocked, setSeeingBlocked] = useState(false);
  const [uploading, setUploading] = useState(false);

  const loadMine = useCallback(async () => {
    const [commitments, waiting] = await Promise.all([
      dataService.getUserCommitments().catch(() => []),
      dataService.getEventsAwaitingRating().catch(() => []),
    ]);
    const events = await Promise.all(
      commitments.filter((item) => item.status !== 'declined').map((item) => dataService.getEvent(String(item.eventId)))
    );
    setUpcoming((events.filter((event: any) => event && !hasEventEnded(event)) as Event[]).sort(byStartAscending));
    setToRate(waiting);
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (initializing) return;
      if (!user) return router.replace('/login');
      loadMine();
      refresh();
      reload();
    }, [initializing, user, loadMine, refresh, reload])
  );

  const changePhoto = async () => {
    try {
      const picked = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });
      const uri = picked.assets?.[0]?.uri;
      if (picked.canceled || !uri || !user) return;
      if (DEMO_MODE) return patchProfile({ photoURL: uri });

      setUploading(true);
      const photoURL = await uploadProfilePhoto(uri);
      await dataService.updateUserProfile(user.uid, { photoURL });
      patchProfile({ photoURL });
    } catch (error) {
      console.error('Photo upload failed:', error);
      showAlert('That photo didn’t upload', 'Try a JPEG or PNG under 5 MB.');
    } finally {
      setUploading(false);
    }
  };

  if (initializing || !user || person.loading) {
    return (
      <Screen title="You" nav="profile">
        <Loading />
      </Screen>
    );
  }

  const interests = profile?.interests ?? [];
  return (
    <Screen
      title="You"
      nav="profile"
      actions={<NotificationBell />}
      belowHeader={
        <View accessibilityRole="tablist" style={styles.row}>
          {TABS.map((item) => (
            <Choice key={item.key} as="tab" label={item.label} selected={tab === item.key} onPress={() => setTab(item.key)} />
          ))}
        </View>
      }
    >
      {!DEMO_MODE && !user.emailVerified && <ConfirmEmail email={user.email ?? ''} />}

      {toRate.length > 0 && tab !== 'hosting' && (
        <Card
          style={[styles.row, styles.prompt]}
          label={`Rate ${toRate[0].event.title}`}
          onPress={() =>
            router.push({ pathname: '/post_event_rating', params: { eventId: String(toRate[0].event.id) } })
          }
        >
          <Icon name="star" size={24} color={Color.goldInk} />
          <View style={{ flex: 1 }}>
            <Text style={[Type.subhead, { color: Color.text }]}>How was {toRate[0].event.title}?</Text>
            <Text style={[Type.small, { color: Color.text2 }]}>
              {toRate.length > 1 ? `And ${toRate.length - 1} more to look back on` : 'Say something nice about who was there'}
            </Text>
          </View>
          <Icon name="right" size={16} color={Color.goldInk} />
        </Card>
      )}

      {tab === 'overview' && (
        <Enter key="overview" style={{ gap: 26 }}>
          <PersonHeader
            person={person}
            uid={user.uid}
            name={profile?.displayName || 'You'}
            photoURL={profile?.photoURL}
            yours
            accessory={
              <IconButton name="camera" label="Change your photo" size={36} tone="indigo" onPress={changePhoto} disabled={uploading} />
            }
          />

          <View style={{ gap: 14 }}>
            {!!profile?.bio && <Text style={[Type.body, { color: Color.text2 }]}>{profile.bio}</Text>}
            {interests.length > 0 && (
              <View style={styles.wrap}>
                {interests.map((interest) => (
                  <Tag key={interest} label={interest} icon={categoryByLabel(interest)?.icon} />
                ))}
              </View>
            )}
            <Button title="Edit your profile" icon="edit" variant="secondary" onPress={edit} />
          </View>

          <Praise person={person} title="What people say" />

          <Section title="Stamps" count={person.stamps.filter((stamp) => stamp.earned).length}>
            <StampRow stamps={person.stamps} />
          </Section>

          <EmailSettings uid={user.uid} />

          <View style={{ gap: 4 }}>
            <Button title="Blocked people" variant="quiet" onPress={() => setSeeingBlocked(true)} />
            <Button title="Privacy and terms" variant="quiet" onPress={() => router.push('/legal')} />
            <Button
              title="Sign out"
              icon="leave"
              variant="secondary"
              onPress={() =>
                showAlert('Sign out?', 'Your places are kept.', [
                  { text: 'Stay', style: 'cancel' },
                  {
                    text: 'Sign out',
                    onPress: async () => {
                      await signOut();
                      router.replace('/home');
                    },
                  },
                ])
              }
            />
            <Button title="Delete my account" variant="quiet" onPress={() => setDeleting(true)} />
          </View>
        </Enter>
      )}

      {tab === 'activity' && (
        <Enter key="activity" style={{ gap: 26 }}>
          {upcoming.length === 0 && person.attended.length === 0 ? (
            <Empty
              icon="compass"
              title="Your first one’s out there"
              body="Everything you join shows up here, and stays once you’ve been."
              action={<Button title="See what’s on" onPress={() => router.replace('/home')} />}
            />
          ) : (
            <>
              <Section title="Coming up" count={upcoming.length}>
                {upcoming.length === 0 && (
                  <Text style={[Type.body, { color: Color.text2 }]}>Nothing booked. There’s always something on.</Text>
                )}
                {upcoming.map((event) => {
                  const say = STANDING[standing(event)];
                  return <EventRow key={event.id} event={event} status={say?.label} hue={say?.hue} />;
                })}
              </Section>
              {person.attended.length > 0 && (
                <Section title="Been to" count={person.attended.length}>
                  {person.attended.map((event) => (
                    <EventRow key={event.id} event={event} />
                  ))}
                </Section>
              )}
            </>
          )}
        </Enter>
      )}

      {tab === 'hosting' && (
        <Enter key="hosting" style={{ gap: 26 }}>
          {!person.hosting.length && !person.hosted.length && !person.cancelled.length ? (
            <Empty
              icon="sparkle"
              title="Start something"
              body="A walk, a dinner, a game. It takes a minute to put up, and the right people find it."
              action={<Button title="Create an activity" icon="plus" onPress={() => router.push('/create')} />}
            />
          ) : (
            <>
              {(
                [
                  ['Coming up', person.hosting],
                  ['Hosted', person.hosted],
                  ['Cancelled', person.cancelled],
                ] as const
              )
                .filter(([, events]) => events.length > 0)
                .map(([title, events]) => (
                  <Section key={title} title={title} count={events.length}>
                    {events.map((event) => {
                      const asking = Number(event.pendingCount || 0);
                      const live = title === 'Coming up';
                      return (
                        <EventRow
                          key={event.id}
                          event={event}
                          status={
                            live && asking
                              ? asking === 1 ? '1 person to answer' : `${asking} people to answer`
                              : `${Number(event.attendees || 0)} ${live ? 'going' : 'came'}`
                          }
                          hue={live && asking ? 'coral' : live ? 'mint' : undefined}
                          onPress={() =>
                            router.push({ pathname: '/manage_event', params: { eventId: String(event.id) } })
                          }
                        />
                      );
                    })}
                  </Section>
                ))}
            </>
          )}
        </Enter>
      )}

      {editing && <EditProfile onClose={() => setEditing(false)} />}
      {seeingBlocked && <BlockedPeople onClose={() => setSeeingBlocked(false)} />}
      <DeleteAccountDialog
        visible={deleting}
        onClose={() => setDeleting(false)}
        onDeleted={() => {
          setDeleting(false);
          router.replace('/home');
          showAlert('Your account is gone', 'So is everything in it. You’re welcome back any time.');
        }}
      />
    </Screen>
  );
}

function ConfirmEmail({ email }: { email: string }) {
  const [sent, setSent] = useState(false);
  return (
    <Card style={[styles.row, { borderColor: Color.indigoLine, backgroundColor: Color.indigoWash }]}>
      <Icon name="mail" size={24} color={Color.indigoInk} />
      <View style={{ flex: 1 }}>
        <Text style={[Type.subhead, { color: Color.text }]}>Confirm your email</Text>
        <Text style={[Type.small, { color: Color.text2 }]}>
          {sent ? `Sent to ${email}. Check spam too.` : 'You’ll need to before you can host or write to someone first.'}
        </Text>
      </View>
      {!sent && (
        <Button
          title="Send link"
          size="sm"
          onPress={() =>
            authService
              .sendVerificationEmail()
              .then(() => setSent(true))
              .catch(() => showAlert('That didn’t send', 'Wait a minute, then try again.'))
          }
        />
      )}
    </Card>
  );
}

function EmailSettings({ uid }: { uid: string }) {
  const [choices, setChoices] = useState<EmailChoices>(DEFAULT_CHOICES);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    loadEmailChoices(uid).then(setChoices).catch(() => undefined).finally(() => setReady(true));
  }, [uid]);

  const change = (next: Partial<EmailChoices>) => {
    const before = choices;
    setChoices({ ...choices, ...next });
    saveEmailChoices(uid, next).catch(() => {
      setChoices(before);
      showAlert('That didn’t save', 'Check your connection and try again.');
    });
  };

  const rows: { key: keyof EmailChoices; title: string; body: string }[] = [
    { key: 'reminders', title: 'About your activities', body: 'The morning of, answers from hosts, changes, and new messages' },
    { key: 'weekly', title: 'Three for your weekend', body: 'Every Thursday, picked for you' },
  ];
  return (
    <Section title="Emails" icon="mail">
      <Card style={{ gap: 16 }}>
        {rows.map((row) => (
          <View key={row.key} style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={[Type.bodyStrong, { color: Color.text }]}>{row.title}</Text>
              <Text style={[Type.small, { color: Color.text2 }]}>{row.body}</Text>
            </View>
            <Toggle value={choices[row.key]} onChange={(value) => change({ [row.key]: value })} label={row.title} disabled={!ready} />
          </View>
        ))}
      </Card>
    </Section>
  );
}

function EditProfile({ onClose }: { onClose: () => void }) {
  const { user, profile, patchProfile } = useAuth();
  const [name, setName] = useState(profile?.displayName ?? '');
  const [bio, setBio] = useState(profile?.bio ?? '');
  const [interests, setInterests] = useState<string[]>(profile?.interests ?? []);
  const [personality, setPersonality] = useState<Personality>(profile?.personality ?? {});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Interests typed in before they were a fixed set are kept, not dropped.
  const own = useMemo(() => interests.filter((interest) => !categoryByLabel(interest)), [interests]);

  const save = async () => {
    if (!name.trim()) return setError('People need something to call you.');
    if (!user) return;
    const changes = { displayName: name.trim(), bio: bio.trim(), interests, personality };
    setSaving(true);
    try {
      await dataService.updateUserProfile(user.uid, changes);
      patchProfile(changes);
      onClose();
    } catch {
      showAlert('That didn’t save', 'Check your connection and try again.');
      setSaving(false);
    }
  };

  return (
    <Sheet visible title="Your profile" onClose={onClose} tall>
      <Screen
        embedded
        footer={<Button title="Save" onPress={save} busy={saving} />}
      >
        <Field label="Name" value={name} onChangeText={(value) => { setName(value); setError(null); }} maxLength={50} error={error} />
        <Field
          label="About you"
          value={bio}
          onChangeText={setBio}
          multiline
          maxLength={300}
          placeholder="What you do on a good Saturday"
          hint={`${300 - bio.length} left`}
        />
        <Section title="What you’re into">
          <InterestsField value={interests} onChange={setInterests} />
          {own.length > 0 && (
            <View style={styles.wrap}>
              {own.map((interest) => (
                <Choice
                  key={interest}
                  label={interest}
                  selected
                  onRemove={() => setInterests(interests.filter((item) => item !== interest))}
                />
              ))}
            </View>
          )}
        </Section>
        <Section title="How you like to go out">
          <PersonalityField value={personality} onChange={setPersonality} />
        </Section>
      </Screen>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  prompt: { backgroundColor: Color.goldWash, borderColor: Color.goldLine },
});
