// HTTP client for the Quizzy REST API (design section 9.2).
//
// - With EXPO_PUBLIC_API_URL set, requests go to that server with fetch().
// - Without it, they go to the local mock server (src/api/mock/server.ts).
//
// Tokens live in SecureStore (Keychain / Keystore), as the design requires (CU-01).
// An expired access token is refreshed once with POST /auth/refresh, then the request is retried.

import * as SecureStore from 'expo-secure-store';

import { handleMockRequest } from './mock/server';
import {
  ApiError,
  type AnswerFeedback,
  type AuthResponse,
  type Difficulty,
  type HistoryItem,
  type LeaderboardResponse,
  type LeaderboardTopic,
  type Period,
  type QuizResult,
  type ReviewItem,
  type StartQuizResponse,
  type Topic,
  type TopicId,
  type User,
  type UserStats,
} from './types';

const API_URL = process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, '');
const TOKENS_KEY = 'quizzy.tokens';

interface Tokens {
  accessToken: string;
  refreshToken: string;
}

let tokens: Tokens | null = null;
let onSessionExpired: (() => void) | null = null;
let refreshing: Promise<boolean> | null = null;

export function setSessionExpiredHandler(handler: (() => void) | null) {
  onSessionExpired = handler;
}

export async function loadStoredTokens(): Promise<boolean> {
  try {
    const raw = await SecureStore.getItemAsync(TOKENS_KEY);
    tokens = raw ? (JSON.parse(raw) as Tokens) : null;
  } catch {
    tokens = null;
  }
  return tokens !== null;
}

async function storeTokens(next: Tokens | null) {
  tokens = next;
  if (next) await SecureStore.setItemAsync(TOKENS_KEY, JSON.stringify(next));
  else await SecureStore.deleteItemAsync(TOKENS_KEY);
}

async function send(method: string, path: string, body: unknown, token: string | null): Promise<unknown> {
  if (!API_URL) return handleMockRequest(method, path, body, token);

  let res: Response;
  try {
    res = await fetch(API_URL + path, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'Pas de connexion. Vérifiez votre réseau.');
  }
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, (data as { message?: string })?.message ?? `Erreur ${res.status}`);
  return data;
}

async function refreshTokens(): Promise<boolean> {
  if (!tokens) return false;
  // Several requests may fail at once: share one refresh call between them.
  refreshing ??= (async () => {
    try {
      const res = (await send('POST', '/auth/refresh', { refreshToken: tokens!.refreshToken }, null)) as AuthResponse;
      await storeTokens({ accessToken: res.accessToken, refreshToken: res.refreshToken });
      return true;
    } catch {
      return false;
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  try {
    return (await send(method, path, body, tokens?.accessToken ?? null)) as T;
  } catch (e) {
    if (!(e instanceof ApiError) || e.status !== 401 || !tokens) throw e;
    if (await refreshTokens()) return (await send(method, path, body, tokens.accessToken)) as T;
    await storeTokens(null);
    onSessionExpired?.();
    throw e;
  }
}

async function authenticate(path: string, body: unknown): Promise<User> {
  const res = (await send('POST', path, body, null)) as AuthResponse;
  await storeTokens({ accessToken: res.accessToken, refreshToken: res.refreshToken });
  return res.user;
}

export const api = {
  auth: {
    register: (username: string, email: string, password: string) =>
      authenticate('/auth/register', { username, email, password }),
    login: (email: string, password: string) => authenticate('/auth/login', { email, password }),
    google: (idToken: string) => authenticate('/auth/google', { idToken }),
    logout: async () => {
      try {
        await send('POST', '/auth/logout', { refreshToken: tokens?.refreshToken }, tokens?.accessToken ?? null);
      } catch {
        // Logging out locally is what matters.
      }
      await storeTokens(null);
    },
  },
  topics: () => request<Topic[]>('GET', '/topics'),
  quizzes: {
    start: (topicId: TopicId, difficulty: Difficulty) =>
      request<StartQuizResponse>('POST', '/quizzes', { topicId, difficulty }),
    startDaily: () => request<StartQuizResponse>('POST', '/quizzes/daily'),
    answer: (sessionId: string, questionId: string, optionId: string | null, timeTakenMs: number) =>
      request<AnswerFeedback>('POST', `/quizzes/${sessionId}/answers/${questionId}`, { optionId, timeTakenMs }),
    finish: (sessionId: string) => request<QuizResult>('POST', `/quizzes/${sessionId}/finish`),
    abandon: (sessionId: string) => request<{ ok: true }>('POST', `/quizzes/${sessionId}/abandon`),
    review: (sessionId: string) =>
      request<{ session: HistoryItem; review: ReviewItem[] }>('GET', `/quizzes/${sessionId}/review`),
  },
  users: {
    me: () => request<User>('GET', '/users/me'),
    update: (changes: { username?: string; avatar?: string }) => request<User>('PATCH', '/users/me', changes),
    deleteMe: async () => {
      await request('DELETE', '/users/me');
      await storeTokens(null);
    },
    history: (page = 1) =>
      request<{ items: HistoryItem[]; total: number; page: number }>('GET', `/users/me/history?page=${page}`),
    stats: () => request<UserStats>('GET', '/users/me/stats'),
  },
  leaderboard: (topic: LeaderboardTopic, period: Period) =>
    request<LeaderboardResponse>('GET', `/leaderboard?topic=${topic}&period=${period}`),
  reportQuestion: (questionId: string, reason: string, comment = '') =>
    request<{ ok: true }>('POST', `/questions/${questionId}/reports`, { reason, comment }),
};

export const isMockBackend = !API_URL;
