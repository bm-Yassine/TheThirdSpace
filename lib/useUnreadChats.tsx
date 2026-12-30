import React, { createContext, useContext, useEffect, useState } from 'react';

import { dataService, type ConversationSummary } from '../Backend/firebase';
import { useAuth } from './auth';
import { isBlocked, onHostsHidden } from './eventFeed';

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

    // Someone you blocked cannot make the tab light up, until you unblock them.
    let list: ConversationSummary[] = [];
    const recount = () => setCount(list.filter((item) => item.unread && !isBlocked(item.otherUserId)).length);

    try {
      const stopReading = dataService.subscribeToConversations(
        (next) => {
          list = next;
          recount();
        },
        () => setCount(0)
      );
      const stopWatching = onHostsHidden(recount);
      return () => {
        stopReading();
        stopWatching();
      };
    } catch {
      // The session ended between the check above and here.
      return undefined;
    }
  }, [user]);

  return <UnreadChats.Provider value={count}>{children}</UnreadChats.Provider>;
}
