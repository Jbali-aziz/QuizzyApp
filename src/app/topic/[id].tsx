import { Redirect, Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { api } from '@/api/client';
import { QUESTIONS_PER_QUIZ, TIME_LIMIT_SEC } from '@/api/mock/rules';
import type { Difficulty, Topic, TopicId, TopicStats } from '@/api/types';
import { Body, Button, Card, Chip, Loading, Screen, SectionLabel, Title } from '@/components/ui';
import { useTheme } from '@/context/SettingsContext';
import { difficultyLabels } from '@/theme/colors';

const TOPIC_IDS: TopicId[] = ['networks', 'programming', 'cybersecurity'];

export default function TopicDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors, topicColor } = useTheme();
  const router = useRouter();
  const [topic, setTopic] = useState<Topic | null>(null);
  const [stats, setStats] = useState<TopicStats | null>(null);
  const [difficulty, setDifficulty] = useState<Difficulty>('EASY');
  const valid = TOPIC_IDS.includes(id as TopicId);

  useFocusEffect(
    useCallback(() => {
      if (!valid) return;
      Promise.all([api.topics(), api.users.stats()])
        .then(([topics, s]) => {
          setTopic(topics.find((t) => t.id === id) ?? null);
          setStats(s.byTopic.find((b) => b.topicId === id) ?? null);
        })
        .catch(() => {});
    }, [id, valid]),
  );

  if (!valid) return <Redirect href="/" />;
  if (!topic) return <Loading />;
  const color = topicColor(topic.id);

  return (
    <Screen scroll edges={['bottom', 'left', 'right']}>
      <Stack.Screen options={{ title: topic.name }} />
      <View style={styles.hero}>
        <View style={[styles.icon, { backgroundColor: color + '22' }]}>
          <Text style={{ fontSize: 48 }}>{topic.icon}</Text>
        </View>
        <Title style={{ color }}>{topic.name}</Title>
        <Body muted style={{ textAlign: 'center' }}>{topic.description}</Body>
      </View>

      <View style={styles.stats}>
        <Card style={styles.stat}>
          <Text style={[styles.statValue, { color: colors.text }]}>{stats?.bestScore ?? 0}</Text>
          <Text style={{ color: colors.textMuted }}>Meilleur score</Text>
        </Card>
        <Card style={styles.stat}>
          <Text style={[styles.statValue, { color: colors.text }]}>{stats?.quizzesPlayed ?? 0}</Text>
          <Text style={{ color: colors.textMuted }}>Quiz joués</Text>
        </Card>
      </View>

      <SectionLabel>Difficulté</SectionLabel>
      <View style={styles.chips}>
        {(['EASY', 'MEDIUM', 'HARD'] as Difficulty[]).map((d) => (
          <View key={d} style={{ flex: 1 }}>
            <Chip label={difficultyLabels[d]} selected={difficulty === d} color={color} onPress={() => setDifficulty(d)} />
          </View>
        ))}
      </View>

      <Body muted style={{ textAlign: 'center' }}>
        {QUESTIONS_PER_QUIZ} questions · {TIME_LIMIT_SEC} s par question
      </Body>
      <Button
        label="Lancer le quiz"
        color={color}
        onPress={() => router.push({ pathname: '/quiz', params: { topicId: topic.id, difficulty } })}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', gap: 8, paddingTop: 8 },
  icon: { width: 96, height: 96, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  stats: { flexDirection: 'row', gap: 10 },
  stat: { flex: 1, alignItems: 'center', gap: 2 },
  statValue: { fontSize: 24, fontWeight: '800' },
  chips: { flexDirection: 'row', gap: 8 },
});
