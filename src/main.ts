// Composition root: the only place that knows which concrete pieces are used.
import { SUPABASE_KEY, SUPABASE_URL } from './config';
import { questionBank } from './content';
import { pickQuestions } from './core/round';
import { createGameSession } from './core/session';
import { createBlendedRarityProvider } from './services/blendedRarity';
import { createFakeRarityProvider } from './services/fakeRarity';
import { localPlayer } from './services/player';
import { createSupabaseRarityProvider } from './services/supabaseRarity';
import { mountApp } from './ui/app';
import './ui/styles.css';

const questions = questionBank.questions;
// Until a question has a few hundred real answers, the seeded estimate fills in.
const prior = createFakeRarityProvider(questions);
const real = createSupabaseRarityProvider({ url: SUPABASE_URL, key: SUPABASE_KEY });
const rarity = createBlendedRarityProvider(real, prior, {
  onError: (err) => console.warn('[zillion] rarity backend unavailable, using estimates', err),
});
const player = localPlayer();

const root = document.querySelector<HTMLElement>('#app')!;
mountApp(root, () =>
  createGameSession(player, pickQuestions(questions, Date.now()), { questions, rarity, mode: 'solo' }),
);
