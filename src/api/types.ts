// Types shared by the app and the API layer.
// Names follow the domain model in the design document (section 4).

export type TopicId = 'networks' | 'programming' | 'cybersecurity';
export type Difficulty = 'EASY' | 'MEDIUM' | 'HARD';
export type Role = 'PLAYER' | 'ADMIN';
export type SessionStatus = 'IN_PROGRESS' | 'COMPLETED' | 'ABANDONED';
export type Period = 'week' | 'all';
export type LeaderboardTopic = TopicId | 'all';

export interface User {
  id: string;
  username: string;
  email: string;
  avatar: string; // an emoji in v1
  role: Role;
  xp: number;
  level: number;
  createdAt: string;
}

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  user: User;
}

export interface Topic {
  id: TopicId;
  name: string;
  description: string;
  icon: string;
  questionCount: number;
}

/** A question as the player sees it: the correct option is never included. */
export interface PublicQuestion {
  id: string;
  text: string;
  difficulty: Difficulty;
  options: { id: string; text: string }[];
}

export interface StartQuizResponse {
  sessionId: string;
  topicId: TopicId | 'daily';
  difficulty: Difficulty;
  timeLimitSec: number;
  questions: PublicQuestion[];
}

export interface AnswerFeedback {
  isCorrect: boolean;
  correctOptionId: string;
  explanation: string;
  points: number;
}

export interface Badge {
  code: string;
  name: string;
  description: string;
  icon: string;
}

export interface ReviewItem {
  questionId: string;
  text: string;
  options: { id: string; text: string }[];
  selectedOptionId: string | null;
  correctOptionId: string;
  isCorrect: boolean;
  explanation: string;
}

export interface QuizResult {
  sessionId: string;
  topicId: TopicId | 'daily';
  difficulty: Difficulty;
  score: number;
  correctCount: number;
  totalQuestions: number;
  accuracy: number; // 0..100
  xpGained: number;
  level: number;
  leveledUp: boolean;
  newBadges: Badge[];
  review: ReviewItem[];
}

export interface HistoryItem {
  sessionId: string;
  topicId: TopicId | 'daily';
  difficulty: Difficulty;
  status: SessionStatus;
  score: number;
  correctCount: number;
  totalQuestions: number;
  finishedAt: string | null;
  startedAt: string;
}

export interface TopicStats {
  topicId: TopicId;
  quizzesPlayed: number;
  accuracy: number;
  bestScore: number;
}

export interface UserStats {
  quizzesPlayed: number;
  accuracy: number;
  dailyStreak: number;
  byTopic: TopicStats[];
  badges: (Badge & { earned: boolean; earnedAt: string | null })[];
  dailyDoneToday: boolean;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  username: string;
  avatar: string;
  score: number;
  isMe: boolean;
}

export interface LeaderboardResponse {
  entries: LeaderboardEntry[];
  me: LeaderboardEntry | null;
}

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}
