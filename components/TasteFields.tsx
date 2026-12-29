import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Color, Radius, Type } from '../constants/design';
import { TRAITS, type Personality } from '../lib/personality';
import { CATEGORIES } from '../lib/taxonomy';
import { Choice } from './ui/Chip';
import { eased, stateOf } from './ui/web';

/** What someone is into, as the twelve kinds of activity. */
export function InterestsField({
  value,
  onChange,
}: {
  value: string[];
  onChange: (next: string[]) => void;
}) {
  return (
    <View style={styles.wrap}>
      {CATEGORIES.map((category) => {
        const on = value.includes(category.label);
        return (
          <Choice
            key={category.id}
            label={category.label}
            icon={category.icon}
            selected={on}
            onPress={() =>
              onChange(on ? value.filter((item) => item !== category.label) : [...value, category.label])
            }
          />
        );
      })}
    </View>
  );
}

/** How someone likes to go out: four either-ors, any of which can be left. */
export function PersonalityField({
  value,
  onChange,
}: {
  value: Personality;
  onChange: (next: Personality) => void;
}) {
  return (
    <View style={{ gap: 18 }}>
      {TRAITS.map((trait) => (
        <View key={trait.id} style={{ gap: 9 }}>
          <Text style={[Type.subhead, { color: Color.text }]}>{trait.question}</Text>
          <View accessibilityRole="radiogroup" accessibilityLabel={trait.question} style={{ flexDirection: 'row', gap: 10 }}>
            {trait.options.map((option) => {
              const on = value[trait.id] === option.value;
              return (
                <Pressable
                  key={option.value}
                  // Pressing the chosen one again takes it back.
                  onPress={() => onChange({ ...value, [trait.id]: on ? undefined : option.value })}
                  accessibilityRole="radio"
                  {...stateOf({ checked: on })}
                  accessibilityLabel={`${option.label}. ${option.hint}`}
                  style={({ pressed }) => [
                    styles.option,
                    eased,
                    on && styles.chosen,
                    pressed && { transform: [{ scale: 0.97 }] },
                  ]}
                >
                  <Text style={[Type.bodyStrong, { color: on ? Color.indigoInk : Color.text }]}>{option.label}</Text>
                  <Text style={[Type.small, { color: Color.text2 }]}>{option.hint}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
  option: {
    flex: 1,
    gap: 2,
    padding: 14,
    borderRadius: Radius.control,
    borderWidth: 1.5,
    borderColor: Color.lineStrong,
    backgroundColor: Color.raised,
  },
  chosen: { borderColor: Color.indigo, backgroundColor: Color.indigoWash },
});
