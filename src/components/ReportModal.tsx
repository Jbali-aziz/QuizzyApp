import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { api } from '@/api/client';
import { Body, Button, Title } from '@/components/ui';
import { useTheme } from '@/context/SettingsContext';

const REASONS = ['Réponse incorrecte', 'Question mal formulée', 'Contenu inapproprié', 'Autre'];

/** "Signaler une question" (BF-11, extends "Jouer un quiz"). */
export function ReportModal({ questionId, onClose }: { questionId: string | null; onClose: (sent: boolean) => void }) {
  const { colors } = useTheme();
  const [reason, setReason] = useState<string | null>(null);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const close = (sent: boolean) => {
    setReason(null);
    setComment('');
    setError(null);
    onClose(sent);
  };

  const send = async () => {
    if (!questionId || !reason) return;
    setBusy(true);
    try {
      await api.reportQuestion(questionId, reason, comment);
      close(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={questionId !== null} transparent animationType="slide" onRequestClose={() => close(false)}>
      <Pressable style={styles.backdrop} onPress={() => close(false)} accessibilityLabel="Fermer" />
      <View style={[styles.sheet, { backgroundColor: colors.surface }]}>
        <Title style={{ fontSize: 22 }}>Signaler la question</Title>
        <Body muted>Pourquoi cette question pose-t-elle problème ?</Body>
        {REASONS.map((r) => (
          <Pressable
            key={r}
            onPress={() => setReason(r)}
            accessibilityRole="radio"
            accessibilityState={{ checked: reason === r }}
            style={[styles.reason, { borderColor: reason === r ? colors.primary : colors.border, backgroundColor: reason === r ? colors.primary + '1A' : 'transparent' }]}
          >
            <Text style={{ color: colors.text, fontSize: 16 }}>{r}</Text>
          </Pressable>
        ))}
        <TextInput
          value={comment}
          onChangeText={setComment}
          placeholder="Commentaire (facultatif)"
          placeholderTextColor={colors.textMuted}
          multiline
          maxLength={500}
          style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.background }]}
        />
        {error && <Text style={{ color: colors.danger }}>{error}</Text>}
        <Button label="Envoyer" onPress={send} disabled={!reason} loading={busy} />
        <Button label="Annuler" variant="ghost" onPress={() => close(false)} />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: '#0008' },
  sheet: { padding: 20, paddingBottom: 32, gap: 10, borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  reason: { minHeight: 48, borderWidth: 1.5, borderRadius: 12, paddingHorizontal: 14, justifyContent: 'center' },
  input: { minHeight: 72, borderWidth: 1, borderRadius: 12, padding: 12, fontSize: 15, textAlignVertical: 'top' },
});
