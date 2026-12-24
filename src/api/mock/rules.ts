// Game rules from the design document (section 7, "Règle de score (v1)").
// Pure functions, so they can be unit-tested and moved to the real server unchanged.

import type { Badge } from '../types';

export const QUESTIONS_PER_QUIZ = 10;
export const TIME_LIMIT_SEC = 20;
export const POINTS_PER_CORRECT = 10;
export const MAX_SPEED_BONUS = 5;
export const SESSION_TIMEOUT_MS = 30 * 60 * 1000; // IN_PROGRESS -> ABANDONED after 30 min
export const MAX_LOGIN_ATTEMPTS = 5;
export const LOCKOUT_MS = 5 * 60 * 1000;
export const ACCESS_TOKEN_TTL_MS = 15 * 60 * 1000;
export const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;

/** 10 points per correct answer + a speed bonus of up to 5 (5 × time left / time limit). */
export function pointsFor(isCorrect: boolean, timeTakenMs: number, limitSec = TIME_LIMIT_SEC): number {
  if (!isCorrect) return 0;
  const limitMs = limitSec * 1000;
  const left = Math.max(0, limitMs - Math.max(0, timeTakenMs));
  return POINTS_PER_CORRECT + Math.round((MAX_SPEED_BONUS * left) / limitMs);
}

/** level = floor(√(XP / 100)) + 1 */
export function levelForXp(xp: number): number {
  return Math.floor(Math.sqrt(Math.max(0, xp) / 100)) + 1;
}

/** XP needed to reach a level (inverse of levelForXp). */
export function xpForLevel(level: number): number {
  return 100 * (level - 1) ** 2;
}

/** Progress (0..1) from the current level to the next one. */
export function levelProgress(xp: number): { level: number; current: number; needed: number; ratio: number } {
  const level = levelForXp(xp);
  const start = xpForLevel(level);
  const end = xpForLevel(level + 1);
  return { level, current: xp - start, needed: end - start, ratio: (xp - start) / (end - start) };
}

/** ISO-8601 week key, e.g. "2026-W49" (used for weekly leaderboards). */
export function isoWeekKey(date: Date): string {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

/** Local calendar day, e.g. "2026-12-03" (used for the daily challenge and streaks). */
export function dayKey(date: Date): string {
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${m}-${d}`;
}

/** Number of consecutive days, ending today or yesterday, that appear in `days`. */
export function streakFromDays(days: Set<string>, today: Date): number {
  const cursor = new Date(today);
  if (!days.has(dayKey(cursor))) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (days.has(dayKey(cursor))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

// ---- Badges (design: badges.rule_type + threshold) ----

export type RuleType = 'QUIZZES_PLAYED' | 'PERFECT_QUIZ' | 'XP' | 'TOPICS_PLAYED' | 'DAILY_STREAK' | 'LEVEL';

export interface BadgeDefinition extends Badge {
  ruleType: RuleType;
  threshold: number;
}

export const BADGES: BadgeDefinition[] = [
  { code: 'FIRST_QUIZ', name: 'Premier pas', description: 'Terminer un premier quiz', icon: '🎯', ruleType: 'QUIZZES_PLAYED', threshold: 1 },
  { code: 'QUIZZES_10', name: 'Habitué', description: 'Terminer 10 quiz', icon: '🔟', ruleType: 'QUIZZES_PLAYED', threshold: 10 },
  { code: 'QUIZZES_50', name: 'Marathonien', description: 'Terminer 50 quiz', icon: '🏃', ruleType: 'QUIZZES_PLAYED', threshold: 50 },
  { code: 'PERFECT', name: 'Sans faute', description: 'Répondre juste à toutes les questions d’un quiz', icon: '💯', ruleType: 'PERFECT_QUIZ', threshold: 1 },
  { code: 'EXPLORER', name: 'Explorateur', description: 'Jouer dans les 3 thèmes', icon: '🧭', ruleType: 'TOPICS_PLAYED', threshold: 3 },
  { code: 'STREAK_3', name: 'Régulier', description: 'Jouer 3 jours de suite', icon: '🔥', ruleType: 'DAILY_STREAK', threshold: 3 },
  { code: 'LEVEL_5', name: 'Expert', description: 'Atteindre le niveau 5', icon: '🏅', ruleType: 'LEVEL', threshold: 5 },
];

export interface BadgeContext {
  quizzesPlayed: number;
  perfectQuizzes: number;
  xp: number;
  topicsPlayed: number;
  dailyStreak: number;
}

export function isBadgeEarned(badge: BadgeDefinition, ctx: BadgeContext): boolean {
  switch (badge.ruleType) {
    case 'QUIZZES_PLAYED':
      return ctx.quizzesPlayed >= badge.threshold;
    case 'PERFECT_QUIZ':
      return ctx.perfectQuizzes >= badge.threshold;
    case 'XP':
      return ctx.xp >= badge.threshold;
    case 'TOPICS_PLAYED':
      return ctx.topicsPlayed >= badge.threshold;
    case 'DAILY_STREAK':
      return ctx.dailyStreak >= badge.threshold;
    case 'LEVEL':
      return levelForXp(ctx.xp) >= badge.threshold;
  }
}

/** Small deterministic PRNG (mulberry32), used for shuffles in tests and for bot scores. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function shuffle<T>(items: T[], random: () => number = Math.random): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
