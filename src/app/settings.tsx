import { Alert, StyleSheet, Switch, Text, View } from 'react-native';

import { isMockBackend } from '@/api/client';
import { Body, Button, Card, Chip, Screen, SectionLabel } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useSettings, type ThemeMode } from '@/context/SettingsContext';

const THEMES: { id: ThemeMode; label: string }[] = [
  { id: 'system', label: 'Système' },
  { id: 'light', label: 'Clair' },
  { id: 'dark', label: 'Sombre' },
];

export default function Settings() {
  const { themeMode, haptics, update, colors } = useSettings();
  const { user, logout, deleteAccount } = useAuth();

  const confirmLogout = () =>
    Alert.alert('Se déconnecter ?', undefined, [
      { text: 'Annuler', style: 'cancel' },
      { text: 'Se déconnecter', style: 'destructive', onPress: () => logout() },
    ]);

  const confirmDelete = () =>
    Alert.alert(
      'Supprimer le compte ?',
      'Votre profil, votre historique, vos badges et vos scores seront définitivement supprimés.',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer',
          style: 'destructive',
          onPress: () => deleteAccount().catch((e: Error) => Alert.alert('Erreur', e.message)),
        },
      ],
    );

  return (
    <Screen scroll edges={['bottom', 'left', 'right']}>
      <SectionLabel>Apparence</SectionLabel>
      <View style={styles.chips}>
        {THEMES.map((t) => (
          <View key={t.id} style={{ flex: 1 }}>
            <Chip label={t.label} selected={themeMode === t.id} onPress={() => update({ themeMode: t.id })} />
          </View>
        ))}
      </View>

      <SectionLabel>Jeu</SectionLabel>
      <Card style={styles.row}>
        <Text style={{ color: colors.text, fontSize: 16, flex: 1 }}>Vibrations à chaque réponse</Text>
        <Switch value={haptics} onValueChange={(v) => update({ haptics: v })} accessibilityLabel="Vibrations à chaque réponse" />
      </Card>

      <SectionLabel>Compte</SectionLabel>
      <Card style={{ gap: 4 }}>
        <Text style={{ color: colors.text, fontWeight: '700', fontSize: 16 }}>{user?.username}</Text>
        <Text style={{ color: colors.textMuted }}>{user?.email}</Text>
      </Card>
      <Button label="Se déconnecter" variant="secondary" onPress={confirmLogout} />
      <Button label="Supprimer mon compte" variant="ghost" color={colors.danger} onPress={confirmDelete} />

      {isMockBackend && (
        <Body muted style={{ fontSize: 13, textAlign: 'center' }}>
          Mode démo : les données sont stockées sur cet appareil (aucun serveur configuré).
        </Body>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
});
