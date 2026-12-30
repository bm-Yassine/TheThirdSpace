import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { dataService } from '../Backend/firebase';
import EventRow from '../components/EventRow';
import { PersonHeader, Praise } from '../components/PersonSummary';
import ReportDialog from '../components/ReportDialog';
import StampRow from '../components/StampRow';
import Button from '../components/ui/Button';
import { Tag } from '../components/ui/Chip';
import Enter from '../components/ui/Enter';
import Screen, { Empty, Loading, Section } from '../components/ui/Screen';
import { Color, Type } from '../constants/design';
import { showAlert } from '../lib/alert';
import { useAuth } from '../lib/auth';
import { ensureConfirmedEmail } from '../lib/confirmEmail';
import { setBlockedUserIds } from '../lib/eventFeed';
import { useIsBlocked, useIsHidden } from '../lib/useEventFeed';
import { useTaste } from '../lib/taste';
import { categoryByLabel } from '../lib/taxonomy';
import { usePerson } from '../lib/usePerson';

/**
 * Anybody's page: what they have put on, where they have been, and what the
 * people who met them say.
 *
 * For every member, not only hosts. Knowing who will be there is most of what
 * makes a room full of strangers easy to walk into.
 */
export default function PersonScreen() {
  const params = useLocalSearchParams<{ uid?: string; name?: string; organizerUid?: string; organizerName?: string }>();
  // The second pair is what older links and notifications carry.
  const uid = String(params.uid || params.organizerUid || '');
  const { user, initializing } = useAuth();
  const { met } = useTaste();
  const person = usePerson(user ? uid : '');
  const [reporting, setReporting] = useState(false);
  const hidden = useIsHidden(uid);
  const blocked = useIsBlocked(uid);

  if (!initializing && !user) {
    return (
      <Screen back>
        <Empty
          icon="person"
          title="Sign in to see who’s who"
          body="People’s pages are only for other members."
          action={<Button title="Sign in" onPress={() => router.push('/login')} />}
        />
      </Screen>
    );
  }
  if (initializing || person.loading) {
    return (
      <Screen back>
        <Loading />
      </Screen>
    );
  }

  const name = person.profile?.displayName || String(params.name || params.organizerName || 'Someone');
  const first = name.split(' ')[0];
  const you = uid === user?.uid;
  if (hidden || (!person.profile && !person.hosted.length && !person.hosting.length && !person.attended.length)) {
    return (
      <Screen back>
        <Empty icon="person" title="Nobody here" body="This person may have closed their account." />
      </Screen>
    );
  }

  const earned = person.stamps.filter((stamp) => stamp.earned);
  const block = () =>
    showAlert(`Block ${first}?`, 'You won’t see or hear from each other, and they lose any place they have at something you host. They aren’t told why.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Block',
        style: 'destructive',
        onPress: async () => {
          try {
            await dataService.blockUser(uid);
            setBlockedUserIds(await dataService.getBlockedUserIds());
            router.replace('/home');
          } catch {
            showAlert('That didn’t work', 'Try again in a moment.');
          }
        },
      },
    ]);
  const unblock = async () => {
    try {
      await dataService.unblockUser(uid);
      setBlockedUserIds(await dataService.getBlockedUserIds());
    } catch {
      showAlert('That didn’t work', 'Try again in a moment.');
    }
  };

  return (
    <Screen
      back
      footer={
        you || blocked ? undefined : (
          <Button
            title={`Write to ${first}`}
            icon="chat"
            onPress={async () => {
              if (await ensureConfirmedEmail('write to someone')) {
                router.push({ pathname: '/chats', params: { otherUserId: uid } });
              }
            }}
          />
        )
      }
    >
      <Enter style={{ gap: 26 }}>
        <PersonHeader person={person} uid={uid} name={name} photoURL={person.profile?.photoURL} />

        {(met.has(uid) || !!person.profile?.bio || !!person.profile?.interests?.length) && (
          <View style={{ gap: 12 }}>
            {met.has(uid) && !you && <Tag label="You’ve met" icon="people" hue="coral" />}
            {!!person.profile?.bio && <Text style={[Type.body, { color: Color.text2 }]}>{person.profile.bio}</Text>}
            <View style={styles.wrap}>
              {person.profile?.interests?.map((interest) => (
                <Tag key={interest} label={interest} icon={categoryByLabel(interest)?.icon} />
              ))}
            </View>
          </View>
        )}

        <Praise person={person} title={`What people say about ${first}`} />

        {person.hosting.length > 0 && (
          <Section title="Putting on" count={person.hosting.length}>
            {person.hosting.map((event) => (
              <EventRow key={event.id} event={event} status={`${Number(event.attendees || 0)} going`} hue="mint" />
            ))}
          </Section>
        )}
        {earned.length > 0 && (
          <Section title="Stamps" count={earned.length}>
            <StampRow stamps={earned} />
          </Section>
        )}
        {person.attended.length > 0 && (
          <Section title="Been to" count={person.attended.length}>
            {person.attended.slice(0, 20).map((event) => (
              <EventRow key={event.id} event={event} />
            ))}
          </Section>
        )}
        {person.hosted.length > 0 && (
          <Section title="Hosted" count={person.hosted.length}>
            {person.hosted.slice(0, 20).map((event) => (
              <EventRow key={event.id} event={event} status={`${Number(event.attendees || 0)} came`} />
            ))}
          </Section>
        )}
        {!person.attended.length && !person.hosted.length && (
          <Text style={[Type.body, { color: Color.text2, textAlign: 'center' }]}>
            {you ? 'Your history starts with the first one.' : `${first} is new here. Somebody has to be their first hello.`}
          </Text>
        )}

        {!you && (
          <View style={styles.safety}>
            <Button title="Report" icon="flag" variant="quiet" size="sm" onPress={() => setReporting(true)} />
            <Button
              title={blocked ? `Unblock ${first}` : `Block ${first}`}
              icon={blocked ? 'undo' : 'ban'}
              variant="quiet"
              size="sm"
              onPress={blocked ? unblock : block}
            />
          </View>
        )}
      </Enter>
      <ReportDialog visible={reporting} onClose={() => setReporting(false)} targetType="user" targetId={uid} targetLabel={first} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  safety: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap' },
});
