import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AuthProvider, useAuth } from '@/context/AuthContext';
import { SettingsProvider, useSettings } from '@/context/SettingsContext';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <SettingsProvider>
        <AuthProvider>
          <RootNavigator />
        </AuthProvider>
      </SettingsProvider>
    </SafeAreaProvider>
  );
}

function RootNavigator() {
  const { user, loading } = useAuth();
  const { loaded, onboarded, colors, isDark } = useSettings();
  const ready = loaded && !loading;

  // Splash (design screen 1): stays up while the stored token is checked.
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);
  if (!ready) return null;

  const header = {
    headerShown: true,
    headerStyle: { backgroundColor: colors.background },
    headerTintColor: colors.text,
    headerShadowVisible: false,
    headerBackButtonDisplayMode: 'minimal' as const,
  };

  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
        <Stack.Protected guard={!!user}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="topic/[id]" options={{ ...header, title: '' }} />
          {/* The quiz is full screen, without tabs, and cannot be swiped away by accident. */}
          <Stack.Screen name="quiz" options={{ gestureEnabled: false, animation: 'fade' }} />
          <Stack.Screen name="result" options={{ gestureEnabled: false, animation: 'fade' }} />
          <Stack.Screen name="history" options={{ ...header, title: 'Historique' }} />
          <Stack.Screen name="review/[id]" options={{ ...header, title: 'Révision' }} />
          <Stack.Screen name="settings" options={{ ...header, title: 'Paramètres' }} />
          <Stack.Screen name="edit-profile" options={{ ...header, title: 'Modifier le profil', presentation: 'modal' }} />
        </Stack.Protected>

        <Stack.Protected guard={!user && !onboarded}>
          <Stack.Screen name="onboarding" />
        </Stack.Protected>

        <Stack.Protected guard={!user}>
          <Stack.Screen name="login" />
        </Stack.Protected>
      </Stack>
    </>
  );
}
