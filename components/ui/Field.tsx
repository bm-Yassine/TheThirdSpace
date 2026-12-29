import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';

import { Color, Radius, Type } from '../../constants/design';
import Icon, { type IconName } from '../Icon';
import { eased, web } from './web';

/** A labelled text field. The one text input in the app. */
export default function Field({
  label,
  hint,
  error,
  icon,
  trailing,
  multiline,
  style,
  ...input
}: TextInputProps & {
  label?: string;
  hint?: string;
  error?: string | null;
  icon?: IconName;
  trailing?: React.ReactNode;
}) {
  const [focused, setFocused] = useState(false);

  return (
    <View style={{ gap: 7 }}>
      {!!label && <Text style={[Type.smallStrong, { color: Color.text }]}>{label}</Text>}
      <View
        style={[
          styles.box,
          eased,
          multiline && styles.multi,
          focused && { borderColor: Color.indigo },
          !!error && { borderColor: Color.danger },
        ]}
      >
        {!!icon && <Icon name={icon} size={17} color={Color.text3} />}
        <TextInput
          {...input}
          multiline={multiline}
          accessibilityLabel={input.accessibilityLabel ?? label ?? input.placeholder}
          placeholderTextColor={Color.text3}
          onFocus={(event) => {
            setFocused(true);
            input.onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            input.onBlur?.(event);
          }}
          style={[styles.input, multiline && styles.multiInput, web({ outlineStyle: 'none' }), style]}
        />
        {trailing}
      </View>
      {error ? (
        <Text accessibilityLiveRegion="polite" style={[Type.small, { color: Color.dangerInk }]}>
          {error}
        </Text>
      ) : (
        !!hint && <Text style={[Type.small, { color: Color.text3 }]}>{hint}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 50,
    paddingHorizontal: 15,
    borderRadius: Radius.input,
    borderWidth: 1.5,
    borderColor: Color.lineStrong,
    backgroundColor: Color.raised,
  },
  multi: { alignItems: 'flex-start', paddingVertical: 12 },
  // 16px: anything smaller makes iOS Safari zoom the page on focus.
  input: { flex: 1, minWidth: 0, ...Type.body, fontSize: 16, color: Color.text, paddingVertical: 0 },
  multiInput: { minHeight: 92, textAlignVertical: 'top' },
});
