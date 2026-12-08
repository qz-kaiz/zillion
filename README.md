# Zillion

A browser-based trivia game where the **rarest valid answer wins**. Each round has 7 open-ended
questions with about 25 seconds each. Type any valid answer, and the fewer other players who gave
the same one, the more points you score.

## Develop

```sh
npm install
npm run dev        # local dev server
npm test           # unit tests (Vitest)
npm run build      # type-check + production build
```

## Layout

```
src/
  core/       pure game logic: model, normalize, match, scoring, round (no DOM, no network)
  services/   adapters to the outside world, e.g. RarityProvider (fake now, Supabase in Phase 2)
  ui/         screens and components; talks to core and services only through main.ts
  content/    genre JSON built from the question sheet (see docs/question-sheet.md)
  main.ts     composition root
tests/        Vitest unit tests
```

## Roadmap

1. Single-player round with local fake rarity data
2. Real backend (Supabase) storing answer counts and computing rarity
3. Daily mode: same 7 questions for everyone, one play per day
4. Party mode: rooms, shared timer, up to ~10 players

## Backend (Supabase)

Answers and counts live in Supabase. To set up a project, open its SQL editor and run
`supabase/migrations/001_answers.sql` once. The browser only uses the publishable key and can
only call two functions: `get_stats` and `submit_answer`.

Until a question has a few hundred real answers, rarity is blended with a seeded estimate
(`src/services/blendedRarity.ts`). If the backend is unreachable, the game falls back to the
estimate and keeps working.

## Usage dashboard

Anonymous usage events (visits, rounds, party games, errors) go to Supabase, and the owner reads
them at `/zillion/admin.html` (sample data at `/zillion/admin.html?demo`). Setup steps, what is
collected and how it is protected: [docs/analytics.md](docs/analytics.md).
