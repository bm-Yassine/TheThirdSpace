import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Color, Type } from '../constants/design';
import { createClipPlayer, type ClipPlayer } from '../lib/clipPlayer';
import { loadLibrary } from '../lib/musicLibrary';
import { availableMoods, byMood, creditLine, searchTracks, type LibraryTrack } from '../lib/musicLicence';
import Button, { IconButton } from './ui/Button';
import { Choice } from './ui/Chip';
import Field from './ui/Field';
import { Loading } from './ui/Screen';
import Sheet from './ui/Sheet';

/**
 * Picking a song from the licence-clear library.
 *
 * Listening plays the same six seconds the feed would. A CC BY track shows its
 * credit here, because the credit goes wherever the track does.
 */
export default function MusicPicker({
  visible,
  onClose,
  onSelect,
}: {
  visible: boolean;
  onClose: () => void;
  onSelect: (track: LibraryTrack) => void;
}) {
  const [tracks, setTracks] = useState<LibraryTrack[] | null>(null);
  const [mood, setMood] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [playingId, setPlayingId] = useState<string | null>(null);
  const player = useRef<ClipPlayer | null>(null);

  useEffect(() => {
    if (visible) loadLibrary().then(setTracks);
  }, [visible]);

  // Nothing may keep playing behind a closed sheet.
  useEffect(() => {
    if (!visible) return;
    player.current = createClipPlayer();
    return () => {
      player.current?.dispose();
      setPlayingId(null);
    };
  }, [visible]);

  const listen = (track: LibraryTrack) => {
    if (playingId === track.id) {
      player.current?.stop();
      setPlayingId(null);
      return;
    }
    player.current?.unlock();
    player.current?.play({ uri: track.uri, start: track.moment ?? 0 });
    setPlayingId(track.id);
  };

  const moods = useMemo(() => availableMoods(tracks ?? []), [tracks]);
  const shown = useMemo(() => searchTracks(byMood(tracks ?? [], mood), text), [tracks, mood, text]);

  return (
    <Sheet visible={visible} title="Choose a song" onClose={onClose} tall>
      <Field icon="search" value={text} onChangeText={setText} placeholder="Search songs or artists" />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ flexGrow: 0, flexShrink: 0 }}
        contentContainerStyle={{ gap: 8, alignItems: 'center' }}
      >
        <Choice label="All" selected={mood === null} onPress={() => setMood(null)} />
        {moods.map((item) => (
          <Choice key={item} label={item} selected={mood === item} onPress={() => setMood(item === mood ? null : item)} />
        ))}
      </ScrollView>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 24 }}>
        {!tracks && <Loading />}
        {tracks && shown.length === 0 && (
          <Text style={[Type.body, styles.none]}>Nothing matches that. Try another word or mood.</Text>
        )}
        {shown.map((track) => {
          const credit = creditLine(track);
          const playing = playingId === track.id;
          return (
            <View key={track.id} style={styles.row}>
              <IconButton
                name={playing ? 'pause' : 'play'}
                label={playing ? `Stop ${track.title}` : `Listen to ${track.title}`}
                tone={playing ? 'indigo' : 'surface'}
                onPress={() => listen(track)}
              />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[Type.bodyStrong, { color: Color.text }]} numberOfLines={1}>
                  {track.title}
                </Text>
                <Text style={[Type.small, { color: Color.text2 }]} numberOfLines={1}>
                  {track.artist}, {track.mood.toLowerCase()}
                </Text>
                {!!credit && (
                  <Text style={[Type.caption, { color: Color.text3 }]} numberOfLines={2}>
                    {credit}
                  </Text>
                )}
              </View>
              <Button
                title="Use"
                size="sm"
                accessibilityLabel={`Use ${track.title}`}
                onPress={() => {
                  onSelect(track);
                  onClose();
                }}
              />
            </View>
          );
        })}
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  none: { color: Color.text2, textAlign: 'center', paddingVertical: 32 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: Color.line,
  },
});
