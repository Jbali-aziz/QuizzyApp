import { Redirect, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { BackHandler, Share, StyleSheet, Text, View } from 'react-native';

import { ReviewList } from '@/components/ReviewList';
import { Body, Button, Card, Screen, SectionLabel, Title } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/SettingsContext';
import { getLastResult } from '@/state/resultStore';
import { difficultyLabels, topicNames } from '@/theme/colors';

export default function Result() {
  const [result] = useState(getLastResult);
  const { refreshUser } = useAuth();
  const { colors, topicColor } = useTheme();
  const router = useRouter();

  useEffect(() => {
    refreshUser(); // XP and level changed
  }, [refreshUser]);

  // Android back goes home, never back into the finished quiz.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      router.dismissTo('/');
      return true;
    });
    return () => sub.remove();
  }, [router]);

  if (!result) return <Redirect href="/" />;

  const accent = topicColor(result.topicId);
  const emoji = result.accuracy === 100 ? '🏆' : result.accuracy >= 70 ? '🎉' : result.accuracy >= 40 ? '👍' : '💪';
  const message =
    result.accuracy === 100 ? 'Sans faute !' : result.accuracy >= 70 ? 'Excellent travail !' : result.accuracy >= 40 ? 'Pas mal du tout !' : 'Continuez à vous entraîner !';
  const label = result.topicId === 'daily' ? topicNames.daily : `${topicNames[result.topicId]} · ${difficultyLabels[result.difficulty]}`;

  const share = () =>
    Share.share({
      message: `J’ai marqué ${result.score} points (${result.correctCount}/${result.totalQuestions}) en ${label} sur Quizzy ! 🧠`,
    }).catch(() => {});

  return (
    <Screen scroll edges={['top', 'bottom', 'left', 'right']}>
      <View style={styles.hero}>
        <Text style={{ fontSize: 72 }}>{emoji}</Text>
        <Title>{message}</Title>
        <Body muted>{label}</Body>
      </View>

      <Card style={[styles.scoreCard, { borderColor: accent }]}>
        <Text style={[styles.score, { color: accent }]}>{result.score}</Text>
        <Text style={{ color: colors.textMuted, fontWeight: '600' }}>points</Text>
      </Card>

      <View style={styles.stats}>
        {[
          { label: 'Bonnes réponses', value: `${result.correctCount}/${result.totalQuestions}` },
          { label: 'Réussite', value: `${result.accuracy} %` },
          { label: 'XP gagnée', value: `+${result.xpGained}` },
        ].map((s) => (
          <Card key={s.label} style={styles.stat}>
            <Text style={[styles.statValue, { color: colors.text }]}>{s.value}</Text>
            <Text style={{ color: colors.textMuted, fontSize: 13, textAlign: 'center' }}>{s.label}</Text>
          </Card>
        ))}
      </View>

      {result.leveledUp && (
        <Card style={{ alignItems: 'center', gap: 4, backgroundColor: colors.primary + '1A', borderColor: colors.primary }}>
          <Text style={{ fontSize: 32 }}>⬆️</Text>
          <Text style={{ color: colors.text, fontWeight: '800', fontSize: 18 }}>Niveau {result.level} atteint !</Text>
        </Card>
      )}

      {result.newBadges.length > 0 && (
        <>
          <SectionLabel>Nouveaux badges</SectionLabel>
          {result.newBadges.map((b) => (
            <Card key={b.code} style={styles.badge}>
              <Text style={{ fontSize: 36 }}>{b.icon}</Text>
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.text, fontWeight: '800', fontSize: 16 }}>{b.name}</Text>
                <Text style={{ color: colors.textMuted }}>{b.description}</Text>
              </View>
            </Card>
          ))}
        </>
      )}

      <View style={{ gap: 10 }}>
        {result.topicId !== 'daily' && (
          <Button
            label="Rejouer"
            color={accent}
            onPress={() => router.replace({ pathname: '/quiz', params: { topicId: result.topicId, difficulty: result.difficulty } })}
          />
        )}
        <Button label="Partager" variant="secondary" onPress={share} />
        <Button label="Accueil" variant="ghost" onPress={() => router.dismissTo('/')} />
      </View>

      <SectionLabel>Révision</SectionLabel>
      <ReviewList items={result.review} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', gap: 6 },
  scoreCard: { alignItems: 'center', borderWidth: 2, paddingVertical: 20 },
  score: { fontSize: 56, fontWeight: '900' },
  stats: { flexDirection: 'row', gap: 10 },
  stat: { flex: 1, alignItems: 'center', gap: 2, paddingHorizontal: 8 },
  statValue: { fontSize: 20, fontWeight: '800' },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 14 },
});
