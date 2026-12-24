import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { api } from '@/api/client';
import { levelProgress } from '@/api/mock/rules';
import type { UserStats } from '@/api/types';
import { Body, Button, Card, ErrorView, Loading, ProgressBar, Screen, SectionLabel, Title } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/SettingsContext';
import { topicNames } from '@/theme/colors';

export default function Profile() {
  const { user } = useAuth();
  const { colors, topicColor } = useTheme();
  const router = useRouter();
  const [stats, setStats] = useState<UserStats | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      setStats(await api.users.stats());
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (error && !stats) return <ErrorView message={error} onRetry={load} />;
  if (!stats || !user) return <Loading />;
  const progress = levelProgress(user.xp);

  return (
    <Screen scroll>
      <View style={styles.header}>
        <View style={[styles.avatar, { backgroundColor: colors.surface, borderColor: colors.primary }]}>
          <Text style={{ fontSize: 48 }}>{user.avatar}</Text>
        </View>
        <Title>{user.username}</Title>
        <Body muted>Niveau {progress.level} · {user.xp} XP</Body>
        <View style={{ alignSelf: 'stretch' }}>
          <ProgressBar ratio={progress.ratio} />
        </View>
      </View>

      <View style={styles.statsRow}>
        {[
          { label: 'Quiz', value: String(stats.quizzesPlayed) },
          { label: 'Réussite', value: `${stats.accuracy} %` },
          { label: 'Série', value: `${stats.dailyStreak} j` },
        ].map((s) => (
          <Card key={s.label} style={styles.statCard}>
            <Text style={[styles.statValue, { color: colors.text }]}>{s.value}</Text>
            <Text style={{ color: colors.textMuted }}>{s.label}</Text>
          </Card>
        ))}
      </View>

      <SectionLabel>Par thème</SectionLabel>
      <Card style={{ gap: 14 }}>
        {stats.byTopic.map((t) => (
          <View key={t.topicId} style={{ gap: 6 }}>
            <View style={styles.topicRow}>
              <Text style={{ color: topicColor(t.topicId), fontWeight: '700' }}>{topicNames[t.topicId]}</Text>
              <Text style={{ color: colors.textMuted }}>
                {t.quizzesPlayed} quiz · meilleur {t.bestScore} pts
              </Text>
            </View>
            <ProgressBar ratio={t.accuracy / 100} color={topicColor(t.topicId)} />
          </View>
        ))}
      </Card>

      <SectionLabel>Badges</SectionLabel>
      <View style={styles.badges}>
        {stats.badges.map((b) => (
          <Card key={b.code} style={[styles.badge, !b.earned && { opacity: 0.4 }]}>
            <Text style={{ fontSize: 30 }} accessibilityLabel={b.earned ? 'Obtenu' : 'Verrouillé'}>{b.earned ? b.icon : '🔒'}</Text>
            <Text style={{ color: colors.text, fontWeight: '700', textAlign: 'center' }} numberOfLines={1}>{b.name}</Text>
            <Text style={{ color: colors.textMuted, fontSize: 12, textAlign: 'center' }} numberOfLines={2}>{b.description}</Text>
          </Card>
        ))}
      </View>

      <Button label="Modifier le profil" variant="secondary" onPress={() => router.push('/edit-profile')} />
      <Button label="Historique" variant="secondary" onPress={() => router.push('/history')} />
      <Button label="Paramètres" variant="secondary" onPress={() => router.push('/settings')} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { alignItems: 'center', gap: 6 },
  avatar: { width: 96, height: 96, borderRadius: 48, borderWidth: 3, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  statsRow: { flexDirection: 'row', gap: 10 },
  statCard: { flex: 1, alignItems: 'center', paddingVertical: 14, gap: 2 },
  statValue: { fontSize: 22, fontWeight: '800' },
  topicRow: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 4 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  badge: { width: '31%', flexGrow: 1, alignItems: 'center', gap: 4, padding: 12 },
});
