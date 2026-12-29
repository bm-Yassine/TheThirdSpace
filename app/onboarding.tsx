import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router, type Href } from 'expo-router';

import { dataService } from '../Backend/firebase';
import Icon from '../components/Icon';
import { InterestsField, PersonalityField } from '../components/TasteFields';
import Button from '../components/ui/Button';
import Enter from '../components/ui/Enter';
import Mark from '../components/ui/Mark';
import Ring from '../components/ui/Ring';
import Screen, { Card } from '../components/ui/Screen';
import Toggle from '../components/ui/Toggle';
import { Color, Type } from '../constants/design';
import { useAuth } from '../lib/auth';
import { placeToReturnTo } from '../lib/comeBack';
import { saveEmailChoices } from '../lib/emailChoices';
import type { Personality } from '../lib/personality';
import { useNearby } from '../lib/useNearby';

const STEPS = 3;

/**
 * The first three questions: what, how, and where.
 *
 * Each feeds the order of the activity view, so the first thing a new person
 * sees is already theirs. All of it can be skipped, and changed later.
 */
export default function OnboardingScreen() {
  const { user, profile, patchProfile } = useAuth();
  const nearby = useNearby();
  const [step, setStep] = useState(0);
  const [interests, setInterests] = useState<string[]>(profile?.interests ?? []);
  const [personality, setPersonality] = useState<Personality>(profile?.personality ?? {});
  const [weekly, setWeekly] = useState(false);
  const [saving, setSaving] = useState(false);

  const finish = async () => {
    setSaving(true);
    try {
      if (user) {
        const answers = { interests, personality };
        await dataService.updateUserProfile(user.uid, { ...answers, onboardedAt: new Date() } as any);
        patchProfile(answers);
        if (weekly) await saveEmailChoices(user.uid, { weekly });
      }
    } catch (error) {
      // Not worth keeping anyone out over: it can all be set in the profile.
      console.warn('Could not save the answers:', error);
    }
    router.replace(placeToReturnTo() as Href);
  };

  const next = () => (step === STEPS - 1 ? finish() : setStep(step + 1));
  const heading = [
    { title: 'What are you into?', body: 'Pick as many as you like. The feed leans that way.' },
    { title: 'How do you like to go out?', body: 'One tap each. Leave any that depend on the day.' },
    { title: 'Last thing', body: 'So the closest things come first.' },
  ][step];

  return (
    <Screen
      back={step > 0 ? () => setStep(step - 1) : undefined}
      actions={<Button title="Skip" variant="quiet" size="sm" onPress={next} disabled={saving} />}
      footer={
        <Button
          title={step === STEPS - 1 ? 'Show me what’s on' : 'Next'}
          onPress={next}
          busy={saving}
          disabled={step === 0 && interests.length === 0}
        />
      }
    >
      <Enter key={step} style={{ gap: 26 }}>
        <View style={styles.head}>
          <Ring progress={(step + 1) / STEPS} size={96} thickness={5}>
            <Mark size={46} />
          </Ring>
          <Text accessibilityRole="header" style={[Type.hero, styles.center, { color: Color.text }]}>
            {heading.title}
          </Text>
          <Text style={[Type.body, styles.center, { color: Color.text2 }]}>{heading.body}</Text>
        </View>

        {step === 0 && <InterestsField value={interests} onChange={setInterests} />}
        {step === 1 && <PersonalityField value={personality} onChange={setPersonality} />}
        {step === 2 && (
          <View style={{ gap: 12 }}>
            <Card style={styles.ask}>
              <Icon name="near" size={24} color={Color.mintInk} />
              <View style={{ flex: 1 }}>
                <Text style={[Type.subhead, { color: Color.text }]}>Use my location</Text>
                <Text style={[Type.small, { color: Color.text2 }]}>
                  {nearby.status === 'granted'
                    ? 'On. It stays on this device.'
                    : ['denied', 'unavailable'].includes(nearby.status)
                      ? 'It’s blocked in your settings. Everything still works, just not in order of distance.'
                      : 'Used on this device to sort by distance. It isn’t saved.'}
                </Text>
              </View>
              {nearby.status === 'granted' ? (
                <Icon name="done" size={24} color={Color.mintInk} label="On" />
              ) : (
                <Button
                  title="Allow"
                  size="sm"
                  busy={nearby.status === 'requesting'}
                  disabled={nearby.status === 'denied'}
                  onPress={nearby.request}
                />
              )}
            </Card>
            <Card style={styles.ask}>
              <Icon name="mail" size={24} color={Color.coralInk} />
              <View style={{ flex: 1 }}>
                <Text style={[Type.subhead, { color: Color.text }]}>Three for your weekend</Text>
                <Text style={[Type.small, { color: Color.text2 }]}>One email, every Thursday. Stop it whenever you like.</Text>
              </View>
              <Toggle value={weekly} onChange={setWeekly} label="Three for your weekend" />
            </Card>
          </View>
        )}
      </Enter>
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { alignItems: 'center', gap: 10 },
  center: { textAlign: 'center' },
  ask: { flexDirection: 'row', alignItems: 'center', gap: 14 },
});
