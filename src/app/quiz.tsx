// "Jouer un quiz" (CU-02, sequence diagram 5.1, state diagram 6).
// Each question: the timer runs -> the player picks an option (or time runs out) ->
// the server checks it and only then reveals the correct option and explanation.

import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, BackHandler, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { api } from '@/api/client';
import { ApiError, type AnswerFeedback, type Difficulty, type StartQuizResponse, type TopicId } from '@/api/types';
import { ReportModal } from '@/components/ReportModal';
import { TimerRing } from '@/components/TimerRing';
import { Body, Button, ErrorView, Loading, ProgressBar } from '@/components/ui';
import { useSettings } from '@/context/SettingsContext';
import { setLastResult } from '@/state/resultStore';
import { difficultyLabels, topicNames } from '@/theme/colors';

type Phase = 'answering' | 'checking' | 'feedback' | 'finishing';

export default function Quiz() {
  const params = useLocalSearchParams<{ topicId?: string; difficulty?: string; daily?: string }>();
  const router = useRouter();
  const { colors, topicColor, haptics } = useSettings();

  const [quiz, setQuiz] = useState<StartQuizResponse | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>('answering');
  const [selected, setSelected] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<AnswerFeedback | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [remainingMs, setRemainingMs] = useState(0);
  const [score, setScore] = useState(0);
  const [reportFor, setReportFor] = useState<string | null>(null);
  const [reported, setReported] = useState<Set<string>>(new Set());

  const startedAt = useRef(0);
  const submitting = useRef(false);

  // ---- Start the session ----
  const [attempt, setAttempt] = useState(0);
  const start = () => setAttempt((n) => n + 1);

  useEffect(() => {
    let cancelled = false;
    const request = params.daily
      ? api.quizzes.startDaily()
      : api.quizzes.start(params.topicId as TopicId, params.difficulty as Difficulty);
    request.then(
      (res) => {
        if (cancelled) return;
        setLoadError(null);
        setQuiz(res);
        startedAt.current = Date.now();
        setRemainingMs(res.timeLimitSec * 1000);
      },
      (e) => {
        if (!cancelled) setLoadError(e instanceof ApiError ? e.message : 'Impossible de démarrer le quiz.');
      },
    );
    return () => {
      cancelled = true;
    };
  }, [params.daily, params.topicId, params.difficulty, attempt]);

  const question = quiz?.questions[index];
  const totalMs = (quiz?.timeLimitSec ?? 20) * 1000;
  const accent = quiz ? topicColor(quiz.topicId) : colors.primary;

  // ---- Answer (or time out) ----
  const submit = useCallback(
    async (optionId: string | null) => {
      if (!quiz || !question || submitting.current) return;
      submitting.current = true;
      setSelected(optionId);
      setPhase('checking');
      setActionError(null);
      const timeTakenMs = Math.min(Date.now() - startedAt.current, totalMs);
      try {
        const fb = await api.quizzes.answer(quiz.sessionId, question.id, optionId, timeTakenMs);
        setFeedback(fb);
        setScore((s) => s + fb.points);
        setPhase('feedback');
        if (haptics) {
          Haptics.notificationAsync(fb.isCorrect ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error).catch(() => {});
        }
      } catch (e) {
        // Network problem: let the player retry the same answer (design CU-02, 5a).
        setActionError(e instanceof ApiError ? e.message : 'Erreur réseau.');
        setPhase('checking');
      } finally {
        submitting.current = false;
      }
    },
    [quiz, question, totalMs, haptics],
  );

  // ---- Countdown ----
  useEffect(() => {
    if (!quiz || phase !== 'answering') return;
    const timer = setInterval(() => {
      const left = totalMs - (Date.now() - startedAt.current);
      setRemainingMs(Math.max(0, left));
      if (left <= 0) {
        clearInterval(timer);
        submit(null); // time is up = wrong answer
      }
    }, 100);
    return () => clearInterval(timer);
  }, [quiz, phase, totalMs, submit]);

  // ---- Next question / finish ----
  const finish = useCallback(async () => {
    if (!quiz) return;
    setPhase('finishing');
    setActionError(null);
    try {
      const result = await api.quizzes.finish(quiz.sessionId);
      setLastResult(result);
      router.replace('/result'); // replace: Back never reopens a finished quiz
    } catch (e) {
      setActionError(e instanceof ApiError ? e.message : 'Erreur réseau.');
      setPhase('feedback');
    }
  }, [quiz, router]);

  const next = () => {
    if (!quiz) return;
    if (index + 1 >= quiz.questions.length) {
      finish();
      return;
    }
    setIndex(index + 1);
    setSelected(null);
    setFeedback(null);
    setPhase('answering');
    startedAt.current = Date.now();
    setRemainingMs(totalMs);
  };

  // ---- Quit (CU-02, 3b) ----
  const confirmQuit = useCallback(() => {
    Alert.alert('Quitter le quiz ?', 'Votre progression sera perdue et aucun point ne sera compté.', [
      { text: 'Continuer', style: 'cancel' },
      {
        text: 'Quitter',
        style: 'destructive',
        onPress: () => {
          if (quiz) api.quizzes.abandon(quiz.sessionId).catch(() => {});
          router.back();
        },
      },
    ]);
    return true;
  }, [quiz, router]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', confirmQuit);
    return () => sub.remove();
  }, [confirmQuit]);

  // ---- Render ----
  if (loadError) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
        <ErrorView message={loadError} onRetry={start} />
        <Button label="Retour" variant="ghost" onPress={() => router.back()} style={{ margin: 16 }} />
      </SafeAreaView>
    );
  }
  if (!quiz || !question) return <Loading />;

  const optionStyle = (optionId: string) => {
    if (phase === 'feedback' && feedback) {
      if (optionId === feedback.correctOptionId) return { bg: colors.successBg, border: colors.success, fg: colors.text };
      if (optionId === selected) return { bg: colors.dangerBg, border: colors.danger, fg: colors.text };
      return { bg: colors.surface, border: colors.border, fg: colors.textMuted };
    }
    if (optionId === selected) return { bg: accent + '22', border: accent, fg: colors.text };
    return { bg: colors.surface, border: colors.border, fg: colors.text };
  };

  const isLast = index + 1 >= quiz.questions.length;
  const label = quiz.topicId === 'daily' ? topicNames.daily : `${topicNames[quiz.topicId]} · ${difficultyLabels[quiz.difficulty]}`;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={styles.top}>
        <Pressable onPress={confirmQuit} accessibilityRole="button" accessibilityLabel="Quitter le quiz" hitSlop={8} style={styles.close}>
          <Text style={{ color: colors.textMuted, fontSize: 26 }}>✕</Text>
        </Pressable>
        <View style={{ flex: 1, gap: 6 }}>
          <View style={styles.topRow}>
            <Text style={{ color: accent, fontWeight: '700' }} numberOfLines={1}>{label}</Text>
            <Text style={{ color: colors.textMuted, fontWeight: '700' }}>{index + 1}/{quiz.questions.length}</Text>
          </View>
          <ProgressBar ratio={(index + (phase === 'feedback' ? 1 : 0)) / quiz.questions.length} color={accent} />
        </View>
        <TimerRing remainingMs={remainingMs} totalMs={totalMs} color={accent} size={56} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[styles.score, { color: colors.textMuted }]}>{score} pts</Text>
        <Text style={[styles.question, { color: colors.text }]} accessibilityRole="header">{question.text}</Text>

        <View style={{ gap: 10 }}>
          {question.options.map((o, i) => {
            const s = optionStyle(o.id);
            const isCorrectOne = phase === 'feedback' && feedback?.correctOptionId === o.id;
            const isWrongPick = phase === 'feedback' && o.id === selected && !feedback?.isCorrect;
            return (
              <Pressable
                key={o.id}
                disabled={phase !== 'answering'}
                onPress={() => submit(o.id)}
                accessibilityRole="button"
                accessibilityLabel={`Réponse ${String.fromCharCode(65 + i)} : ${o.text}${isCorrectOne ? ', bonne réponse' : isWrongPick ? ', votre réponse, fausse' : ''}`}
                style={({ pressed }) => [styles.option, { backgroundColor: s.bg, borderColor: s.border, opacity: pressed ? 0.85 : 1 }]}
              >
                <Text style={[styles.letter, { color: s.border === colors.border ? colors.textMuted : s.border }]}>
                  {isCorrectOne ? '✓' : isWrongPick ? '✗' : String.fromCharCode(65 + i)}
                </Text>
                <Text style={[styles.optionText, { color: s.fg }]}>{o.text}</Text>
              </Pressable>
            );
          })}
        </View>
        {phase === 'checking' && !actionError && <Body muted style={{ textAlign: 'center' }}>Vérification…</Body>}
        {actionError && phase === 'checking' && (
          <View style={{ gap: 8 }}>
            <Text style={{ color: colors.danger, textAlign: 'center' }}>{actionError}</Text>
            <Button label="Réessayer" onPress={() => submit(selected)} />
          </View>
        )}
      </ScrollView>

      {/* Correction overlay (design screen 7) */}
      {(phase === 'feedback' || phase === 'finishing') && feedback && (
        <View
          style={[styles.feedback, { backgroundColor: feedback.isCorrect ? colors.successBg : colors.dangerBg, borderColor: feedback.isCorrect ? colors.success : colors.danger }]}
          accessibilityLiveRegion="polite"
        >
          <View style={styles.feedbackHead}>
            <Text style={[styles.feedbackTitle, { color: feedback.isCorrect ? colors.success : colors.danger }]}>
              {feedback.isCorrect ? `Bonne réponse ! +${feedback.points}` : selected === null ? 'Temps écoulé !' : 'Mauvaise réponse'}
            </Text>
            <Pressable
              onPress={() => setReportFor(question.id)}
              disabled={reported.has(question.id)}
              accessibilityRole="button"
              hitSlop={8}
              style={styles.reportBtn}
            >
              <Text style={{ color: colors.textMuted, fontWeight: '600' }}>{reported.has(question.id) ? 'Signalée ✓' : '⚑ Signaler'}</Text>
            </Pressable>
          </View>
          <Text style={{ color: colors.text, fontSize: 15, lineHeight: 21 }}>{feedback.explanation}</Text>
          {actionError && <Text style={{ color: colors.danger }}>{actionError}</Text>}
          <Button label={isLast ? 'Voir le résultat' : 'Suivant'} onPress={next} loading={phase === 'finishing'} color={accent} />
        </View>
      )}

      <ReportModal
        questionId={reportFor}
        onClose={(sent) => {
          if (sent && reportFor) setReported(new Set(reported).add(reportFor));
          setReportFor(null);
          if (sent) Alert.alert('Merci !', 'Votre signalement a été envoyé aux administrateurs.');
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 8 },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  content: { padding: 16, gap: 20, paddingBottom: 260 },
  score: { textAlign: 'right', fontWeight: '700' },
  question: { fontSize: 22, fontWeight: '700', lineHeight: 30 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, borderWidth: 2, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 12 },
  letter: { width: 24, fontWeight: '800', fontSize: 16, textAlign: 'center' },
  optionText: { flex: 1, fontSize: 16, lineHeight: 22 },
  feedback: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 20, paddingBottom: 32, gap: 12, borderTopWidth: 2, borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  feedbackHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  feedbackTitle: { fontSize: 20, fontWeight: '800', flexShrink: 1 },
  reportBtn: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
});
