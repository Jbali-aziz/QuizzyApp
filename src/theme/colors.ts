import type { Difficulty, TopicId } from '@/api/types';

export interface Palette {
  background: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  text: string;
  textMuted: string;
  primary: string;
  onPrimary: string;
  success: string;
  successBg: string;
  danger: string;
  dangerBg: string;
  warning: string;
  gold: string;
  silver: string;
  bronze: string;
}

export const light: Palette = {
  background: '#F6F7FB',
  surface: '#FFFFFF',
  surfaceAlt: '#EEF0F6',
  border: '#DDE1EA',
  text: '#151826',
  textMuted: '#5D6478',
  primary: '#4F46E5',
  onPrimary: '#FFFFFF',
  success: '#15803D',
  successBg: '#DCFCE7',
  danger: '#B91C1C',
  dangerBg: '#FEE2E2',
  warning: '#B45309',
  gold: '#D4A017',
  silver: '#9CA3AF',
  bronze: '#B87333',
};

export const dark: Palette = {
  background: '#0E1018',
  surface: '#181B26',
  surfaceAlt: '#222634',
  border: '#2E3344',
  text: '#F1F3F9',
  textMuted: '#A0A7BA',
  primary: '#8B85FF',
  onPrimary: '#0E1018',
  success: '#4ADE80',
  successBg: '#123322',
  danger: '#F87171',
  dangerBg: '#3A1616',
  warning: '#FBBF24',
  gold: '#F2C94C',
  silver: '#C0C6D0',
  bronze: '#D49A6A',
};

/** One main color per theme, to recognise it at a glance (design section 10). */
export const topicColors: Record<TopicId | 'daily', { light: string; dark: string }> = {
  networks: { light: '#2563EB', dark: '#60A5FA' },
  programming: { light: '#7C3AED', dark: '#A78BFA' },
  cybersecurity: { light: '#047857', dark: '#34D399' },
  daily: { light: '#C2410C', dark: '#FB923C' },
};

export const difficultyLabels: Record<Difficulty, string> = {
  EASY: 'Facile',
  MEDIUM: 'Moyen',
  HARD: 'Difficile',
};

export const topicNames: Record<TopicId | 'daily', string> = {
  networks: 'Réseaux',
  programming: 'Programmation',
  cybersecurity: 'Cybersécurité',
  daily: 'Défi du jour',
};

export const topicIcons: Record<TopicId | 'daily', string> = {
  networks: '🌐',
  programming: '💻',
  cybersecurity: '🛡️',
  daily: '⚡',
};
