import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { dataService, type BlockedPerson } from '../Backend/firebase';
import { Color, Type } from '../constants/design';
import { showAlert } from '../lib/alert';
import { setBlockedUserIds } from '../lib/eventFeed';
import Avatar from './Avatar';
import Button from './ui/Button';
import { Card, Empty, Loading } from './ui/Screen';
import Sheet from './ui/Sheet';

/** Everyone you have blocked, and the way to undo it. */
export default function BlockedPeople({ onClose }: { onClose: () => void }) {
  const [people, setPeople] = useState<BlockedPerson[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    dataService.getBlockedPeople().then(setPeople).catch(() => setFailed(true));
  }, []);

  const unblock = async (person: BlockedPerson) => {
    setBusy(person.uid);
    try {
      await dataService.unblockUser(person.uid);
      const left = (people ?? []).filter(({ uid }) => uid !== person.uid);
      setPeople(left);
      setBlockedUserIds(left.map(({ uid }) => uid));
    } catch {
      showAlert('That didn’t work', 'Try again in a moment.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <Sheet visible title="Blocked people" onClose={onClose}>
      {failed ? (
        <Empty icon="people" title="Couldn’t load this" body="Check your connection and open it again." />
      ) : !people ? (
        <Loading />
      ) : !people.length ? (
        <Empty icon="people" title="Nobody" body="You can block someone from their page, or from an activity they host." />
      ) : (
        <ScrollView contentContainerStyle={styles.list}>
          <Text style={[Type.small, { color: Color.text2 }]}>
            You don’t see or hear from each other. They aren’t told when you unblock them, and a place they lost
            doesn’t come back by itself.
          </Text>
          {people.map((person) => (
            <Card key={person.uid} style={styles.row}>
              <Avatar uid={person.uid} name={person.name} photoURL={person.photoURL} size={46} />
              <Text style={[Type.subhead, { flex: 1, color: Color.text }]} numberOfLines={1}>
                {person.name}
              </Text>
              <View>
                <Button
                  title="Unblock"
                  accessibilityLabel={`Unblock ${person.name}`}
                  variant="secondary"
                  size="sm"
                  busy={busy === person.uid}
                  disabled={!!busy}
                  onPress={() => unblock(person)}
                />
              </View>
            </Card>
          ))}
        </ScrollView>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  list: { gap: 12, paddingBottom: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 },
});
