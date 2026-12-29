import React, { createContext, useContext, useEffect, useState } from 'react';

import { dataService } from '../Backend/firebase';
import { useAuth } from './auth';

/**
 * How many conversations have something new in them.
 *
 * One subscription for the whole app, held here, because the navigation that
 * shows the count is mounted separately on every screen.
 */
const UnreadChats = createContext(0);

export const useUnreadChats = () => useContext(UnreadChats);

export function UnreadChatsProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!user) {
      setCount(0);
      return;
    }

    // Someone you blocked cannot make the tab light up.
    let blocked = new Set<string>();
    dataService
      .getBlockedUserIds()
      .then((ids) => {
        blocked = new Set(ids);
      })
      .catch(() => undefined);

    try {
      return dataService.subscribeToConversations(
        (list) =>
          setCount(list.filter((item) => item.unread && !blocked.has(item.otherUserId)).length),
        () => setCount(0)
      );
    } catch {
      // The session ended between the check above and here.
      return undefined;
    }
  }, [user]);

  return <UnreadChats.Provider value={count}>{children}</UnreadChats.Provider>;
}
