import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text } from 'react-native';

import { api } from '@/api/client';
import type { HistoryItem, ReviewItem } from '@/api/types';
import { ReviewList } from '@/components/ReviewList';
import { Card, ErrorView, Loading, Screen } from '@/components/ui';
import { useTheme } from '@/context/SettingsContext';
import { difficultyLabels, topicNames } from '@/theme/colors';

export default function Review() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors, topicColor } = useTheme();
  const [data, setData] = useState<{ session: HistoryItem; review: ReviewItem[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    api.quizzes.review(id).then(
      (res) => {
        if (cancelled) return;
        setError(null);
        setData(res);
      },
      (e: Error) => !cancelled && setError(e.message),
    );
    return () => {
      cancelled = true;
    };
  }, [id, attempt]);

  if (error) return <ErrorView message={error} onRetry={() => setAttempt((n) => n + 1)} />;
  if (!data) return <Loading />;
  const s = data.session;

  return (
    <Screen scroll edges={['bottom', 'left', 'right']}>
      <Card style={{ alignItems: 'center', gap: 4 }}>
        <Text style={{ color: topicColor(s.topicId), fontWeight: '800', fontSize: 18 }}>
          {topicNames[s.topicId]}
          {s.topicId !== 'daily' ? ` · ${difficultyLabels[s.difficulty]}` : ''}
        </Text>
        <Text style={{ color: colors.text, fontWeight: '900', fontSize: 32 }}>{s.score} pts</Text>
        <Text style={{ color: colors.textMuted }}>{s.correctCount}/{s.totalQuestions} bonnes réponses</Text>
      </Card>
      <ReviewList items={data.review} />
    </Screen>
  );
}
