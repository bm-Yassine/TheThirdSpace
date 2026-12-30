import React, { useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { dataService } from '../Backend/firebase';
import Icon, { type IconName } from '../components/Icon';
import Button from '../components/ui/Button';
import Screen, { Card, Empty, Loading } from '../components/ui/Screen';
import { Color, Type } from '../constants/design';
import { showAlert } from '../lib/alert';
import { useAuth } from '../lib/auth';
import { invalidateEventFeedCache } from '../lib/eventFeed';
import { formatEventDate, formatEventTime } from '../lib/eventTime';
import { formatTotal } from '../lib/money';
import { paymentMode, runDemoPayment, startCheckout } from '../lib/payments';
import { usePlaces } from '../lib/places';
import type { Event } from '../lib/types';

/** The last look before Stripe. No card details are ever typed here. */
export default function PaymentScreen() {
  const eventId = String(useLocalSearchParams().eventId || '');
  const { user, initializing } = useAuth();
  const { refresh } = usePlaces();
  const [event, setEvent] = useState<Event | null>(null);
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState(false);
  const mode = paymentMode();

  useEffect(() => {
    if (initializing) return;
    if (!user) return router.replace('/login');
    dataService
      .getEvent(eventId)
      .then((found) => {
        // Made free since they were asked to pay.
        if (found && !(Number((found as any).cost) > 0)) {
          return router.replace({ pathname: '/activity_detail', params: { eventId } });
        }
        setEvent(found as Event | null);
      })
      .finally(() => setLoading(false));
  }, [eventId, initializing, user]);

  // Going back from Stripe can bring this page back exactly as it was left,
  // with its button still busy.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const back = (shown: PageTransitionEvent) => shown.persisted && setPaying(false);
    window.addEventListener('pageshow', back);
    return () => window.removeEventListener('pageshow', back);
  }, []);

  const page = () => router.replace({ pathname: '/activity_detail', params: { eventId } });

  const pay = async () => {
    setPaying(true);
    try {
      if (mode === 'demo') {
        await runDemoPayment(eventId);
        invalidateEventFeedCache();
        await refresh();
        page();
        return;
      }
      const { redirected } = await startCheckout(eventId);
      // In a browser this page is already on its way out.
      if (!redirected) page();
    } catch (error: any) {
      showAlert('Payment didn’t start', error?.message || 'You haven’t been charged. Try again.');
      setPaying(false);
      // Turned away for a reason, such as the last place having gone. The
      // activity's own page says where that leaves them.
      if (error?.status >= 400 && error.status < 500) {
        invalidateEventFeedCache();
        await refresh();
        page();
      }
    }
  };

  if (initializing || loading) {
    return (
      <Screen back title="Your place">
        <Loading />
      </Screen>
    );
  }
  if (!event) {
    return (
      <Screen back title="Your place">
        <Empty icon="ticket" title="This one’s gone" body="It may have been taken down. You haven’t been charged." />
      </Screen>
    );
  }

  const total = formatTotal(event.cost);
  return (
    <Screen
      back
      title="Your place"
      footer={
        <Button
          title={mode === 'demo' ? `Pay ${total} (demo, no money moves)` : `Pay ${total}`}
          icon="lock"
          onPress={pay}
          busy={paying}
          disabled={mode === 'unavailable'}
        />
      }
    >
      <Card style={{ gap: 6 }}>
        <Text style={[Type.heading, { color: Color.text }]}>{event.title}</Text>
        <Text style={[Type.body, { color: Color.text2 }]}>
          {formatEventDate(event)}, {formatEventTime(event)}
        </Text>
        {!!event.location && <Text style={[Type.body, { color: Color.text2 }]}>{event.location}</Text>}
        <View style={styles.total}>
          <Text style={[Type.bodyStrong, { color: Color.text, flex: 1 }]}>One place</Text>
          <Text style={[Type.title, { color: Color.text }]}>{total}</Text>
        </View>
      </Card>

      {mode === 'unavailable' ? (
        <Point icon="warning" text="Paying isn’t available right now. You haven’t been charged." />
      ) : (
        <View style={{ gap: 14 }}>
          <Point icon="shield" text="You pay on Stripe’s own page. Your card details never reach this app." />
          <Point icon="person" text="The Third Space collects the payment and passes it on to the host." />
          <Point icon="undo" text="If the host cancels, you get all of it back within a week." />
        </View>
      )}
    </Screen>
  );
}

function Point({ icon, text }: { icon: IconName; text: string }) {
  return (
    <View style={styles.point}>
      <Icon name={icon} size={20} color={Color.mintInk} />
      <Text style={[Type.body, { flex: 1, color: Color.text2 }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  total: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: Color.line,
  },
  point: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingHorizontal: 4 },
});
