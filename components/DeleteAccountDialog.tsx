import React, { useState } from 'react';
import { Text } from 'react-native';
import { router } from 'expo-router';

import { auth, authService, dataService } from '../Backend/firebase';
import { Color, Type } from '../constants/design';
import { DEMO_MODE } from '../lib/config';
import Button from './ui/Button';
import Field from './ui/Field';
import Sheet from './ui/Sheet';

const WORD = 'DELETE';

/**
 * Closing an account.
 *
 * Asks for a fresh proof of who is asking, since a phone left on a table
 * should not be enough: the password, or for someone who signs in with Google,
 * signing in again. And for the word itself, because it cannot be undone.
 */
export default function DeleteAccountDialog({
  visible,
  onClose,
  onDeleted,
}: {
  visible: boolean;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const [password, setPassword] = useState('');
  const [word, setWord] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [signInAgain, setSignInAgain] = useState(false);

  const hasPassword =
    DEMO_MODE || !!auth.currentUser?.providerData.some(({ providerId }) => providerId === 'password');

  const close = () => {
    if (busy) return;
    setPassword('');
    setWord('');
    setError(null);
    setSignInAgain(false);
    onClose();
  };

  const submit = async () => {
    if (word.trim().toUpperCase() !== WORD) return setError(`Type ${WORD} to confirm.`);
    if (hasPassword && !password) return setError('Enter your password.');

    setBusy(true);
    setError(null);
    try {
      // First, so nothing is erased only to fail at the last step.
      if (hasPassword && !DEMO_MODE) await authService.reauthenticate(password);
      await dataService.deleteAccountAndData();
      onDeleted();
    } catch (problem: any) {
      const wrong = ['auth/wrong-password', 'auth/invalid-credential'].includes(problem?.code);
      const message = wrong ? 'That password isn’t right.' : problem?.message;
      setSignInAgain(/sign in again/i.test(message || ''));
      setError(message || 'That didn’t work. Nothing has been lost; try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet visible={visible} title="Delete your account" onClose={close}>
      <Text style={[Type.body, { color: Color.text2 }]}>
        This removes your profile, your activities, your messages, your ratings and your photos, for good.
        Anything you’re hosting is cancelled and the people coming are told.
      </Text>
      {hasPassword && (
        <Field
          label="Your password"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoCapitalize="none"
          autoComplete="current-password"
          editable={!busy}
        />
      )}
      <Field
        label={`Type ${WORD} to confirm`}
        value={word}
        onChangeText={setWord}
        autoCapitalize="characters"
        autoCorrect={false}
        editable={!busy}
        error={error}
      />
      {signInAgain ? (
        <Button
          title="Sign in again"
          onPress={async () => {
            await authService.signOut();
            close();
            router.replace('/login');
          }}
        />
      ) : (
        <Button title="Delete forever" variant="danger" icon="trash" onPress={submit} busy={busy} />
      )}
      <Button title="Keep my account" variant="quiet" onPress={close} disabled={busy} />
    </Sheet>
  );
}
