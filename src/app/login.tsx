import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { isMockBackend } from '@/api/client';
import { ApiError } from '@/api/types';
import { Body, Button, Screen, Title } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/SettingsContext';

type Mode = 'login' | 'register';

export default function Login() {
  const { login, register } = useAuth();
  const { colors } = useTheme();
  const [mode, setMode] = useState<Mode>('login');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setError(null);
    setBusy(true);
    try {
      if (mode === 'login') await login(email, password);
      else await register(username, email, password);
      // On success the protected stack switches to the home screen by itself.
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Une erreur est survenue.');
    } finally {
      setBusy(false);
    }
  };

  const forgotPassword = () =>
    Alert.alert(
      'Mot de passe oublié',
      isMockBackend
        ? 'L’e-mail de réinitialisation sera envoyé par le serveur. En mode démo (sans serveur), créez simplement un nouveau compte.'
        : 'Un e-mail de réinitialisation vous a été envoyé.',
    );

  const google = () =>
    Alert.alert('Connexion Google', 'La connexion Google sera disponible avec le serveur (elle nécessite la vérification du jeton Google côté API).');

  const inputStyle = [styles.input, { backgroundColor: colors.surface, borderColor: colors.border, color: colors.text }];

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen scroll edges={['top', 'bottom', 'left', 'right']} style={{ flexGrow: 1, justifyContent: 'center' }}>
        <View style={{ alignItems: 'center', gap: 8, marginBottom: 8 }}>
          <Text style={{ fontSize: 64 }}>🧠</Text>
          <Title>Quizzy</Title>
          <Body muted>{mode === 'login' ? 'Content de vous revoir !' : 'Créez votre compte en 30 secondes.'}</Body>
        </View>

        {mode === 'register' && (
          <TextInput
            style={inputStyle}
            placeholder="Nom d’utilisateur"
            placeholderTextColor={colors.textMuted}
            value={username}
            onChangeText={setUsername}
            autoCapitalize="none"
            autoComplete="username"
            textContentType="username"
          />
        )}
        <TextInput
          style={inputStyle}
          placeholder="E-mail"
          placeholderTextColor={colors.textMuted}
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          textContentType="emailAddress"
        />
        <TextInput
          style={inputStyle}
          placeholder={mode === 'register' ? 'Mot de passe (8 caractères min.)' : 'Mot de passe'}
          placeholderTextColor={colors.textMuted}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          textContentType={mode === 'login' ? 'password' : 'newPassword'}
          onSubmitEditing={submit}
        />

        {error && (
          <View style={[styles.error, { backgroundColor: colors.dangerBg }]} accessibilityLiveRegion="polite">
            <Text style={{ color: colors.danger, fontWeight: '600' }}>{error}</Text>
          </View>
        )}

        <Button label={mode === 'login' ? 'Se connecter' : 'Créer un compte'} onPress={submit} loading={busy} />

        {mode === 'login' && (
          <Pressable onPress={forgotPassword} style={styles.link} accessibilityRole="button">
            <Text style={{ color: colors.primary, fontWeight: '600' }}>Mot de passe oublié ?</Text>
          </Pressable>
        )}

        <View style={styles.separator}>
          <View style={[styles.line, { backgroundColor: colors.border }]} />
          <Text style={{ color: colors.textMuted }}>ou</Text>
          <View style={[styles.line, { backgroundColor: colors.border }]} />
        </View>

        <Button label="Continuer avec Google" variant="secondary" onPress={google} />

        <Pressable
          onPress={() => {
            setMode(mode === 'login' ? 'register' : 'login');
            setError(null);
          }}
          style={styles.link}
          accessibilityRole="button"
        >
          <Text style={{ color: colors.textMuted }}>
            {mode === 'login' ? 'Pas encore de compte ? ' : 'Déjà un compte ? '}
            <Text style={{ color: colors.primary, fontWeight: '700' }}>{mode === 'login' ? 'Créer un compte' : 'Se connecter'}</Text>
          </Text>
        </Pressable>
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  input: { minHeight: 52, borderRadius: 14, borderWidth: 1, paddingHorizontal: 16, fontSize: 16 },
  error: { borderRadius: 12, padding: 12 },
  link: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  separator: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  line: { flex: 1, height: StyleSheet.hairlineWidth },
});
