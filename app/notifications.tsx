import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import { dataService } from '../Backend/firebase';
import Icon, { type IconName } from '../components/Icon';
import Enter from '../components/ui/Enter';
import Screen, { Card, Empty, Loading } from '../components/ui/Screen';
import { Color, Type, wash, type Hue } from '../constants/design';
import { useAuth } from '../lib/auth';
import { formatAgo } from '../lib/eventTime';
import type { AppNotification, NotificationKind } from '../lib/notificationCopy';
import { setBadgeCount } from '../lib/notifications';

const LOOK: Record<NotificationKind, { icon: IconName; hue: Hue }> = {
  request_approved: { icon: 'check', hue: 'mint' },
  request_declined: { icon: 'close', hue: 'danger' },
  request_received: { icon: 'person', hue: 'coral' },
  payment_due: { icon: 'payment', hue: 'coral' },
  waitlist_promoted: { icon: 'up', hue: 'mint' },
  event_cancelled: { icon: 'ban', hue: 'danger' },
  event_reopened: { icon: 'undo', hue: 'mint' },
  event_removed: { icon: 'shield', hue: 'danger' },
  event_updated: { icon: 'edit', hue: 'indigo' },
  new_message: { icon: 'chat', hue: 'indigo' },
  event_reminder: { icon: 'clock', hue: 'coral' },
  rating_ready: { icon: 'star', hue: 'gold' },
};

/** Everything that has happened, newest first. Opening this marks it read. */
export default function NotificationsScreen() {
  const { user, initializing } = useAuth();
  const [items, setItems] = useState<AppNotification[] | null>(null);

  useEffect(() => {
    if (initializing) return;
    if (!user) return router.replace('/login');
    return dataService.subscribeToNotifications(setItems, () => setItems([]));
  }, [initializing, user]);

  useEffect(() => {
    const unread = items?.filter((item) => !item.readAt).map((item) => item.id) ?? [];
    if (!unread.length) return;
    // After a beat, so what is new can be seen to be new.
    const timer = setTimeout(() => {
      dataService.markNotificationsRead(unread).catch(() => undefined);
      setBadgeCount(0);
    }, 1200);
    return () => clearTimeout(timer);
  }, [items]);

  return (
    <Screen back title="Notifications">
      {!items ? (
        <Loading />
      ) : !items.length ? (
        <Empty icon="bell" title="All quiet" body="When a host answers, a place opens up or someone writes, it’s here." />
      ) : (
        <View style={{ gap: 10 }}>
          {items.map((item, index) => {
            const look = LOOK[item.kind] ?? { icon: 'bell', hue: 'indigo' };
            const colors = wash(look.hue);
            return (
              <Enter key={item.id} index={index}>
                <Card
                  style={[styles.row, !item.readAt && { borderColor: Color.indigoLine }]}
                  label={`${item.title}. ${item.body}${item.readAt ? '' : '. New'}`}
                  onPress={
                    item.route
                      ? () => router.push({ pathname: item.route as any, params: item.params || {} })
                      : undefined
                  }
                >
                  <View style={[styles.icon, { backgroundColor: colors.fill }]}>
                    <Icon name={look.icon} size={20} color={colors.ink} />
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={[Type.bodyStrong, { color: Color.text }]}>{item.title}</Text>
                    <Text style={[Type.small, { color: Color.text2 }]}>{item.body}</Text>
                    <Text style={[Type.caption, { color: Color.text3 }]}>{formatAgo(item.createdAt)}</Text>
                  </View>
                  {!item.readAt && <View style={styles.dot} />}
                </Card>
              </Enter>
            );
          })}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 13, padding: 14 },
  icon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: Color.coral },
});
