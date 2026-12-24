# Quizzy — React Native (Expo) app

Mobile quiz app built from the design document *Quiz App — Mobile Application Design (Conception).pdf*:
timed multiple-choice quizzes on Networks, Programming and Cybersecurity, with scores, XP, levels, badges and leaderboards.

## Run it

```bash
npm install
npx expo start
```

Then scan the QR code with the **Expo Go** app on your phone (Android or iOS), on the same Wi-Fi network.
If your network blocks it, use `npx expo start --tunnel`.

| Command | What it does |
| --- | --- |
| `npm test` | Unit tests for the scoring, level, streak and badge rules, and checks on the question bank |
| `npm run typecheck` | TypeScript check |
| `npx expo lint` | Lint |

## Backend: demo mode vs real server

The design calls for a NestJS + PostgreSQL REST API. Until that server exists, the app runs on a **local mock server**
(`src/api/mock/server.ts`) that answers the same routes as section 9.2 of the design and stores data on the phone.

To use a real server, set its URL and restart Expo:

```bash
EXPO_PUBLIC_API_URL=https://your-api.example.com npx expo start
```

No screen needs to change: they all call `src/api/client.ts`, which sends requests either to the mock or to the URL above.

## Project structure

```
src/
  app/                    Screens (Expo Router: each file is a route)
    _layout.tsx           Providers + protected routes (signed in / signed out)
    onboarding.tsx        Screen 2
    login.tsx             Screen 3: sign in / sign up
    (tabs)/index.tsx      Screen 4: home (level, daily challenge, themes)
    (tabs)/leaderboard    Screen 9: week / all-time, by theme, podium, pinned rank
    (tabs)/profile        Screen 10: stats per theme, badges
    topic/[id].tsx        Screen 5: theme detail + difficulty
    quiz.tsx              Screens 6–7: quiz, 20 s timer, correction overlay, report
    result.tsx            Screen 8: score, accuracy, XP, badges, review
    history.tsx           Screen 11 (+ review/[id].tsx to review a past quiz)
    settings.tsx          Screen 12: theme, vibrations, logout, delete account
    edit-profile.tsx      Name and avatar
  api/
    client.ts             REST client: tokens in SecureStore, automatic refresh
    types.ts              Shared types (domain model, section 4)
    mock/server.ts        Local stand-in for the REST API
    mock/rules.ts         Scoring, levels, badges, ISO weeks (pure functions)
    mock/questions.ts     90 questions (3 themes × 3 difficulties × 10), in French
  components/             Buttons, cards, circular timer, review list, report sheet
  context/                Auth and settings (dark mode) state
  theme/colors.ts         Light/dark palettes, one color per theme
tests/rules.test.ts       Unit tests
```

## What the design specifies and how this build covers it

| Design | Status |
| --- | --- |
| 3 themes × 3 difficulties, 10 MCQs, 20 s timer, time-out = wrong | Done |
| Correction + explanation after each question | Done (the correct answer is only revealed after answering) |
| Score: 10 pts + speed bonus up to 5; XP = score; level = ⌊√(XP/100)⌋ + 1 | Done, unit-tested |
| Leaderboards: weekly / all-time, global / per theme | Done (demo players fill the board in mock mode) |
| History, stats per theme, badges, daily challenge, streak | Done |
| Report a question (BF-11) | Done |
| Sign up / sign in, 5 attempts then 5 min lockout, tokens in Keychain/Keystore | Done (mock) |
| Dark mode, 44 px+ touch targets, haptics | Done |
| Google Sign-In | Button present; needs the real server to verify the Google token |
| Password-reset e-mail, push reminders (FCM) | Need the real server |
| Arabic / English (RTL) | Not yet: the UI is in French only |
| Admin back-office, nightly import from QuizAPI.io / Open Trivia DB | Server-side parts, not in this app |
