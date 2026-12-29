import React, { useCallback, useEffect, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import { dataService } from '../Backend/firebase';
import Button from '../components/ui/Button';
import { Tag } from '../components/ui/Chip';
import Screen, { Card, Empty, Loading, Section } from '../components/ui/Screen';
import { Color, Type } from '../constants/design';
import { showAlert } from '../lib/alert';
import { useAuth } from '../lib/auth';
import { formatAgo } from '../lib/eventTime';
import { REPORT_REASONS, type ModerationAction, type ModerationQueue, type ReportedThing } from '../lib/moderation';
import { formatPrice } from '../lib/money';

const reasonLabel = (id: string) => REPORT_REASONS.find((reason) => reason.id === id)?.label ?? id;

/**
 * Reports to answer and refunds to make. The server decides who may see it
 * (MODERATOR_EMAILS); nothing in the app links here, only the morning email.
 */
export default function ModerationScreen() {
  const { user, initializing } = useAuth();
  const [queue, setQueue] = useState<ModerationQueue | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const act = useCallback(async (action: ModerationAction, id?: string) => {
    setBusy(id ?? 'list');
    try {
      setQueue(await dataService.moderate(action, id));
      setError(null);
    } catch (problem: any) {
      const message = problem?.message || 'Something went wrong. Try again.';
      if (action === 'list') setError(message);
      else showAlert('That didn’t work', message);
    } finally {
      setBusy(null);
    }
  }, []);

  useEffect(() => {
    if (user) act('list');
  }, [user, act]);

  if (!initializing && !user) {
    return (
      <Screen back title="Moderation">
        <Empty
          icon="lock"
          title="Sign in first"
          body="This page is only for moderators."
          action={<Button title="Sign in" onPress={() => router.push('/login')} />}
        />
      </Screen>
    );
  }
  if (error) {
    return (
      <Screen back title="Moderation">
        <Empty icon="lock" title="Not open" body={error} action={<Button title="Try again" onPress={() => act('list')} busy={!!busy} />} />
      </Screen>
    );
  }
  if (!queue) {
    return (
      <Screen back title="Moderation">
        <Loading />
      </Screen>
    );
  }

  const ask = (title: string, body: string, label: string, action: ModerationAction, id: string) =>
    showAlert(title, body, [
      { text: 'Cancel', style: 'cancel' },
      { text: label, style: 'destructive', onPress: () => act(action, id) },
    ]);

  const open = (thing: ReportedThing) =>
    thing.targetType === 'event'
      ? router.push({ pathname: '/activity_detail', params: { eventId: thing.targetId } })
      : router.push({ pathname: '/organizer_info', params: { uid: thing.targetId, name: thing.title } });

  const nothing = !queue.reported.length && !queue.refunds.length;

  return (
    <Screen back title="Moderation">
      {nothing && <Empty icon="shield" title="Nothing waiting" body="New reports and refunds turn up here, and in a morning email." />}

      {!!queue.refunds.length && (
        <Section title="Refunds to make" icon="payment" count={queue.refunds.length}>
          {queue.refunds.map((refund) => (
            <Card key={refund.id} style={styles.card}>
              <Text style={[Type.subhead, { color: Color.text }]}>
                {formatPrice(refund.amount)} to {refund.who}
              </Text>
              <Text style={[Type.small, { color: Color.text2 }]}>
                {refund.eventTitle}. {refund.why}.
              </Text>
              <View style={styles.actions}>
                {!!refund.stripeUrl && (
                  <Button title="Open in Stripe" icon="link" size="sm" onPress={() => Linking.openURL(refund.stripeUrl!)} />
                )}
                <Button
                  title="I’ve refunded it"
                  icon="check"
                  size="sm"
                  variant="secondary"
                  busy={busy === refund.id}
                  onPress={() =>
                    ask('Already refunded?', 'This only takes it off the list. The money moves in Stripe, so do that first.', 'It’s done', 'refunded', refund.id)
                  }
                />
              </View>
            </Card>
          ))}
        </Section>
      )}

      {!!queue.reported.length && (
        <Section title="Reported" icon="flag" count={queue.reported.length}>
          {queue.reported.map((thing) => (
            <Card key={`${thing.targetType}-${thing.targetId}`} style={styles.card}>
              <View style={styles.head}>
                <Text style={[Type.subhead, { color: Color.text, flex: 1 }]}>{thing.title}</Text>
                <Tag label={thing.targetType === 'event' ? 'Activity' : 'Person'} small />
              </View>
              {!!thing.detail && <Text style={[Type.small, { color: Color.text2 }]}>{thing.detail}</Text>}
              {thing.reports.map((report, index) => (
                <View key={index} style={styles.report}>
                  <Text style={[Type.smallStrong, { color: Color.text }]}>
                    {reasonLabel(report.reason)}
                    <Text style={[Type.small, { color: Color.text3 }]}>  {formatAgo(report.createdAt)}</Text>
                  </Text>
                  {!!report.details && <Text style={[Type.small, { color: Color.text2 }]}>{report.details}</Text>}
                </View>
              ))}
              <View style={styles.actions}>
                {thing.state !== 'gone' && <Button title="Look at it" icon="eye" size="sm" variant="secondary" onPress={() => open(thing)} />}
                <Button title="Nothing wrong" icon="check" size="sm" variant="secondary" busy={busy === thing.targetId} onPress={() => act('dismiss', thing.targetId)} />
                {thing.targetType === 'event' && thing.state === 'up' && (
                  <Button
                    title="Take it down"
                    icon="ban"
                    size="sm"
                    variant="danger"
                    onPress={() =>
                      ask('Take it down?', 'It disappears everywhere, everyone going is told, and anyone who paid is added to your refunds. You can put it back.', 'Take it down', 'takeDown', thing.targetId)
                    }
                  />
                )}
                {!!thing.ownerUid && thing.state !== 'suspended' && (
                  <Button
                    title={thing.targetType === 'event' ? 'Suspend the host' : 'Suspend them'}
                    icon="lock"
                    size="sm"
                    variant="danger"
                    onPress={() =>
                      ask('Suspend this account?', 'They can’t host, join or write to anyone, and everything they have coming up is taken down. You can let them back.', 'Suspend', 'suspend', thing.ownerUid!)
                    }
                  />
                )}
              </View>
            </Card>
          ))}
        </Section>
      )}

      {!!queue.removed.length && (
        <Section title="Taken down" icon="ban" count={queue.removed.length}>
          {queue.removed.map((event) => (
            <Undo key={event.id} label={event.title} action="Put it back" busy={busy === event.id} onPress={() => act('putBack', event.id)} />
          ))}
        </Section>
      )}

      {!!queue.suspended.length && (
        <Section title="Suspended" icon="lock" count={queue.suspended.length}>
          {queue.suspended.map((person) => (
            <Undo key={person.uid} label={person.name} action="Let them back" busy={busy === person.uid} onPress={() => act('letBack', person.uid)} />
          ))}
        </Section>
      )}
    </Screen>
  );
}

function Undo({ label, action, busy, onPress }: { label: string; action: string; busy: boolean; onPress: () => void }) {
  return (
    <Card style={styles.head}>
      <Text style={[Type.body, { color: Color.text, flex: 1 }]} numberOfLines={2}>
        {label}
      </Text>
      <Button title={action} icon="undo" size="sm" variant="secondary" busy={busy} onPress={onPress} />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  report: { gap: 2, paddingLeft: 12, borderLeftWidth: 3, borderLeftColor: Color.coralLine },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
});
