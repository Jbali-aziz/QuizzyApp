import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from 'react-native';

import { api } from '@/api/client';
import type { HistoryItem } from '@/api/types';
import { Body, Card, ErrorView } from '@/components/ui';
import { useTheme } from '@/context/SettingsContext';
import { difficultyLabels, topicIcons, topicNames } from '@/theme/colors';

function formatDate(isoDate: string): string {
  const d = new Date(isoDate);
  return `${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} · ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
}

export default function History() {
  const { colors, topicColor } = useTheme();
  const router = useRouter();
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadPage = useCallback(async (p: number) => {
    try {
      const res = await api.users.history(p);
      setError(null);
      setItems((prev) => (p === 1 ? res.items : [...prev, ...res.items]));
      setTotal(res.total);
      setPage(p);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    api.users.history(1).then(
      (res) => {
        if (cancelled) return;
        setItems(res.items);
        setTotal(res.total);
        setPage(1);
        setLoading(false);
      },
      (e: Error) => {
        if (cancelled) return;
        setError(e.message);
        setLoading(false);
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  const loadMore = (p: number) => {
    setLoading(true);
    loadPage(p);
  };

  if (error && items.length === 0) return <ErrorView message={error} onRetry={() => loadMore(1)} />;

  return (
    <FlatList
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={{ padding: 16, gap: 10 }}
      data={items}
      keyExtractor={(i) => i.sessionId}
      onEndReached={() => !loading && items.length < total && loadMore(page + 1)}
      onEndReachedThreshold={0.4}
      ListEmptyComponent={
        loading ? (
          <ActivityIndicator color={colors.primary} style={{ marginTop: 40 }} />
        ) : (
          <View style={{ alignItems: 'center', gap: 8, marginTop: 40 }}>
            <Text style={{ fontSize: 48 }}>📭</Text>
            <Body muted>Aucun quiz pour l’instant.</Body>
          </View>
        )
      }
      ListFooterComponent={loading && items.length > 0 ? <ActivityIndicator color={colors.primary} /> : undefined}
      renderItem={({ item }) => {
        const done = item.status === 'COMPLETED';
        const c = topicColor(item.topicId);
        return (
          <Card
            onPress={done ? () => router.push(`/review/${item.sessionId}`) : undefined}
            accessibilityLabel={done ? `Revoir le quiz ${topicNames[item.topicId]}` : undefined}
            style={styles.row}
          >
            <Text style={{ fontSize: 28 }}>{topicIcons[item.topicId]}</Text>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ color: c, fontWeight: '700', fontSize: 16 }}>
                {topicNames[item.topicId]}
                {item.topicId !== 'daily' ? ` · ${difficultyLabels[item.difficulty]}` : ''}
              </Text>
              <Text style={{ color: colors.textMuted, fontSize: 13 }}>{formatDate(item.finishedAt ?? item.startedAt)}</Text>
            </View>
            {done ? (
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={{ color: colors.text, fontWeight: '800', fontSize: 16 }}>{item.score} pts</Text>
                <Text style={{ color: colors.textMuted, fontSize: 13 }}>{item.correctCount}/{item.totalQuestions}</Text>
              </View>
            ) : (
              <Text style={{ color: colors.textMuted, fontStyle: 'italic' }}>Abandonné</Text>
            )}
          </Card>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
