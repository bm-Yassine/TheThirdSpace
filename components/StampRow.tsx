import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Color, Radius, Type, wash } from '../constants/design';
import type { Stamp } from '../lib/stamps';
import Icon from './Icon';

/** Stamps, earned or on the way. An unearned one says what it takes. */
export default function StampRow({ stamps }: { stamps: Stamp[] }) {
  return (
    <View style={styles.row}>
      {stamps.map((stamp) => {
        const look = wash(stamp.hue);
        return (
          <View
            key={stamp.id}
            accessible
            accessibilityLabel={
              stamp.earned ? `${stamp.label}, earned` : `${stamp.label}. ${stamp.how}. ${stamp.have} of ${stamp.need}`
            }
            style={[styles.stamp, !stamp.earned && styles.unearned]}
          >
            <View
              style={[
                styles.seal,
                stamp.earned
                  ? { borderColor: look.ink, backgroundColor: look.fill }
                  : { borderColor: Color.lineStrong, borderStyle: 'dashed' },
              ]}
            >
              <Icon name={stamp.icon} size={24} color={stamp.earned ? look.ink : Color.text3} />
            </View>
            <Text style={[Type.smallStrong, { color: Color.text, textAlign: 'center' }]}>{stamp.label}</Text>
            <Text style={[Type.caption, { color: Color.text3, textAlign: 'center' }]}>
              {stamp.earned ? 'Earned' : stamp.need > 1 && stamp.have > 0 ? `${stamp.have} of ${stamp.need}` : stamp.how}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  stamp: {
    flexBasis: '30%',
    flexGrow: 1,
    maxWidth: 200,
    minWidth: 98,
    alignItems: 'center',
    gap: 6,
    paddingVertical: 15,
    paddingHorizontal: 8,
    borderRadius: Radius.card,
    borderWidth: 1,
    borderColor: Color.line,
    backgroundColor: Color.raised,
  },
  unearned: { backgroundColor: 'transparent' },
  seal: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 2.5,
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ rotate: '-6deg' }],
  },
});
