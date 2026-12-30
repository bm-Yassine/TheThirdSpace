import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';

import { dataService } from '../Backend/firebase';
import type { IconName } from '../components/Icon';
import PersonRow from '../components/PersonRow';
import Button, { IconButton } from '../components/ui/Button';
import Field from '../components/ui/Field';
import Ring from '../components/ui/Ring';
import Screen, { Card, Empty, Loading, Section } from '../components/ui/Screen';
import Sheet from '../components/ui/Sheet';
import { Color, Type } from '../constants/design';
import { showAlert } from '../lib/alert';
import { useAuth } from '../lib/auth';
import { invalidateEventFeedCache } from '../lib/eventFeed';
import { formatEventDate, formatEventTime, hasEventEnded } from '../lib/eventTime';
import { formatPrice, formatTotal } from '../lib/money';
import { isAwaitingPayment } from '../lib/participation';
import type { Attendee, Event } from '../lib/types';

type Group = 'asking' | 'paying' | 'going' | 'waiting';

const GROUPS: { key: Group; title: string; icon: IconName }[] = [
  { key: 'asking', title: 'Waiting for your answer', icon: 'person' },
  { key: 'paying', title: 'Still to pay', icon: 'payment' },
  { key: 'going', title: 'Going', icon: 'personCheck' },
  { key: 'waiting', title: 'Waitlist', icon: 'waiting' },
];

const groupOf = (person: Attendee): Group | null => {
  if (isAwaitingPayment(person)) return 'paying';
  if (person.status === 'pending') return 'asking';
  if (person.status === 'confirmed') return 'going';
  return person.status === 'waitlisted' ? 'waiting' : null;
};

