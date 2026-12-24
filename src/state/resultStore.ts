// Hands the finished quiz result from the Quiz screen to the Result screen
// (too large to pass as a route parameter).
import type { QuizResult } from '@/api/types';

let lastResult: QuizResult | null = null;

export function setLastResult(result: QuizResult | null) {
  lastResult = result;
}

export function getLastResult(): QuizResult | null {
  return lastResult;
}
