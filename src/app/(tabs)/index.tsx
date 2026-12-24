import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { api } from '@/api/client';
import { levelProgress } from '@/api/mock/rules';
import type { Topic, UserStats } from '@/api/types';
import { Body, Card, ErrorView, Loading, ProgressBar, SectionLabel, Title } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/SettingsContext';

function greeting(): string {
  const h = new Date().getHours();
  return h < 5 ? 'Bonne nuit' : h < 18 ? 'Bonjour' : 'Bonsoir';
}

export default function Home() {
  const { user, refreshUser } = useAuth();
  const { colors, topicColor } = useTheme();
  const router = useRouter();
  const [topics, setTopics] = useState<Topic[] | null>(null);
  const [stats, setStats] = useState<UserStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      setError(null);
      const [t, s] = await Promise.all([api.topics(), api.users.stats(), refreshUser()]);
      setTopics(t);
      setStats(s);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [refreshUser]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (error && !topics) return <ErrorView message={error} onRetry={load} />;
  if (!topics || !stats || !user) return <Loading />;

  const progress = levelProgress(user.xp);
  const daily = topicColor('daily');

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={colors.primary}
            onRefresh={async () => {
              setRefreshing(true);
              await load();
              setRefreshing(false);
            }}
          />
        }
      >
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Body muted>{greeting()},</Body>
            <Title>{user.username} {user.avatar}</Title>
          </View>
          {stats.dailyStreak > 0 && (
            <View style={[styles.streak, { backgroundColor: colors.surface, borderColor: colors.border }]} accessibilityLabel={`Série de ${stats.dailyStreak} jours`}>
              <Text style={{ fontSize: 18 }}>🔥</Text>
              <Text style={{ color: colors.text, fontWeight: '800', fontSize: 16 }}>{stats.dailyStreak}</Text>
            </View>
          )}
        </View>

        <Card>
          <View style={styles.levelRow}>
            <Text style={{ color: colors.text, fontWeight: '800', fontSize: 18 }}>Niveau {progress.level}</Text>
            <Text style={{ color: colors.textMuted }}>{progress.current} / {progress.needed} XP</Text>
          </View>
          <ProgressBar ratio={progress.ratio} />
        </Card>

        <Card
          onPress={stats.dailyDoneToday ? undefined : () => router.push({ pathname: '/quiz', params: { daily: '1' } })}
          accessibilityLabel="Lancer le défi du jour"
          style={{ backgroundColor: daily, borderColor: daily }}
        >
          <View style={styles.dailyRow}>
            <Text style={{ fontSize: 40 }}>⚡</Text>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.dailyTitle}>Défi du jour</Text>
              <Text style={styles.dailyText}>
                {stats.dailyDoneToday ? 'Terminé ! Revenez demain pour un nouveau défi.' : '10 questions mélangées des 3 thèmes. Même défi pour tout le monde.'}
              </Text>
            </View>
            {!stats.dailyDoneToday && <Text style={styles.dailyArrow}>›</Text>}
          </View>
        </Card>

        <SectionLabel>Thèmes</SectionLabel>
        {topics.map((t) => {
          const c = topicColor(t.id);
          const ts = stats.byTopic.find((b) => b.topicId === t.id);
          return (
            <Card key={t.id} onPress={() => router.push(`/topic/${t.id}`)} accessibilityLabel={`Thème ${t.name}`}>
              <View style={styles.topicRow}>
                <View style={[styles.topicIcon, { backgroundColor: c + '22' }]}>
                  <Text style={{ fontSize: 28 }}>{t.icon}</Text>
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ color: c, fontWeight: '800', fontSize: 18 }}>{t.name}</Text>
                  <Text style={{ color: colors.textMuted }} numberOfLines={1}>
                    {t.questionCount} questions{ts && ts.quizzesPlayed > 0 ? ` · ${ts.accuracy} % de réussite` : ''}
                  </Text>
                </View>
                <Text style={{ color: colors.textMuted, fontSize: 28 }}>›</Text>
              </View>
            </Card>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 16 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  streak: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, height: 40, borderRadius: 20, borderWidth: StyleSheet.hairlineWidth },
  levelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10 },
  dailyRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  dailyTitle: { color: '#fff', fontWeight: '800', fontSize: 18 },
  dailyText: { color: '#ffffffdd', fontSize: 14, lineHeight: 19 },
  dailyArrow: { color: '#fff', fontSize: 32, fontWeight: '300' },
  topicRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  topicIcon: { width: 56, height: 56, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
});
