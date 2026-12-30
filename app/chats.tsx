import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { dataService, type ChatMessage, type ConversationSummary } from '../Backend/firebase';
import Avatar from '../components/Avatar';
import { IconButton } from '../components/ui/Button';
import Enter from '../components/ui/Enter';
import Field from '../components/ui/Field';
import Screen, { Empty, Loading } from '../components/ui/Screen';
import { eased, type PressState } from '../components/ui/web';
import { Color, Layout, Radius, Space, Type } from '../constants/design';
import { showAlert } from '../lib/alert';
import { useAuth } from '../lib/auth';
import { formatAgo, formatDay, toDate, toMillis } from '../lib/eventTime';
import { DailyLimitError } from '../lib/limits';

/** Conversations, and the one that is open. */
export default function ChatsScreen() {
  const params = useLocalSearchParams();
  const wantedId = String(params.conversationId || '');
  const otherUserId = String(params.otherUserId || '');
  const { user, initializing } = useAuth();

  const [list, setList] = useState<ConversationSummary[] | null>(null);
  const [blocked, setBlocked] = useState<ReadonlySet<string>>(new Set());
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    if (initializing) return;
    if (!user) return router.replace('/login');
    dataService.getBlockedUserIds().then((ids) => setBlocked(new Set(ids))).catch(() => undefined);
    return dataService.subscribeToConversations(setList, () => setList((current) => current ?? []));
  }, [initializing, user]);

  // Sent here to talk to someone in particular.
  useEffect(() => {
    if (initializing || !user) return;
    if (wantedId) setOpenId(wantedId);
    else if (otherUserId) {
      dataService
        .getOrCreateConversation(otherUserId)
        .then(setOpenId)
        .catch(() =>
          showAlert('Couldn’t open that', 'Confirm your email first if you haven’t. You can do it from your profile.')
        );
    }
  }, [initializing, user, wantedId, otherUserId]);

  const shown = (list ?? []).filter((item) => !blocked.has(item.otherUserId));
  const open = list?.find((item) => item.id === openId);

  if (openId && user) {
    return (
      <Thread
        id={openId}
        conversation={open}
        uid={user.uid}
        onBack={() => {
          setOpenId(null);
          router.setParams({ conversationId: undefined, otherUserId: undefined });
        }}
      />
    );
  }

  return (
    <Screen title="Chats" nav="chats">
      {!list ? (
        <Loading />
      ) : !shown.length ? (
        <Empty
          icon="chat"
          title="No conversations yet"
          body="Write to a host before you go, or to someone you met. Start from their page."
        />
      ) : (
        <View style={{ gap: 4 }}>
          {shown.map((item, index) => (
            <Enter key={item.id} index={index}>
              <Pressable
                onPress={() => setOpenId(item.id)}
                accessibilityRole="button"
                accessibilityLabel={`${item.otherUserName}${item.unread ? ', unread' : ''}. ${item.lastMessage}`}
                style={(state) => [
                  styles.item,
                  eased,
                  (state as PressState).hovered && { backgroundColor: Color.raised },
                  state.pressed && { transform: [{ scale: 0.985 }] },
                ]}
              >
                <Avatar uid={item.otherUserId} name={item.otherUserName} photoURL={item.otherUserPhotoURL} size={54} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
                    <Text style={[Type.subhead, { color: Color.text, flex: 1 }]} numberOfLines={1}>
                      {item.otherUserName}
                    </Text>
                    <Text style={[Type.caption, { color: item.unread ? Color.coralInk : Color.text3 }]}>
                      {formatAgo(item.updatedAt)}
                    </Text>
                  </View>
                  <Text
                    style={[item.unread ? Type.bodyStrong : Type.body, { color: item.unread ? Color.text : Color.text2 }]}
                    numberOfLines={1}
                  >
                    {item.lastMessageSenderId === user?.uid && item.lastMessage ? `You: ${item.lastMessage}` : item.lastMessage || 'Say hello'}
                  </Text>
                </View>
                {item.unread && <View style={styles.dot} />}
              </Pressable>
            </Enter>
          ))}
        </View>
      )}
    </Screen>
  );
}

/** Messages this close together, from one person, are one thought. */
const ONE_BREATH = 4 * 60_000;

