// Composition root: the only place that knows which concrete pieces are used.
import { SUPABASE_KEY, SUPABASE_URL } from './config';
import type { Question } from './core/model';
import type { RarityProvider } from './services/rarity';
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
import { mountSettings } from './ui/settingsPanel';
import { unlockAudioOnGesture } from './ui/sound';
import { installGlobalSounds } from './ui/audio/globalSounds';
import './ui/styles.css';

// The question bank is most of the code by size, so it loads in its own file
// while the start screen is already up. Nothing needs it until a game starts.
const real = createSupabaseRarityProvider({ url: SUPABASE_URL, key: SUPABASE_KEY });
const content: Promise<{ questions: readonly Question[]; rarity: RarityProvider }> = import('./content').then(({ questionBank }) => {
  const questions = questionBank.questions;
  // Until a question has a few hundred real answers, the popularity estimate fills in.
  const prior = createPopularityRarityProvider(questions);
  const rarity = createBlendedRarityProvider(real, prior, {
    onError: (err) => console.warn('[zillion] rarity backend unavailable, using estimates', err),
  });
  return { questions, rarity };
});
const player = localPlayer();

const root = document.querySelector<HTMLElement>('#app')!;
// Add ?local to the address to test Rocket Party across tabs on one device.
const localRooms = new URLSearchParams(location.search).has('local');

let stopSolo: (() => void) | null = null;

function solo() {
  stopSolo = mountApp(
    root,
    async () => {
      const { questions, rarity } = await content;
      return createGameSession(player, pickQuestions(questions, Date.now()), { questions, rarity, mode: 'solo' });
    },
    { onParty: () => void party() },
  );
}

async function party() {
  const { questions, rarity } = await content;
  stopSolo?.();
  stopSolo = null;
  mountParty(root, {
    controller: () => {
      const c = new PartyController({
        questions,
        rarity,
        playerId: localRooms ? `${player.id.slice(0, 24)}${Math.random().toString(16).slice(2, 14).padEnd(12, '0')}` : player.id,
        transport: () => (localRooms ? createLocalTransport() : createSupabaseTransport(SUPABASE_URL, SUPABASE_KEY)),
      });
      // Local test rooms expose the controller so test scripts can read the room state.
      if (localRooms) (window as unknown as { zillionParty?: PartyController }).zillionParty = c;
      return c;
    },
    onExit: solo,
  });
}

unlockAudioOnGesture();
installGlobalSounds();
mountSettings();
solo();
