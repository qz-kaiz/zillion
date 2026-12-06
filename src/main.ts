// Composition root: the only place that knows which concrete pieces are used.
import { SUPABASE_KEY, SUPABASE_URL } from './config';
import { questionBank } from './content';
import { pickQuestions } from './core/round';
import { createGameSession } from './core/session';
import { createBlendedRarityProvider } from './services/blendedRarity';
import { createPopularityRarityProvider } from './services/popularityRarity';
import { localPlayer } from './services/player';
import { createSupabaseRarityProvider } from './services/supabaseRarity';
import { mountApp } from './ui/app';
import { mountParty } from './ui/party/partyApp';
import { PartyController } from './services/partyController';
import { createLocalTransport } from './services/room';
import { createSupabaseTransport } from './services/supabaseRoom';
import './ui/styles.css';

const questions = questionBank.questions;
// Until a question has a few hundred real answers, the popularity estimate fills in.
const prior = createPopularityRarityProvider(questions);
const real = createSupabaseRarityProvider({ url: SUPABASE_URL, key: SUPABASE_KEY });
const rarity = createBlendedRarityProvider(real, prior, {
  onError: (err) => console.warn('[zillion] rarity backend unavailable, using estimates', err),
});
const player = localPlayer();

const root = document.querySelector<HTMLElement>('#app')!;
// Add ?local to the address to test Rocket Party across tabs on one device.
const localRooms = new URLSearchParams(location.search).has('local');

let stopSolo: (() => void) | null = null;

function solo() {
  stopSolo = mountApp(
    root,
    () => createGameSession(player, pickQuestions(questions, Date.now()), { questions, rarity, mode: 'solo' }),
    { onParty: party },
  );
}

function party() {
  stopSolo?.();
  stopSolo = null;
  mountParty(root, {
    controller: () =>
      new PartyController({
        questions,
        rarity,
        playerId: localRooms ? `${player.id.slice(0, 24)}${Math.random().toString(16).slice(2, 14).padEnd(12, '0')}` : player.id,
        transport: () => (localRooms ? createLocalTransport() : createSupabaseTransport(SUPABASE_URL, SUPABASE_KEY)),
      }),
    onExit: solo,
  });
}

solo();