function Thread({
  id,
  conversation,
  uid,
  onBack,
}: {
  id: string;
  conversation?: ConversationSummary;
  uid: string;
  onBack: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [messages, setMessages] = useState<ChatMessage[] | null>(null);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const scroller = useRef<FlatList<ChatMessage>>(null);

  useEffect(() => dataService.subscribeToConversationMessages(id, setMessages, () => setMessages([])), [id]);

  // Open counts as read, including whatever arrives while it is.
  useEffect(() => {
    if (conversation?.unread) dataService.markConversationRead(id).catch(() => undefined);
  }, [id, conversation?.unread]);

  // Newest first in the data and upside down on screen, which is what keeps
  // the latest message in view without ever scrolling to it.
  const upsideDown = useMemo(() => [...(messages ?? [])].reverse(), [messages]);
  const name = conversation?.otherUserName ?? '';

  const send = async () => {
    const text = draft.trim();
    if (!text || sending) return;
    setDraft('');
    setSending(true);
    try {
      await dataService.sendMessage(id, text);
    } catch (error) {
      setDraft(text);
      showAlert(
        'That didn’t send',
        error instanceof DailyLimitError ? error.message : 'Your message is still here. Try again.'
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.thread} behavior={Platform.select({ ios: 'padding', default: undefined })}>
      <View style={[styles.head, { paddingTop: insets.top + 14 }]}>
        <IconButton name="back" label="All chats" onPress={onBack} />
        <Pressable
          onPress={() =>
            conversation &&
            router.push({ pathname: '/organizer_info', params: { uid: conversation.otherUserId, name } })
          }
          accessibilityRole="link"
          accessibilityLabel={`${name}’s page`}
          style={styles.who}
        >
          <Avatar uid={conversation?.otherUserId} name={name} photoURL={conversation?.otherUserPhotoURL} size={40} />
          <Text accessibilityRole="header" style={[Type.heading, { color: Color.text, flex: 1 }]} numberOfLines={1}>
            {name}
          </Text>
        </Pressable>
      </View>

      {!messages ? (
        <Loading />
      ) : !messages.length ? (
        <View style={{ flex: 1, justifyContent: 'center' }}>
          <Empty icon="chat" title={name ? `Say hello to ${name.split(' ')[0]}` : 'Say hello'} body="Asking what to bring is always a good start." />
        </View>
      ) : (
        <FlatList
          ref={scroller}
          inverted
          data={upsideDown}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.messages}
          renderItem={({ item, index }) => {
            const mine = item.senderId === uid;
            const older = upsideDown[index + 1];
            const newer = upsideDown[index - 1];
            const at = toMillis(item.createdAt);
            const newDay = !older || toDate(older.createdAt)?.toDateString() !== toDate(item.createdAt)?.toDateString();
            const last = !newer || newer.senderId !== item.senderId || toMillis(newer.createdAt) - at > ONE_BREATH;
            return (
              <View>
                {newDay && <Text style={[Type.caption, styles.day]}>{formatDay(item.createdAt)}</Text>}
                <View style={[styles.bubble, mine ? styles.mine : styles.theirs, last && (mine ? styles.mineLast : styles.theirsLast)]}>
                  <Text selectable style={[Type.body, { color: mine ? Color.onIndigo : Color.text }]}>
                    {item.text}
                  </Text>
                </View>
                {last && (
                  <Text style={[Type.caption, styles.time, { textAlign: mine ? 'right' : 'left' }]}>
                    {toDate(item.createdAt)?.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
                  </Text>
                )}
              </View>
            );
          }}
        />
      )}

      <View style={[styles.write, { paddingBottom: Math.max(insets.bottom, 14) }]}>
        <View style={{ flex: 1 }}>
          <Field
            value={draft}
            onChangeText={setDraft}
            placeholder="Write a message"
            maxLength={2000}
            returnKeyType="send"
            blurOnSubmit={false}
            onSubmitEditing={send}
          />
        </View>
        <IconButton name="send" label="Send" tone="indigo" size={50} onPress={send} disabled={!draft.trim() || sending} />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  item: { flexDirection: 'row', alignItems: 'center', gap: 13, padding: 11, marginHorizontal: -11, borderRadius: Radius.card },
  dot: { width: 11, height: 11, borderRadius: 6, backgroundColor: Color.coral },

  thread: { flex: 1, width: '100%', backgroundColor: Color.ground },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    width: '100%',
    maxWidth: Layout.page,
    alignSelf: 'center',
    paddingHorizontal: Space.gutter,
    paddingBottom: 12,
  },
  who: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 11 },
  messages: {
    width: '100%',
    maxWidth: Layout.page,
    alignSelf: 'center',
    paddingHorizontal: Space.gutter,
    paddingVertical: 12,
  },
  day: { color: Color.text3, textAlign: 'center', marginVertical: 14 },
  bubble: { maxWidth: '80%', marginTop: 3, paddingHorizontal: 15, paddingVertical: 10, borderRadius: 20 },
  mine: { alignSelf: 'flex-end', backgroundColor: Color.indigo },
  theirs: { alignSelf: 'flex-start', backgroundColor: Color.raised, borderWidth: 1, borderColor: Color.line },
  mineLast: { borderBottomRightRadius: 6 },
  theirsLast: { borderBottomLeftRadius: 6 },
  time: { color: Color.text3, marginTop: 4, marginBottom: 8, marginHorizontal: 6 },
  write: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    width: '100%',
    maxWidth: Layout.page,
    alignSelf: 'center',
    paddingTop: 10,
    paddingHorizontal: Space.gutter,
  },
});
