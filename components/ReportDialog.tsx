import React, { useState } from 'react';
import { Text, View } from 'react-native';

import { dataService } from '../Backend/firebase';
import { Color, Type } from '../constants/design';
import Button from './ui/Button';
import { Choice } from './ui/Chip';
import Field from './ui/Field';
import Sheet from './ui/Sheet';

/**
 * Reporting an activity or a person. Whoever is reported can never see who did
 * it, which the security rules enforce rather than this screen.
 */
const REASONS = [
  { id: 'harassment', label: 'Harassment or abuse' },
  { id: 'unsafe', label: 'Unsafe or dangerous' },
  { id: 'scam', label: 'Scam or misleading' },
  { id: 'inappropriate', label: 'Inappropriate content' },
  { id: 'spam', label: 'Spam' },
  { id: 'other', label: 'Something else' },
];

export default function ReportDialog({
  visible,
  onClose,
  targetType,
  targetId,
  targetLabel,
}: {
  visible: boolean;
  onClose: () => void;
  targetType: 'event' | 'user' | 'message';
  targetId: string;
  targetLabel?: string;
}) {
  const [reason, setReason] = useState<string | null>(null);
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    if (busy) return;
    setReason(null);
    setDetails('');
    setSent(false);
    setError(null);
    onClose();
  };

  const submit = async () => {
    if (!reason) return setError('Choose what’s wrong first.');
    setBusy(true);
    setError(null);
    try {
      await dataService.reportContent({ targetType, targetId, reason, details });
      setSent(true);
    } catch (problem: any) {
      setError(problem?.message || 'That didn’t send. Try again.');
    } finally {
      setBusy(false);
    }
  };

  if (sent) {
    return (
      <Sheet visible={visible} title="Thank you" onClose={close}>
        <Text style={[Type.body, { color: Color.text2 }]}>
          Someone will look at this. If you feel unsafe, block this person too, so they can’t write to you.
        </Text>
        <Button title="Done" onPress={close} />
      </Sheet>
    );
  }

  return (
    <Sheet visible={visible} title={targetLabel ? `Report ${targetLabel}` : 'Report'} onClose={close}>
      <Text style={[Type.smallStrong, { color: Color.text }]}>What’s wrong?</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {REASONS.map((option) => (
          <Choice
            key={option.id}
            label={option.label}
            selected={reason === option.id}
            onPress={() => {
              setReason(option.id);
              setError(null);
            }}
          />
        ))}
      </View>
      <Field
        label="Anything else? (optional)"
        value={details}
        onChangeText={setDetails}
        placeholder="What happened"
        multiline
        maxLength={1000}
        error={error}
      />
      <Button title="Send report" variant="danger" icon="flag" onPress={submit} busy={busy} />
    </Sheet>
  );
}
