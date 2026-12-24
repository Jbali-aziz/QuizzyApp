// Unit tests for the scoring and badge rules (design section 11: "tests unitaires des règles de score et de badges").
// Run with: npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  BADGES,
  isBadgeEarned,
  isoWeekKey,
  levelForXp,
  levelProgress,
  pointsFor,
  shuffle,
  streakFromDays,
  xpForLevel,
} from '../src/api/mock/rules.ts';
import { QUESTION_BANK } from '../src/api/mock/questions.ts';

test('a wrong answer or a timeout gives 0 points', () => {
  assert.equal(pointsFor(false, 1000), 0);
  assert.equal(pointsFor(false, 25000), 0);
});

test('a correct answer gives 10 points plus a speed bonus of up to 5', () => {
  assert.equal(pointsFor(true, 0), 15); // instant answer
  assert.equal(pointsFor(true, 10000), 13); // half the time left: 10 + round(2.5)
  assert.equal(pointsFor(true, 20000), 10); // last moment: no bonus
  assert.equal(pointsFor(true, 30000), 10); // never below 10 when correct
});

test('level = floor(sqrt(XP / 100)) + 1', () => {
  assert.equal(levelForXp(0), 1);
  assert.equal(levelForXp(99), 1);
  assert.equal(levelForXp(100), 2);
  assert.equal(levelForXp(399), 2);
  assert.equal(levelForXp(400), 3);
  assert.equal(levelForXp(1600), 5);
  for (let level = 1; level < 20; level++) assert.equal(levelForXp(xpForLevel(level)), level);
});

test('level progress stays between 0 and 1', () => {
  const p = levelProgress(250); // level 2: 100..400
  assert.equal(p.level, 2);
  assert.equal(p.current, 150);
  assert.equal(p.needed, 300);
  assert.equal(p.ratio, 0.5);
});

test('ISO week keys', () => {
  assert.equal(isoWeekKey(new Date(2026, 10, 18)), '2026-W47'); // matches the design's example key
  assert.equal(isoWeekKey(new Date(2027, 0, 1)), '2026-W53'); // early January can belong to the previous year
  assert.equal(isoWeekKey(new Date(2026, 0, 1)), '2026-W01');
});

test('daily streak counts consecutive days ending today or yesterday', () => {
  const today = new Date(2026, 11, 3);
  assert.equal(streakFromDays(new Set(['2026-12-03', '2026-12-02', '2026-12-01']), today), 3);
  assert.equal(streakFromDays(new Set(['2026-12-02', '2026-12-01']), today), 2); // not played yet today
  assert.equal(streakFromDays(new Set(['2026-12-03', '2026-12-01']), today), 1); // gap
  assert.equal(streakFromDays(new Set(['2026-11-30']), today), 0);
});

test('badges', () => {
  const byCode = Object.fromEntries(BADGES.map((b) => [b.code, b]));
  const base = { quizzesPlayed: 0, perfectQuizzes: 0, xp: 0, topicsPlayed: 0, dailyStreak: 0 };
  assert.equal(isBadgeEarned(byCode.FIRST_QUIZ, base), false);
  assert.equal(isBadgeEarned(byCode.FIRST_QUIZ, { ...base, quizzesPlayed: 1 }), true);
  assert.equal(isBadgeEarned(byCode.PERFECT, { ...base, perfectQuizzes: 1 }), true);
  assert.equal(isBadgeEarned(byCode.EXPLORER, { ...base, topicsPlayed: 2 }), false);
  assert.equal(isBadgeEarned(byCode.EXPLORER, { ...base, topicsPlayed: 3 }), true);
  assert.equal(isBadgeEarned(byCode.LEVEL_5, { ...base, xp: 1599 }), false);
  assert.equal(isBadgeEarned(byCode.LEVEL_5, { ...base, xp: 1600 }), true);
});

test('shuffle keeps every element', () => {
  const items = [1, 2, 3, 4, 5, 6, 7, 8];
  assert.deepEqual([...shuffle(items)].sort(), items);
});

test('question bank: 10 valid MCQs per topic and difficulty, no duplicate options', () => {
  for (const [topic, levels] of Object.entries(QUESTION_BANK)) {
    for (const [difficulty, questions] of Object.entries(levels)) {
      assert.equal(questions.length, 10, `${topic}/${difficulty}`);
      for (const [text, options, correct, explanation] of questions) {
        assert.ok(text.trim() && explanation.trim(), text);
        assert.equal(options.length, 4, text);
        assert.equal(new Set(options).size, 4, `duplicate option in: ${text}`);
        assert.ok(correct >= 0 && correct < 4, text);
      }
    }
  }
});
