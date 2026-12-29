import React, { useEffect, useState } from 'react';
import { router } from 'expo-router';

import { dataService } from '../Backend/firebase';
import { useAuth } from '../lib/auth';
import { setBadgeCount } from '../lib/notifications';
import { IconButton } from './ui/Button';

/** The way into notifications, with how many are new. */
export default function NotificationBell() {
  const { user } = useAuth();
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    if (!user) {
      setUnread(0);
      return;
    }
    try {
      return dataService.subscribeToNotifications(
        (items) => {
          const count = items.filter((item) => !item.readAt).length;
          setUnread(count);
          setBadgeCount(count);
        },
        () => setUnread(0)
      );
    } catch {
      // Signed out between the check above and here.
      return undefined;
    }
  }, [user]);

  if (!user) return null;
  return (
    <IconButton name="bell" label="Notifications" badge={unread} onPress={() => router.push('/notifications')} />
  );
}
