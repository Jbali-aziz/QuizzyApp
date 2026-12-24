import { StyleSheet, Text, View } from 'react-native';

import type { ReviewItem } from '@/api/types';
import { Card } from '@/components/ui';
import { useTheme } from '@/context/SettingsContext';

/** "Liste de révision": each question with the player's answer, the correct one and the explanation. */
export function ReviewList({ items }: { items: ReviewItem[] }) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 10 }}>
      {items.map((item, i) => {
        const picked = item.options.find((o) => o.id === item.selectedOptionId);
        const correct = item.options.find((o) => o.id === item.correctOptionId);
        return (
          <Card key={item.questionId} style={{ gap: 8, borderLeftWidth: 4, borderLeftColor: item.isCorrect ? colors.success : colors.danger }}>
            <Text style={{ color: colors.text, fontWeight: '700', fontSize: 15 }}>
              {i + 1}. {item.text}
            </Text>
            {!item.isCorrect && (
              <Text style={[styles.line, { color: colors.danger }]}>✗ {picked ? picked.text : 'Pas de réponse (temps écoulé)'}</Text>
            )}
            <Text style={[styles.line, { color: colors.success }]}>✓ {correct?.text}</Text>
            <Text style={{ color: colors.textMuted, fontSize: 14, lineHeight: 19 }}>{item.explanation}</Text>
          </Card>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  line: { fontSize: 15, fontWeight: '600' },
});
