import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { api } from '@/api/client';
import { Button, Screen, SectionLabel } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/SettingsContext';

const AVATARS = ['🙂', '😎', '🤓', '🧠', '🦊', '🐼', '🦉', '🐯', '🐬', '🦁', '🐸', '🦄', '🐙', '🚀', '👾', '🤖'];

export default function EditProfile() {
  const { user, setUser } = useAuth();
  const { colors } = useTheme();
  const router = useRouter();
  const [username, setUsername] = useState(user?.username ?? '');
  const [avatar, setAvatar] = useState(user?.avatar ?? '🙂');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      setUser(await api.users.update({ username, avatar }));
      router.back();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen scroll edges={['bottom', 'left', 'right']}>
      <SectionLabel>Avatar</SectionLabel>
      <View style={styles.grid}>
        {AVATARS.map((a) => (
          <Pressable
            key={a}
            onPress={() => setAvatar(a)}
            accessibilityRole="radio"
            accessibilityState={{ checked: avatar === a }}
            style={[styles.avatar, { borderColor: avatar === a ? colors.primary : colors.border, backgroundColor: colors.surface }]}
          >
            <Text style={{ fontSize: 30 }}>{a}</Text>
          </Pressable>
        ))}
      </View>

      <SectionLabel>Nom d’utilisateur</SectionLabel>
      <TextInput
        value={username}
        onChangeText={setUsername}
        autoCapitalize="none"
        maxLength={24}
        style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
      />
      {error && <Text style={{ color: colors.danger }}>{error}</Text>}
      <Button label="Enregistrer" onPress={save} loading={busy} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  avatar: { width: 60, height: 60, borderRadius: 30, borderWidth: 2.5, alignItems: 'center', justifyContent: 'center' },
  input: { minHeight: 52, borderRadius: 14, borderWidth: 1, paddingHorizontal: 16, fontSize: 16 },
});