/** For the host: who is coming, who wants to, and calling it off. */
export default function ManageScreen() {
  const eventId = String(useLocalSearchParams().eventId || '');
  const { user, initializing } = useAuth();
  const [event, setEvent] = useState<Event | null>(null);
  const [people, setPeople] = useState<Attendee[]>([]);
  const [loading, setLoading] = useState(true);
  const [answering, setAnswering] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setEvent((await dataService.getEvent(eventId)) as Event | null);
    setLoading(false);
  }, [eventId]);

  useFocusEffect(
    useCallback(() => {
      if (!initializing) load();
    }, [initializing, load])
  );

  // Live, so a request made while this is open turns up in it.
  useEffect(() => {
    if (initializing || !user || !eventId) return;
    return dataService.subscribeToEventParticipants(eventId, setPeople, () => setPeople([]));
  }, [eventId, initializing, user]);

  const groups = useMemo(() => {
    const sorted: Record<Group, Attendee[]> = { asking: [], paying: [], going: [], waiting: [] };
    people.forEach((person) => {
      const key = groupOf(person);
      if (key) sorted[key].push(person);
    });
    return sorted;
  }, [people]);

  if (initializing || loading) {
    return (
      <Screen back>
        <Loading />
      </Screen>
    );
  }
  if (!event || event.createdBy !== user?.uid) {
    return (
      <Screen back>
        <Empty icon="lock" title="Only the host can see this" body="If that’s you, sign in with the account you created it from." />
      </Screen>
    );
  }

  const off = event.status === 'cancelled';
  const over = hasEventEnded(event);
  const capacity = Number(event.maxAttendees || 0);
  // What each person really paid, since the price may have changed in between.
  const collected = groups.going
    .filter((person) => person.paymentStatus === 'completed')
    .reduce((sum, person) => sum + Number(person.paidAmount ?? event.cost ?? 0), 0);
  const paid = Number(event.cost || 0) > 0 || collected > 0;

  const answer = async (person: Attendee, say: 'approve' | 'decline') => {
    setAnswering(person.uid);
    try {
      if (say === 'approve') await dataService.approveParticipant(eventId, person.uid);
      else await dataService.declineParticipant(eventId, person.uid);
      invalidateEventFeedCache();
      await load();
    } catch (error: any) {
      showAlert('That didn’t go through', error?.message || 'Try again.');
    } finally {
      setAnswering(null);
    }
  };

  const turnDown = (person: Attendee, group: Group) =>
    showAlert(
      group === 'asking' ? `Turn down ${person.name}?` : `Remove ${person.name}?`,
      group === 'going' && person.paymentStatus === 'completed'
        ? 'They’ve paid, so they’ll get all of it back. The next person on the waitlist takes the place.'
        : group === 'going'
          ? 'They’ll be told, and the next person on the waitlist takes the place.'
          : 'They’ll be told you couldn’t fit them in this time.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: group === 'asking' ? 'Turn down' : 'Remove', style: 'destructive', onPress: () => answer(person, 'decline') },
      ]
    );

  const setOff = async (cancel: boolean) => {
    setBusy(true);
    try {
      const { notified } = cancel
        ? await dataService.cancelEvent(eventId, reason)
        : await dataService.reopenEvent(eventId);
      invalidateEventFeedCache();
      setCancelling(false);
      await load();
      const told = notified === 1 ? 'The person coming has been told.' : `${notified} people have been told.`;
      showAlert(cancel ? 'Cancelled' : 'It’s back on', notified ? told : 'Nobody had joined, so there was nobody to tell.');
    } catch (error: any) {
      showAlert('That didn’t work', error?.message || 'Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      back
      title={event.title}
      subtitle={`${formatEventDate(event)}, ${formatEventTime(event)}`}
      actions={
        !off && !over ? (
          <IconButton
            name="edit"
            label="Edit"
            onPress={() => router.push({ pathname: '/create', params: { eventId } })}
          />
        ) : null
      }
    >
      <Card style={styles.summary}>
        <Ring progress={capacity ? groups.going.length / capacity : groups.going.length ? 1 : 0} size={84}>
          <Text style={[Type.number, { color: Color.text }]}>{groups.going.length}</Text>
        </Ring>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[Type.subhead, { color: Color.text }]}>
            {off ? 'Cancelled' : over ? 'It’s over' : capacity ? `${groups.going.length} of ${capacity} places taken` : 'No limit on places'}
          </Text>
          {paid && (
            <Text style={[Type.small, { color: Color.text2 }]}>
              {formatTotal(collected)} collected so far
            </Text>
          )}
          {!paid && <Text style={[Type.small, { color: Color.text2 }]}>Free to join</Text>}
        </View>
      </Card>

      {off && (
        <Button title="Put it back on" icon="undo" onPress={() => setOff(false)} busy={busy} />
      )}
      {over && !off && groups.going.length > 0 && (
        <Button
          title="Rate the people who came"
          icon="star"
          onPress={() => router.push({ pathname: '/post_event_rating', params: { eventId } })}
        />
      )}

      {people.length === 0 && !off && (
        <Empty
          icon="people"
          title="Nobody yet"
          body="Send the link to a few people who’d like it. The first names make the next ones easier."
          action={
            <Button
              title="Open its page"
              onPress={() => router.push({ pathname: '/activity_detail', params: { eventId } })}
            />
          }
        />
      )}

      {GROUPS.filter(({ key }) => groups[key].length > 0).map(({ key, title, icon }) => (
        <Section key={key} title={title} icon={icon} count={groups[key].length}>
          {groups[key].map((person) => (
            <PersonRow
              key={person.uid}
              uid={person.uid}
              name={person.name}
              photoURL={person.photoURL}
              detail={paid && key === 'going' ? (person.paymentStatus === 'completed' ? `Paid ${formatPrice(person.paidAmount ?? event.cost)}` : 'Joined while it was free') : undefined}
              actions={
                <>
                  <IconButton
                    name="chat"
                    label={`Write to ${person.name}`}
                    size={38}
                    onPress={() => router.push({ pathname: '/chats', params: { otherUserId: person.uid } })}
                  />
                  {!off && !over && key === 'asking' && (
                    <IconButton
                      name="check"
                      label={`Let ${person.name} in`}
                      size={38}
                      tone="mint"
                      disabled={answering === person.uid}
                      onPress={() => answer(person, 'approve')}
                    />
                  )}
                  {!off && !over && (
                    <IconButton
                      name="close"
                      label={key === 'asking' ? `Turn down ${person.name}` : `Remove ${person.name}`}
                      size={38}
                      tone="danger"
                      disabled={answering === person.uid}
                      onPress={() => turnDown(person, key)}
                    />
                  )}
                </>
              }
            />
          ))}
        </Section>
      ))}

      {!off && !over && (
        <Button title="Cancel this activity" icon="ban" variant="quiet" onPress={() => setCancelling(true)} />
      )}

      <Sheet visible={cancelling} title="Cancel this activity?" onClose={() => setCancelling(false)}>
        <Text style={[Type.body, { color: Color.text2 }]}>
          It disappears from the feed and everyone with a place, or waiting for one, is told. You can put it back on later.
          {paid && groups.going.length > 0 ? ' People who paid get their money back in full.' : ''}
        </Text>
        <Field
          label="Tell them why (optional)"
          value={reason}
          onChangeText={setReason}
          placeholder="The oven died"
          maxLength={300}
          multiline
        />
        <Button title="Cancel it" variant="danger" icon="ban" onPress={() => setOff(true)} busy={busy} />
        <Button title="Keep it on" variant="quiet" onPress={() => setCancelling(false)} disabled={busy} />
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  summary: { flexDirection: 'row', alignItems: 'center', gap: 18 },
});
