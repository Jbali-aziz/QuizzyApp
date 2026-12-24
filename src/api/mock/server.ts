// A local stand-in for the NestJS REST API described in the design (section 9.2).
// It answers the same routes with the same JSON, so the app can later talk to a real
// server by setting EXPO_PUBLIC_API_URL, without changing any screen.
//
// Like the real server, it never sends a correct answer before the player has answered,
// and it computes score / XP / badges itself from the recorded answers. (Here it runs on
// the phone, so this only demonstrates the contract: real anti-cheat needs the real server.)

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';

import {
  ApiError,
  type AnswerFeedback,
  type AuthResponse,
  type Badge,
  type Difficulty,
  type HistoryItem,
  type LeaderboardEntry,
  type LeaderboardResponse,
  type LeaderboardTopic,
  type Period,
  type PublicQuestion,
  type QuizResult,
  type ReviewItem,
  type SessionStatus,
  type StartQuizResponse,
  type Topic,
  type TopicId,
  type User,
  type UserStats,
} from '../types';
import { QUESTION_BANK } from './questions';
import {
  ACCESS_TOKEN_TTL_MS,
  BADGES,
  LOCKOUT_MS,
  MAX_LOGIN_ATTEMPTS,
  QUESTIONS_PER_QUIZ,
  REFRESH_TOKEN_TTL_MS,
  SESSION_TIMEOUT_MS,
  TIME_LIMIT_SEC,
  dayKey,
  hashString,
  isBadgeEarned,
  isoWeekKey,
  levelForXp,
  pointsFor,
  seededRandom,
  shuffle,
  streakFromDays,
} from './rules';

// ---------- Static content (categories + questions tables) ----------

const TOPICS: Omit<Topic, 'questionCount'>[] = [
  { id: 'networks', name: 'Réseaux', description: 'Modèle OSI, TCP/IP, adressage, routage et protocoles.', icon: '🌐' },
  { id: 'programming', name: 'Programmation', description: 'Algorithmes, structures de données, langages et bonnes pratiques.', icon: '💻' },
  { id: 'cybersecurity', name: 'Cybersécurité', description: 'Menaces, chiffrement, OWASP, pare-feu et bonnes pratiques.', icon: '🛡️' },
];

interface StoredQuestion {
  id: string;
  topicId: TopicId;
  difficulty: Difficulty;
  text: string;
  explanation: string;
  options: { id: string; text: string }[];
  correctOptionId: string;
}

const QUESTIONS: StoredQuestion[] = (Object.keys(QUESTION_BANK) as TopicId[]).flatMap((topicId) =>
  (Object.keys(QUESTION_BANK[topicId]) as Difficulty[]).flatMap((difficulty) =>
    QUESTION_BANK[topicId][difficulty].map(([text, options, correct, explanation], i) => {
      const id = `${topicId}-${difficulty.toLowerCase()}-${i + 1}`;
      return {
        id,
        topicId,
        difficulty,
        text,
        explanation,
        options: options.map((o, j) => ({ id: `${id}-o${j + 1}`, text: o })),
        correctOptionId: `${id}-o${correct + 1}`,
      };
    }),
  ),
);
const QUESTION_BY_ID = new Map(QUESTIONS.map((q) => [q.id, q]));

// ---------- Persisted tables ----------

interface DbUser extends User {
  passwordHash: string;
  salt: string;
  isBlocked: boolean;
  failedLogins: number;
  lockedUntil: number | null;
}

interface DbSession {
  id: string;
  userId: string;
  topicId: TopicId | 'daily';
  difficulty: Difficulty;
  status: SessionStatus;
  score: number;
  correctCount: number;
  totalQuestions: number;
  questionIds: string[];
  timeLimitSec: number;
  startedAt: string;
  lastActivityAt: string;
  finishedAt: string | null;
}

interface DbAnswer {
  sessionId: string;
  questionId: string;
  optionId: string | null;
  isCorrect: boolean;
  timeTakenMs: number;
  points: number;
  answeredAt: string;
}

