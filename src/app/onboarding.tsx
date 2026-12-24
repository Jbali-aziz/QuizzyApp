import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Body, Button, Screen, Title } from '@/components/ui';
import { useSettings } from '@/context/SettingsContext';

const PAGES = [
  { icon: '🧠', title: 'Révisez en 2 minutes', text: 'Des QCM chronométrés en Réseaux, Programmation et Cybersécurité, en trois niveaux de difficulté.' },
  { icon: '⚡', title: 'Vitesse = points', text: '10 points par bonne réponse, plus un bonus jusqu’à 5 points si vous répondez vite. Chaque réponse est corrigée et expliquée.' },
  { icon: '🏆', title: 'Montez au classement', text: 'Gagnez de l’XP, débloquez des badges et comparez-vous aux autres joueurs chaque semaine.' },
];

export default function Onboarding() {
  const [page, setPage] = useState(0);
  const { update, colors } = useSettings();
  const router = useRouter();
  const last = page === PAGES.length - 1;

  const finish = () => {
    update({ onboarded: true });
    router.replace('/login');
  };

  const p = PAGES[page];
  return (
    <Screen edges={['top', 'bottom', 'left', 'right']}>
      <View style={styles.top}>
        <Pressable onPress={finish} accessibilityRole="button" hitSlop={12} style={styles.skip}>
          <Text style={{ color: colors.textMuted, fontWeight: '600', fontSize: 16 }}>Passer</Text>
        </Pressable>
      </View>
      <View style={styles.center}>
        <Text style={styles.icon}>{p.icon}</Text>
        <Title style={{ textAlign: 'center' }}>{p.title}</Title>
        <Body muted style={{ textAlign: 'center' }}>{p.text}</Body>
      </View>
      <View style={styles.dots}>
        {PAGES.map((_, i) => (
          <View key={i} style={[styles.dot, { backgroundColor: i === page ? colors.primary : colors.border, width: i === page ? 24 : 8 }]} />
        ))}
      </View>
      <Button label={last ? 'Commencer' : 'Suivant'} onPress={() => (last ? finish() : setPage(page + 1))} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { alignItems: 'flex-end' },
  skip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, paddingHorizontal: 12 },
  icon: { fontSize: 88 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 8 },
  dot: { height: 8, borderRadius: 4 },
});
