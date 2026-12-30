import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { router, type Href } from 'expo-router';

import { authService, dataService } from '../Backend/firebase';
import Icon from '../components/Icon';
import Button, { IconButton } from '../components/ui/Button';
import Enter from '../components/ui/Enter';
import Field from '../components/ui/Field';
import Mark from '../components/ui/Mark';
import { eased, type PressState } from '../components/ui/web';
import { Color, Radius, Shadow, Space, TouchTarget, Type } from '../constants/design';
import { placeToReturnTo } from '../lib/comeBack';
import { RECAPTCHA_SITE_KEY } from '../lib/config';
import { useGoogleSignIn } from '../lib/googleAuth';

type Mode = 'login' | 'signup';

export default function LoginScreen() {
  const [mode, setMode] = useState<Mode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const signingUp = mode === 'signup';

  const say = (problem: string | null, good: string | null = null) => {
    setError(problem);
    setNotice(good);
  };

  const submit = async () => {
    if (signingUp && !displayName.trim()) return say('Enter the name people will see.');
    if (!email.trim() || !password) return say('Enter your email and password.');

    setBusy(true);
    say(null);
    try {
      const credential = signingUp
        ? await authService.signUp(email.trim(), password, displayName.trim())
        : await authService.signIn(email.trim(), password);

      if (credential.user) {
        await dataService.ensureUserProfileFromAuthUser(
          credential.user,
          signingUp ? displayName.trim() : undefined
        );
      }

      // A new account goes through onboarding so the feed has something to
      // rank on; an existing one has already been through it.
      router.replace((signingUp ? '/onboarding' : placeToReturnTo()) as Href);
    } catch (problem: any) {
      console.warn('Sign-in failed:', problem?.code || problem);
      say(explain(problem?.code));
    } finally {
      setBusy(false);
    }
  };

  const google = useGoogleSignIn({
    onSuccess: (isNewUser) => {
      setBusy(false);
      router.replace((isNewUser ? '/onboarding' : placeToReturnTo()) as Href);
    },
    onError: (message) => {
      setBusy(false);
      say(message);
    },
  });

  const forgot = async () => {
    if (!email.trim()) return say('Enter your email above, then press this again.');
    setBusy(true);
    say(null);
    try {
      await authService.resetPassword(email.trim());
      // The same words whether or not the address has an account, so this
      // cannot be used to find out who is a member.
      say(null, 'If that address has an account, a reset link is on its way.');
    } catch (problem: any) {
      say(
        problem?.code === 'auth/user-not-found'
          ? null
          : explain(problem?.code),
        problem?.code === 'auth/user-not-found'
          ? 'If that address has an account, a reset link is on its way.'
          : null
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView
      role="main"
      style={styles.screen}
      behavior={Platform.select({ ios: 'padding', default: undefined })}
    >
      <Backdrop />
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.close}>
          <IconButton
            name="close"
            label="Look around without signing in"
            onPress={() => router.replace('/home')}
          />
        </View>

        <Enter style={styles.brand}>
          <Mark size={74} breathing />
          <Text accessibilityRole="header" style={[Type.hero, styles.center, { color: Color.text }]}>
            The Third Space
          </Text>
          <Text style={[Type.body, styles.center, { color: Color.text2 }]}>
            {signingUp ? 'Find what’s on, and who’s going.' : 'Good to see you again.'}
          </Text>
        </Enter>

        <Enter index={1} style={styles.card}>
          {/*
            Present only when a client ID exists for this platform. A dead
            first button is the worst thing a new person can meet.
          */}
          {google.available && (
            <>
              <Pressable
                onPress={() => {
                  say(null);
                  setBusy(true);
                  google.signIn();
                }}
                disabled={!google.ready || busy}
                accessibilityRole="button"
                accessibilityLabel="Continue with Google"
                style={(state) => [
                  styles.google,
                  eased,
                  (state as PressState).hovered && { borderColor: Color.indigoLine },
                  state.pressed && { transform: [{ scale: 0.98 }] },
                  (!google.ready || busy) && { opacity: 0.5 },
                ]}
              >
                <GoogleMark />
                <Text style={[Type.button, { color: Color.text }]}>Continue with Google</Text>
              </Pressable>

              <View style={styles.divider}>
                <View style={styles.line} />
                <Text style={[Type.small, { color: Color.text3 }]}>or with your email</Text>
                <View style={styles.line} />
              </View>
            </>
          )}

          {signingUp && (
            <Field
              label="Name"
              value={displayName}
              onChangeText={setDisplayName}
              autoCapitalize="words"
              autoComplete="name"
              placeholder="What people will call you"
            />
          )}
          <Field
            label="Email"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            placeholder="you@example.com"
          />
          <Field
            label="Password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry={!showPassword}
            autoCapitalize="none"
            autoComplete={signingUp ? 'new-password' : 'current-password'}
            placeholder={signingUp ? 'At least 6 characters' : 'Your password'}
            onSubmitEditing={submit}
            trailing={
              <Pressable
                onPress={() => setShowPassword((shown) => !shown)}
                hitSlop={12}
                accessibilityRole="button"
                accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
              >
                <Icon name={showPassword ? 'eyeOff' : 'eye'} size={19} color={Color.text2} />
              </Pressable>
            }
          />

          {!!error && (
            <View accessibilityLiveRegion="polite" style={[styles.message, styles.problem]}>
              <Icon name="alert" size={17} color={Color.dangerInk} />
              <Text style={[Type.small, { flex: 1, color: Color.dangerInk }]}>{error}</Text>
            </View>
          )}
          {!!notice && (
            <View accessibilityLiveRegion="polite" style={[styles.message, styles.good]}>
              <Icon name="mail" size={17} color={Color.mintInk} />
              <Text style={[Type.small, { flex: 1, color: Color.mintInk }]}>{notice}</Text>
            </View>
          )}

          <Button title={signingUp ? 'Create account' : 'Sign in'} onPress={submit} busy={busy} />

          {signingUp ? (
            <Text style={[Type.small, styles.center, { color: Color.text3 }]}>
              By creating an account you agree to the{' '}
              <Text
                accessibilityRole="link"
                style={styles.inlineLink}
                onPress={() => router.push({ pathname: '/legal', params: { tab: 'terms' } })}
              >
                terms
              </Text>{' '}
              and{' '}
              <Text
                accessibilityRole="link"
                style={styles.inlineLink}
                onPress={() => router.push({ pathname: '/legal', params: { tab: 'privacy' } })}
              >
                privacy policy
              </Text>
              . You must be 18 or over.
            </Text>
          ) : (
            <Button title="Forgot your password?" variant="quiet" size="sm" onPress={forgot} disabled={busy} />
          )}
          {!!RECAPTCHA_SITE_KEY && (
            // Google asks for this wherever its badge is not shown.
            <Text style={[Type.small, styles.center, { color: Color.text3 }]}>
              This site is protected by reCAPTCHA and the Google{' '}
              <Text accessibilityRole="link" style={styles.inlineLink} onPress={() => Linking.openURL('https://policies.google.com/privacy')}>
                Privacy Policy
              </Text>{' '}
              and{' '}
              <Text accessibilityRole="link" style={styles.inlineLink} onPress={() => Linking.openURL('https://policies.google.com/terms')}>
                Terms of Service
              </Text>{' '}
              apply.
            </Text>
          )}
        </Enter>

        <Enter index={2} style={styles.switch}>
          <Text style={[Type.body, { color: Color.text2 }]}>
            {signingUp ? 'Already have an account?' : 'New here?'}
          </Text>
          <Button
            title={signingUp ? 'Sign in' : 'Create an account'}
            variant="quiet"
            size="sm"
            onPress={() => {
              setMode(signingUp ? 'login' : 'signup');
              say(null);
            }}
          />
        </Enter>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** Three rings, one per hue, meeting behind the form. */
function Backdrop() {
  return (
    <View style={[StyleSheet.absoluteFill, { overflow: 'hidden', pointerEvents: 'none' }]}>
      <View style={[styles.halo, { top: -170, alignSelf: 'center', borderColor: Color.indigoWash }]} />
      <View style={[styles.halo, { top: 40, left: -230, borderColor: Color.coralWash }]} />
      <View style={[styles.halo, { top: 40, right: -230, borderColor: Color.mintWash }]} />
    </View>
  );
}

/** Google's own mark, which its branding rules require unaltered. */
function GoogleMark() {
  return (
    <Svg width={19} height={19} viewBox="0 0 48 48">
      <Path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <Path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <Path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <Path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </Svg>
  );
}

function explain(code?: string): string {
  switch (code) {
    case 'auth/invalid-email':
      return 'That doesn’t look like an email address.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'That email and password don’t match an account.';
    case 'auth/weak-password':
      return 'Use at least 6 characters for your password.';
    case 'auth/email-already-in-use':
      return 'There’s already an account with that email. Sign in instead.';
    case 'auth/too-many-requests':
      return 'Too many tries. Wait a few minutes, or reset your password.';
    case 'auth/network-request-failed':
    case 'unavailable':
      return 'No connection. Check your internet and try again.';
    default:
      return 'Something went wrong signing you in. Try again.';
  }
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Color.ground },
  content: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Space.gutter,
    paddingVertical: 40,
    gap: Space.xl,
  },
  close: { position: 'absolute', top: 18, right: 18, zIndex: 2 },
  center: { textAlign: 'center' },
  halo: { position: 'absolute', width: 420, height: 420, borderRadius: 210, borderWidth: 40 },

  brand: { alignItems: 'center', gap: 10 },
  card: {
    width: '100%',
    maxWidth: 420,
    gap: Space.lg,
    padding: 22,
    borderRadius: Radius.sheet,
    borderWidth: 1,
    borderColor: Color.line,
    backgroundColor: Color.raised,
    ...Shadow.float,
  },

  google: {
    minHeight: TouchTarget.comfortable,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 11,
    borderRadius: Radius.pill,
    borderWidth: 1.5,
    borderColor: Color.lineStrong,
    backgroundColor: Color.raised,
  },
  divider: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  line: { flex: 1, height: 1, backgroundColor: Color.line },

  message: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    padding: 12,
    borderRadius: Radius.tile,
    borderWidth: 1,
  },
  problem: { backgroundColor: Color.dangerWash, borderColor: Color.dangerLine },
  good: { backgroundColor: Color.mintWash, borderColor: Color.mintLine },

  inlineLink: { color: Color.indigoInk, fontWeight: '600' },
  switch: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'center' },
});