interface DbToken {
  userId: string;
  type: 'access' | 'refresh';
  expiresAt: number;
}

interface Db {
  users: DbUser[];
  sessions: DbSession[];
  answers: DbAnswer[];
  userBadges: { userId: string; code: string; earnedAt: string }[];
  reports: { id: string; userId: string; questionId: string; reason: string; comment: string; status: 'OPEN'; createdAt: string }[];
  tokens: Record<string, DbToken>;
}

const STORAGE_KEY = 'quizzy.mockdb.v1';
let db: Db | null = null;

async function load(): Promise<Db> {
  if (db) return db;
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  db = raw ? (JSON.parse(raw) as Db) : { users: [], sessions: [], answers: [], userBadges: [], reports: [], tokens: {} };
  return db;
}

async function save(): Promise<void> {
  if (db) await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

// ---------- Helpers ----------

const now = () => new Date();
const iso = () => now().toISOString();

async function hashPassword(password: string, salt: string): Promise<string> {
  // The real API uses bcrypt (design 2.3). SHA-256 + salt is enough for a local mock.
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${salt}:${password}`);
}

function publicUser(u: DbUser): User {
  const { id, username, email, avatar, role, xp, level, createdAt } = u;
  return { id, username, email, avatar, role, xp, level, createdAt };
}

function issueTokens(d: Db, userId: string): { accessToken: string; refreshToken: string } {
  const t = Date.now();
  // Drop expired tokens so the table does not grow forever.
  for (const [k, v] of Object.entries(d.tokens)) if (v.expiresAt < t) delete d.tokens[k];
  const accessToken = Crypto.randomUUID();
  const refreshToken = Crypto.randomUUID();
  d.tokens[accessToken] = { userId, type: 'access', expiresAt: t + ACCESS_TOKEN_TTL_MS };
  d.tokens[refreshToken] = { userId, type: 'refresh', expiresAt: t + REFRESH_TOKEN_TTL_MS };
  return { accessToken, refreshToken };
}

function requireUser(d: Db, token: string | null): DbUser {
  const entry = token ? d.tokens[token] : undefined;
  if (!entry || entry.type !== 'access' || entry.expiresAt < Date.now()) throw new ApiError(401, 'Session expirée');
  const user = d.users.find((u) => u.id === entry.userId);
  if (!user) throw new ApiError(401, 'Utilisateur introuvable');
  if (user.isBlocked) throw new ApiError(403, 'Compte bloqué');
  return user;
}

function toPublicQuestion(q: StoredQuestion): PublicQuestion {
  return { id: q.id, text: q.text, difficulty: q.difficulty, options: shuffle(q.options) };
}

/** Marks sessions left IN_PROGRESS for more than 30 minutes as ABANDONED (design CU-02, 5a). */
function expireSessions(d: Db): void {
  const limit = Date.now() - SESSION_TIMEOUT_MS;
  for (const s of d.sessions) {
    if (s.status === 'IN_PROGRESS' && new Date(s.lastActivityAt).getTime() < limit) s.status = 'ABANDONED';
  }
}

function completedSessions(d: Db, userId: string): DbSession[] {
  return d.sessions.filter((s) => s.userId === userId && s.status === 'COMPLETED');
}

function dailyStreak(d: Db, userId: string): number {
  const days = new Set(completedSessions(d, userId).map((s) => dayKey(new Date(s.finishedAt!))));
  return streakFromDays(days, now());
}

function reviewFor(d: Db, session: DbSession): ReviewItem[] {
  return session.questionIds.map((qid) => {
    const q = QUESTION_BY_ID.get(qid)!;
    const a = d.answers.find((x) => x.sessionId === session.id && x.questionId === qid);
    return {
      questionId: qid,
      text: q.text,
      options: q.options,
      selectedOptionId: a?.optionId ?? null,
      correctOptionId: q.correctOptionId,
      isCorrect: a?.isCorrect ?? false,
      explanation: q.explanation,
    };
  });
}

function validEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// ---------- Leaderboard bots (so the board is not empty on a fresh install) ----------

const BOTS = [
  ['Yasmine', '🦊'], ['Karim', '🐼'], ['Lina', '🦉'], ['Omar', '🐯'], ['Sarra', '🐬'], ['Mehdi', '🦁'],
  ['Ines', '🐨'], ['Amine', '🐸'], ['Nour', '🦄'], ['Youssef', '🐺'], ['Salma', '🐙'], ['Hedi', '🦅'],
] as const;

function botScore(botIndex: number, topic: TopicId, period: Period): number {
  const week = isoWeekKey(now());
  const rand = seededRandom(hashString(`${botIndex}:${topic}:${period}:${period === 'week' ? week : ''}`));
  return period === 'week' ? Math.round(rand() * 450) : Math.round(800 + rand() * 4200);
}

// ---------- Route handlers ----------

type Handler = (ctx: { body: any; token: string | null; params: Record<string, string>; query: Query }) => Promise<unknown>;
type Query = { get(key: string): string | null };

function parseQuery(search: string): Query {
  const map = new Map<string, string>();
  for (const part of search.split('&')) {
    if (!part) continue;
    const [k, v = ''] = part.split('=');
    map.set(decodeURIComponent(k), decodeURIComponent(v.replace(/\+/g, ' ')));
  }
  return { get: (key) => map.get(key) ?? null };
}

const routes: { method: string; pattern: RegExp; keys: string[]; handler: Handler }[] = [];

function route(method: string, path: string, handler: Handler) {
  const keys: string[] = [];
  const pattern = new RegExp(
    '^' + path.replace(/:(\w+)/g, (_, k: string) => { keys.push(k); return '([^/]+)'; }) + '$',
  );
  routes.push({ method, pattern, keys, handler });
}

// --- Auth (CU-01) ---

route('POST', '/auth/register', async ({ body }) => {
  const d = await load();
  const username = String(body?.username ?? '').trim();
  const email = String(body?.email ?? '').trim().toLowerCase();
  const password = String(body?.password ?? '');
  if (username.length < 3) throw new ApiError(400, 'Le nom doit contenir au moins 3 caractères.');
  if (!validEmail(email)) throw new ApiError(400, 'Adresse e-mail invalide.');
  if (password.length < 8) throw new ApiError(400, 'Le mot de passe doit contenir au moins 8 caractères.');
  if (d.users.some((u) => u.email === email)) throw new ApiError(409, 'Un compte existe déjà avec cet e-mail.');
  const salt = Crypto.randomUUID();
  const user: DbUser = {
    id: Crypto.randomUUID(),
    username,
    email,
    avatar: '🙂',
    role: 'PLAYER',
    xp: 0,
    level: 1,
    createdAt: iso(),
    passwordHash: await hashPassword(password, salt),
    salt,
    isBlocked: false,
    failedLogins: 0,
    lockedUntil: null,
  };
  d.users.push(user);
  const tokens = issueTokens(d, user.id);
  await save();
  return { ...tokens, user: publicUser(user) } satisfies AuthResponse;
});

route('POST', '/auth/login', async ({ body }) => {
  const d = await load();
  const email = String(body?.email ?? '').trim().toLowerCase();
  const password = String(body?.password ?? '');
  const user = d.users.find((u) => u.email === email);
  if (!user) throw new ApiError(401, 'Identifiants invalides.');
  if (user.lockedUntil && user.lockedUntil > Date.now()) {
    const min = Math.ceil((user.lockedUntil - Date.now()) / 60000);
    throw new ApiError(429, `Trop de tentatives. Réessayez dans ${min} min.`);
  }
  if ((await hashPassword(password, user.salt)) !== user.passwordHash) {
    user.failedLogins += 1;
    if (user.failedLogins >= MAX_LOGIN_ATTEMPTS) {
      user.lockedUntil = Date.now() + LOCKOUT_MS;
      user.failedLogins = 0;
    }
    await save();
    throw new ApiError(401, 'Identifiants invalides.');
  }
  if (user.isBlocked) throw new ApiError(403, 'Ce compte a été bloqué.');
  user.failedLogins = 0;
  user.lockedUntil = null;
  const tokens = issueTokens(d, user.id);
  await save();
  return { ...tokens, user: publicUser(user) } satisfies AuthResponse;
});

route('POST', '/auth/google', async () => {
  throw new ApiError(501, 'La connexion Google nécessite le vrai serveur (vérification du jeton Google).');
});

route('POST', '/auth/refresh', async ({ body }) => {
  const d = await load();
  const entry = d.tokens[String(body?.refreshToken ?? '')];
  if (!entry || entry.type !== 'refresh' || entry.expiresAt < Date.now()) throw new ApiError(401, 'Session expirée');
  delete d.tokens[String(body.refreshToken)]; // rotate refresh tokens
  const user = d.users.find((u) => u.id === entry.userId);
  if (!user) throw new ApiError(401, 'Utilisateur introuvable');
  const tokens = issueTokens(d, user.id);
  await save();
  return { ...tokens, user: publicUser(user) } satisfies AuthResponse;
});

route('POST', '/auth/logout', async ({ body, token }) => {
  const d = await load();
  if (token) delete d.tokens[token];
  if (body?.refreshToken) delete d.tokens[String(body.refreshToken)];
  await save();
  return { ok: true };
});

// --- Topics ---

route('GET', '/topics', async ({ token }) => {
  const d = await load();
  requireUser(d, token);
  return TOPICS.map((t) => ({ ...t, questionCount: QUESTIONS.filter((q) => q.topicId === t.id).length })) satisfies Topic[];
});

// --- Quiz (CU-02, sequence diagram 5.1) ---

function startSession(d: Db, user: DbUser, topicId: TopicId | 'daily', difficulty: Difficulty, pool: StoredQuestion[]): StartQuizResponse {
  expireSessions(d);
  // Only one quiz at a time: an unfinished one is abandoned.
  for (const s of d.sessions) if (s.userId === user.id && s.status === 'IN_PROGRESS') s.status = 'ABANDONED';
  const picked = shuffle(pool).slice(0, QUESTIONS_PER_QUIZ);
  const session: DbSession = {
    id: Crypto.randomUUID(),
    userId: user.id,
    topicId,
    difficulty,
    status: 'IN_PROGRESS',
    score: 0,
    correctCount: 0,
    totalQuestions: picked.length,
    questionIds: picked.map((q) => q.id),
    timeLimitSec: TIME_LIMIT_SEC,
    startedAt: iso(),
    lastActivityAt: iso(),
    finishedAt: null,
  };
  d.sessions.push(session);
  return { sessionId: session.id, topicId, difficulty, timeLimitSec: TIME_LIMIT_SEC, questions: picked.map(toPublicQuestion) };
}

route('POST', '/quizzes', async ({ body, token }) => {
  const d = await load();
  const user = requireUser(d, token);
  const topicId = body?.topicId as TopicId;
  const difficulty = body?.difficulty as Difficulty;
  if (!TOPICS.some((t) => t.id === topicId)) throw new ApiError(400, 'Thème inconnu.');
  if (!['EASY', 'MEDIUM', 'HARD'].includes(difficulty)) throw new ApiError(400, 'Difficulté inconnue.');
  const pool = QUESTIONS.filter((q) => q.topicId === topicId && q.difficulty === difficulty);
  const res = startSession(d, user, topicId, difficulty, pool);
  await save();
  return res;
});

route('POST', '/quizzes/daily', async ({ token }) => {
  const d = await load();
  const user = requireUser(d, token);
  const today = dayKey(now());
  const done = completedSessions(d, user.id).some((s) => s.topicId === 'daily' && dayKey(new Date(s.finishedAt!)) === today);
  if (done) throw new ApiError(409, 'Défi du jour déjà terminé. Revenez demain !');
  // Same questions for everyone today: a seeded shuffle of all MEDIUM questions.
  const rand = seededRandom(hashString(today));
  const pool = shuffle(QUESTIONS.filter((q) => q.difficulty === 'MEDIUM'), rand).slice(0, QUESTIONS_PER_QUIZ);
  const res = startSession(d, user, 'daily', 'MEDIUM', pool);
  await save();
  return res;
});

function requireSession(d: Db, user: DbUser, id: string): DbSession {
  const s = d.sessions.find((x) => x.id === id && x.userId === user.id);
  if (!s) throw new ApiError(404, 'Session introuvable.');
  return s;
}

route('POST', '/quizzes/:id/answers/:questionId', async ({ body, token, params }) => {
  const d = await load();
  const user = requireUser(d, token);
  expireSessions(d);
  const session = requireSession(d, user, params.id);
  if (session.status !== 'IN_PROGRESS') throw new ApiError(409, 'Cette session est terminée.');
  if (!session.questionIds.includes(params.questionId)) throw new ApiError(400, 'Question hors de la session.');
  if (d.answers.some((a) => a.sessionId === session.id && a.questionId === params.questionId)) {
    throw new ApiError(409, 'Question déjà répondue.');
  }
  const q = QUESTION_BY_ID.get(params.questionId)!;
  const optionId: string | null = body?.optionId ?? null; // null = time ran out
  const timeTakenMs = Math.max(0, Number(body?.timeTakenMs) || 0);
  const inTime = timeTakenMs <= session.timeLimitSec * 1000 + 1000; // 1 s of network tolerance
  const isCorrect = inTime && optionId === q.correctOptionId;
  const points = pointsFor(isCorrect, timeTakenMs, session.timeLimitSec);
  d.answers.push({ sessionId: session.id, questionId: q.id, optionId, isCorrect, timeTakenMs, points, answeredAt: iso() });
  session.lastActivityAt = iso();
  await save();
  return { isCorrect, correctOptionId: q.correctOptionId, explanation: q.explanation, points } satisfies AnswerFeedback;
});

route('POST', '/quizzes/:id/finish', async ({ token, params }) => {
  const d = await load();
  const user = requireUser(d, token);
  const session = requireSession(d, user, params.id);
  if (session.status !== 'IN_PROGRESS') throw new ApiError(409, 'Cette session est déjà terminée.');
  const answers = d.answers.filter((a) => a.sessionId === session.id);
  // Questions never answered (e.g. app killed) count as wrong.
  session.score = answers.reduce((sum, a) => sum + a.points, 0);
  session.correctCount = answers.filter((a) => a.isCorrect).length;
  session.status = 'COMPLETED';
  session.finishedAt = iso();

  const oldLevel = user.level;
  user.xp += session.score; // XP = score
  user.level = levelForXp(user.xp);

  // Award badges.
  const done = completedSessions(d, user.id);
  const ctx = {
    quizzesPlayed: done.length,
    perfectQuizzes: done.filter((s) => s.correctCount === s.totalQuestions).length,
    xp: user.xp,
    topicsPlayed: new Set(done.map((s) => s.topicId).filter((t) => t !== 'daily')).size,
    dailyStreak: dailyStreak(d, user.id),
  };
  const owned = new Set(d.userBadges.filter((b) => b.userId === user.id).map((b) => b.code));
  const newBadges: Badge[] = [];
  for (const b of BADGES) {
    if (!owned.has(b.code) && isBadgeEarned(b, ctx)) {
      d.userBadges.push({ userId: user.id, code: b.code, earnedAt: iso() });
      newBadges.push({ code: b.code, name: b.name, description: b.description, icon: b.icon });
    }
  }
  await save();
  return {
    sessionId: session.id,
    topicId: session.topicId,
    difficulty: session.difficulty,
    score: session.score,
    correctCount: session.correctCount,
    totalQuestions: session.totalQuestions,
    accuracy: Math.round((100 * session.correctCount) / session.totalQuestions),
    xpGained: session.score,
    level: user.level,
    leveledUp: user.level > oldLevel,
    newBadges,
    review: reviewFor(d, session),
  } satisfies QuizResult;
});

route('POST', '/quizzes/:id/abandon', async ({ token, params }) => {
  const d = await load();
  const user = requireUser(d, token);
  const session = requireSession(d, user, params.id);
  if (session.status === 'IN_PROGRESS') {
    session.status = 'ABANDONED';
    session.finishedAt = iso();
    await save();
  }
  return { ok: true };
});

route('GET', '/quizzes/:id/review', async ({ token, params }) => {
  const d = await load();
  const user = requireUser(d, token);
  const session = requireSession(d, user, params.id);
  if (session.status !== 'COMPLETED') throw new ApiError(409, 'Révision disponible uniquement pour les quiz terminés.');
  return { session: historyItem(session), review: reviewFor(d, session) };
});

// --- Users ---

function historyItem(s: DbSession): HistoryItem {
  return {
    sessionId: s.id,
    topicId: s.topicId,
    difficulty: s.difficulty,
    status: s.status,
    score: s.score,
    correctCount: s.correctCount,
    totalQuestions: s.totalQuestions,
    finishedAt: s.finishedAt,
    startedAt: s.startedAt,
  };
}

route('GET', '/users/me', async ({ token }) => publicUser(requireUser(await load(), token)));

route('PATCH', '/users/me', async ({ body, token }) => {
  const d = await load();
  const user = requireUser(d, token);
  if (body?.username !== undefined) {
    const username = String(body.username).trim();
    if (username.length < 3) throw new ApiError(400, 'Le nom doit contenir au moins 3 caractères.');
    user.username = username;
  }
  if (body?.avatar !== undefined) user.avatar = String(body.avatar).slice(0, 8);
  await save();
  return publicUser(user);
});

route('DELETE', '/users/me', async ({ token }) => {
  const d = await load();
  const user = requireUser(d, token);
  const sessionIds = new Set(d.sessions.filter((s) => s.userId === user.id).map((s) => s.id));
  d.users = d.users.filter((u) => u.id !== user.id);
  d.sessions = d.sessions.filter((s) => s.userId !== user.id);
  d.answers = d.answers.filter((a) => !sessionIds.has(a.sessionId));
  d.userBadges = d.userBadges.filter((b) => b.userId !== user.id);
  d.reports = d.reports.filter((r) => r.userId !== user.id);
  for (const [k, v] of Object.entries(d.tokens)) if (v.userId === user.id) delete d.tokens[k];
  await save();
  return { ok: true };
});

route('GET', '/users/me/history', async ({ token, query }) => {
  const d = await load();
  const user = requireUser(d, token);
  expireSessions(d);
  const page = Math.max(1, Number(query.get('page')) || 1);
  const pageSize = 20;
  const all = d.sessions
    .filter((s) => s.userId === user.id && s.status !== 'IN_PROGRESS')
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  return { items: all.slice((page - 1) * pageSize, page * pageSize).map(historyItem), total: all.length, page };
});

route('GET', '/users/me/stats', async ({ token }) => {
  const d = await load();
  const user = requireUser(d, token);
  const done = completedSessions(d, user.id);
  const totalQ = done.reduce((n, s) => n + s.totalQuestions, 0);
  const totalOk = done.reduce((n, s) => n + s.correctCount, 0);
  const owned = new Map(d.userBadges.filter((b) => b.userId === user.id).map((b) => [b.code, b.earnedAt]));
  const today = dayKey(now());
  return {
    quizzesPlayed: done.length,
    accuracy: totalQ ? Math.round((100 * totalOk) / totalQ) : 0,
    dailyStreak: dailyStreak(d, user.id),
    dailyDoneToday: done.some((s) => s.topicId === 'daily' && dayKey(new Date(s.finishedAt!)) === today),
    byTopic: TOPICS.map((t) => {
      const ss = done.filter((s) => s.topicId === t.id);
      const q = ss.reduce((n, s) => n + s.totalQuestions, 0);
      const ok = ss.reduce((n, s) => n + s.correctCount, 0);
      return { topicId: t.id, quizzesPlayed: ss.length, accuracy: q ? Math.round((100 * ok) / q) : 0, bestScore: Math.max(0, ...ss.map((s) => s.score)) };
    }),
    badges: BADGES.map((b) => ({
      code: b.code, name: b.name, description: b.description, icon: b.icon,
      earned: owned.has(b.code), earnedAt: owned.get(b.code) ?? null,
    })),
  } satisfies UserStats;
});

// --- Leaderboard (design 7: weekly + all-time, global or per topic) ---

route('GET', '/leaderboard', async ({ token, query }) => {
  const d = await load();
  const me = requireUser(d, token);
  const topic = (query.get('topic') ?? 'all') as LeaderboardTopic;
  const period = (query.get('period') ?? 'week') as Period;
  const week = isoWeekKey(now());

  const totals = new Map<string, number>();
  for (const s of d.sessions) {
    if (s.status !== 'COMPLETED') continue;
    if (topic !== 'all' && s.topicId !== topic) continue; // the daily challenge counts only globally
    if (period === 'week' && isoWeekKey(new Date(s.finishedAt!)) !== week) continue;
    totals.set(s.userId, (totals.get(s.userId) ?? 0) + s.score);
  }

  const rows: Omit<LeaderboardEntry, 'rank'>[] = [];
  for (const u of d.users) {
    if (u.isBlocked) continue;
    const score = totals.get(u.id) ?? 0;
    if (score > 0 || u.id === me.id) rows.push({ userId: u.id, username: u.username, avatar: u.avatar, score, isMe: u.id === me.id });
  }
  BOTS.forEach(([name, avatar], i) => {
    const topics: TopicId[] = topic === 'all' ? ['networks', 'programming', 'cybersecurity'] : [topic];
    const score = topics.reduce((n, t) => n + botScore(i, t, period), 0);
    rows.push({ userId: `bot-${i}`, username: name, avatar, score, isMe: false });
  });

  rows.sort((a, b) => b.score - a.score || a.username.localeCompare(b.username));
  const ranked: LeaderboardEntry[] = rows.map((r, i) => ({ ...r, rank: i + 1 }));
  return { entries: ranked.slice(0, 100), me: ranked.find((r) => r.isMe) ?? null } satisfies LeaderboardResponse;
});

// --- Reports (BF-11) ---

route('POST', '/questions/:id/reports', async ({ body, token, params }) => {
  const d = await load();
  const user = requireUser(d, token);
  if (!QUESTION_BY_ID.has(params.id)) throw new ApiError(404, 'Question introuvable.');
  const reason = String(body?.reason ?? '').trim();
  if (!reason) throw new ApiError(400, 'Choisissez un motif.');
  d.reports.push({
    id: Crypto.randomUUID(), userId: user.id, questionId: params.id, reason,
    comment: String(body?.comment ?? '').slice(0, 500), status: 'OPEN', createdAt: iso(),
  });
  await save();
  return { ok: true };
});

// ---------- Entry point ----------

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function handleMockRequest(method: string, url: string, body: unknown, token: string | null): Promise<unknown> {
  await delay(120 + Math.random() * 180); // feel like a real network
  const [path, search = ''] = url.split('?');
  for (const r of routes) {
    if (r.method !== method) continue;
    const m = path.match(r.pattern);
    if (!m) continue;
    const params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
    // Clone so callers can never mutate the stored data by accident.
    const result = await r.handler({ body, token, params, query: parseQuery(search) });
    return JSON.parse(JSON.stringify(result));
  }
  throw new ApiError(404, `Route inconnue : ${method} ${path}`);
}
