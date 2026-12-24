import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { api } from '@/api/client';
import type { LeaderboardEntry, LeaderboardResponse, LeaderboardTopic, Period } from '@/api/types';
import { Chip, ErrorView, Title } from '@/components/ui';
import { useTheme } from '@/context/SettingsContext';
import { topicNames } from '@/theme/colors';

function Row({ e, accent }: { e: LeaderboardEntry; accent: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.row, { backgroundColor: e.isMe ? accent + '22' : colors.surface, borderColor: e.isMe ? accent : colors.border }]}>
      <Text style={[styles.rank, { color: colors.textMuted }]}>{e.rank}</Text>
      <Text style={{ fontSize: 22 }}>{e.avatar}</Text>
      <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
        {e.username}{e.isMe ? ' (vous)' : ''}
      </Text>
      <Text style={[styles.score, { color: colors.text }]}>{e.score} pts</Text>
    </View>
  );
}

const TOPIC_FILTERS: { id: LeaderboardTopic; label: string }[] = [
  { id: 'all', label: 'Tous' },
  { id: 'networks', label: topicNames.networks },
  { id: 'programming', label: topicNames.programming },
  { id: 'cybersecurity', label: topicNames.cybersecurity },
];

export default function Leaderboard() {
  const { colors, topicColor } = useTheme();
  const [period, setPeriod] = useState<Period>('week');
  const [topic, setTopic] = useState<LeaderboardTopic>('all');
  const [data, setData] = useState<LeaderboardResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await api.leaderboard(topic, period));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [topic, period]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const accent = topic === 'all' ? colors.primary : topicColor(topic);
  const podium = data?.entries.slice(0, 3) ?? [];
  const rest = data?.entries.slice(3) ?? [];

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={styles.header}>
        <Title>Classement</Title>
        <View style={[styles.segment, { backgroundColor: colors.surfaceAlt }]}>
          {(['week', 'all'] as Period[]).map((p) => (
            <Text
              key={p}
              onPress={() => setPeriod(p)}
              accessibilityRole="button"
              accessibilityState={{ selected: period === p }}
              style={[
                styles.segmentItem,
                { color: period === p ? colors.text : colors.textMuted, backgroundColor: period === p ? colors.surface : 'transparent' },
              ]}
            >
              {p === 'week' ? 'Semaine' : 'Général'}
            </Text>
          ))}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {TOPIC_FILTERS.map((f) => (
            <Chip
              key={f.id}
              label={f.label}
              selected={topic === f.id}
              color={f.id === 'all' ? colors.primary : topicColor(f.id)}
              onPress={() => setTopic(f.id)}
            />
          ))}
        </ScrollView>
      </View>

      {error && !data ? (
        <ErrorView message={error} onRetry={load} />
      ) : !data ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={colors.primary} />
      ) : (
        <FlatList
          data={rest}
          keyExtractor={(e) => e.userId}
          contentContainerStyle={{ padding: 16, paddingTop: 4, gap: 8, opacity: loading ? 0.6 : 1 }}
          ListHeaderComponent={
            <View style={styles.podium}>
              {[1, 0, 2].map((i) => {
                const e = podium[i];
                if (!e) return <View key={i} style={{ flex: 1 }} />;
                const medal = [colors.gold, colors.silver, colors.bronze][i];
                return (
                  <View key={e.userId} style={[styles.podiumItem, { marginTop: i === 0 ? 0 : 24 }]}>
                    <View style={[styles.podiumAvatar, { borderColor: medal, backgroundColor: colors.surface }]}>
                      <Text style={{ fontSize: i === 0 ? 34 : 28 }}>{e.avatar}</Text>
                    </View>
                    <Text style={{ color: colors.text, fontWeight: '700' }} numberOfLines={1}>{e.isMe ? 'Vous' : e.username}</Text>
                    <Text style={{ color: colors.textMuted, fontSize: 13 }}>{e.score} pts</Text>
                    <View style={[styles.podiumBase, { backgroundColor: medal, height: i === 0 ? 56 : i === 1 ? 40 : 28 }]}>
                      <Text style={{ color: '#fff', fontWeight: '900', fontSize: 18 }}>{e.rank}</Text>
                    </View>
                  </View>
                );
              })}
            </View>
          }
          renderItem={({ item }) => <Row e={item} accent={accent} />}
          ListFooterComponent={<View style={{ height: 72 }} />}
        />
      )}

      {/* "Mon rang épinglé" (design screen 9) */}
      {data?.me && (
        <View style={[styles.pinned, { backgroundColor: colors.background, borderTopColor: colors.border }]}>
          <Row e={data.me} accent={accent} />
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: { padding: 16, gap: 12 },
  segment: { flexDirection: 'row', borderRadius: 12, padding: 4 },
  segmentItem: { flex: 1, textAlign: 'center', paddingVertical: 10, borderRadius: 9, fontWeight: '700', overflow: 'hidden' },
  podium: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginBottom: 16 },
  podiumItem: { flex: 1, alignItems: 'center', gap: 4 },
  podiumAvatar: { width: 64, height: 64, borderRadius: 32, borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
  podiumBase: { alignSelf: 'stretch', borderTopLeftRadius: 10, borderTopRightRadius: 10, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, minHeight: 56, borderRadius: 14, borderWidth: 1 },
  rank: { width: 28, fontWeight: '800', fontSize: 15, textAlign: 'center' },
  name: { flex: 1, fontWeight: '600', fontSize: 16 },
  score: { fontWeight: '800', fontSize: 15 },
  pinned: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 12, paddingHorizontal: 16, borderTopWidth: StyleSheet.hairlineWidth },
});
