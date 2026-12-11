// Composition root: the only place that knows which concrete pieces are used.
import { SUPABASE_KEY, SUPABASE_URL } from './config';
import type { Question } from './core/model';
import type { RarityProvider } from './services/rarity';
import { pickQuestions } from './core/round';
import { createGameSession } from './core/session';
import { createBlendedRarityProvider } from './services/blendedRarity';
import { createOnePlutoRarityProvider } from './services/onePlutoRarity';
import { createPopularityRarityProvider } from './services/popularityRarity';
import { localPlayer } from './services/player';
import { clearSessionName, sessionName, setSessionName } from './services/identity';
import { createSupabaseRarityProvider } from './services/supabaseRarity';
import { fetchAnswerAdditions } from './services/answerAdditions';
import { applyAdditions } from './core/additions';
import { mountApp, type SoloApp } from './ui/app';
import { dailyKey, dailyQuestions, msUntilNextDaily, shiftKey } from './core/daily';
import { zillionAnswers } from './core/reveal';
import { createDailyReveal } from './services/dailyReveal';
import { currentStreak, recordPlayedDay } from './services/streak';
import { createSupabaseLeaderboard, saveDaily, savedDaily } from './services/leaderboard';
import { mountParty, type PartyApp } from './ui/party/partyApp';
import { PartyController, promptsAvailable } from './services/partyController';
import { createLocalTransport } from './services/room';
import { createSupabaseTransport } from './services/supabaseRoom';
import { mountSettings } from './ui/settingsPanel';
import { mountQzGallery } from './ui/qzGallery';
import { unlockAudioOnGesture } from './ui/sound';
import { installGlobalSounds } from './ui/audio/globalSounds';
import { cleanMessage } from './services/analytics/describe';
import { installAnalytics } from './services/analytics/install';
import { createNameReporter, supabaseNameSender } from './services/analytics/names';
import { GameEvents } from './services/analytics/gameEvents';
import './ui/styles.css';

// Anonymous usage events for the owner's dashboard (admin.html). Opted-out
// visitors and bots get a tracker that sends nothing.
let game: GameEvents | null = null;
const tracker = installAnalytics({ url: SUPABASE_URL, key: SUPABASE_KEY, currentMode: () => game?.currentMode() });
game = new GameEvents(tracker);
const events = game;
// The entrance-screen name, for the dashboard's Pilots list (tracked visitors only).
const reportName = createNameReporter(tracker, supabaseNameSender(SUPABASE_URL, SUPABASE_KEY));
reportName(sessionName());
addEventListener('pagehide', () => {
  events.quitOpenRound();
  void tracker.flush(true);
});

// The question bank is most of the code by size, so it loads in its own file
// while the start screen is already up. Nothing needs it until a game starts.
const real = createSupabaseRarityProvider({ url: SUPABASE_URL, key: SUPABASE_KEY });
// Answers the owner accepted on the dashboard since the last sheet sync count
// right away; the lookup gives up after a couple of seconds.
const additions = fetchAnswerAdditions({ url: SUPABASE_URL, key: SUPABASE_KEY });
const content: Promise<{ questions: readonly Question[]; rarity: RarityProvider }> = Promise.all([
  import('./content'),
  additions,
]).then(([{ questionBank }, extra]) => {
  const questions = questionBank.questions;
  applyAdditions(questions, extra);
  // Until a question has about 50 real answers, the popularity estimate fills in.
  const prior = createPopularityRarityProvider(questions);
  const blended = createBlendedRarityProvider(real, prior, {
    onError: (err) => {
      console.warn('[zillion] rarity backend unavailable, using estimates', err);
      tracker.track('backend_error', { op: 'rarity', msg: cleanMessage(err) });
    },
  });
  // Each prompt has one designated Pluto answer; everything else stops at Neptune.
  const rarity = createOnePlutoRarityProvider(blended, questions);
  return { questions, rarity };
});
const player = localPlayer();
const board = createSupabaseLeaderboard({ url: SUPABASE_URL, key: SUPABASE_KEY });
const reveal = createDailyReveal({ url: SUPABASE_URL, key: SUPABASE_KEY, stats: real });

// Streaks started with this feature: count a Daily this device already
// played today or yesterday.
{
  const today = dailyKey(Date.now());
  for (const k of [shiftKey(today, -1), today]) if (savedDaily(k)) recordPlayedDay(k);
}

async function yesterdayZillions() {
  const { questions } = await content;
  const today = dailyKey(Date.now());
  const key = shiftKey(today, -1);
  const ids = dailyQuestions(questions, key);
  // The Pluto answers come from the bank, so show them even if counts fail.
  const day = await reveal.counts(key, ids).catch(() => null);
  // A prompt that is also in today's set is left out: no spoilers.
  return {
    key,
    source: day?.source ?? null,
    players: day?.players,
    rows: zillionAnswers(questions, ids, day?.counts ?? {}, dailyQuestions(questions, today)),
  };
}

const root = document.querySelector<HTMLElement>('#app')!;
// Add ?local to the address to test Rocket Party across tabs on one device.
const localRooms = new URLSearchParams(location.search).has('local');

let soloApp: SoloApp | null = null;
let partyApp: PartyApp | null = null;

// Settings' Home button and the ZILLION logo both come here. Solo restarts
// fresh on its home screen; Rocket Party leaves the room, which lands on Solo's home.
mountQzGallery();
const settings = mountSettings({
  go: () => {
    if (partyApp) {
      partyApp.exit();
      return;
    }
    events.quitOpenRound();
    soloApp?.stop();
    solo();
  },
  atHome: () => !partyApp && soloApp?.place() === 'home',
  leaveWarning: () => {
    if (partyApp) return partyApp.leaveWarning();
    return soloApp?.place() === 'flight' ? 'This flight ends here and its answers won’t count.' : null;
  },
});

function solo() {
  soloApp = mountApp(
    root,
    async () => {
      const { questions, rarity } = await content;
      return events.watchSession(
        createGameSession(player, pickQuestions(questions, Date.now()), { questions, rarity, mode: 'solo' }),
        'solo',
      );
    },
    {
      onParty: () => void party(),
      onHome: () => settings.goHome(),
      name: {
        get: () => sessionName(),
        set: (raw) => {
          const n = setSessionName(raw);
          reportName(n);
          return n;
        },
      },
      daily: {
        key: () => dailyKey(Date.now()),
        msUntilNext: () => msUntilNextDaily(Date.now()),
        newSession: async (key) => {
          const { questions, rarity } = await content;
          return events.watchSession(
            createGameSession(player, dailyQuestions(questions, key), { questions, rarity, mode: 'daily' }, `daily-${key}`),
            'daily',
          );
        },
        saved: (key) => savedDaily(key),
        finish: async (result) => {
          recordPlayedDay(result.key);
          saveDaily(result);
          try {
            const out = await board.submit(player.id, result);
            if (out.rank > 0) saveDaily({ ...result, rank: { rank: out.rank, players: out.players } });
            return out;
          } catch (err) {
            tracker.track('backend_error', { op: 'daily', msg: cleanMessage(err) });
            return null;
          }
        },
        finishUnlimited: async (result) => {
          try {
            return await board.submitUnlimited(player.id, { ...result, flightId: crypto.randomUUID() });
          } catch (err) {
            tracker.track('backend_error', { op: 'unlimited', msg: cleanMessage(err) });
            return null;
          }
        },
        board,
        playerId: player.id,
        streak: () => currentStreak(dailyKey(Date.now())),
        yesterday: () =>
          yesterdayZillions().catch((err) => {
            tracker.track('backend_error', { op: 'reveal', msg: cleanMessage(err) });
            return null;
          }),
      },
    },
  );
}

async function party() {
  const { questions, rarity } = await content;
  soloApp?.stop();
  soloApp = null;
  events.quitOpenRound();
  partyApp = mountParty(root, {
    controller: () => {
      const c = new PartyController({
        questions,
        rarity,
        playerId: localRooms ? `${player.id.slice(0, 24)}${Math.random().toString(16).slice(2, 14).padEnd(12, '0')}` : player.id,
        transport: () => (localRooms ? createLocalTransport() : createSupabaseTransport(SUPABASE_URL, SUPABASE_KEY)),
      });
      // Local test rooms expose the controller so test scripts can read the room state.
      if (localRooms) (window as unknown as { zillionParty?: PartyController }).zillionParty = c;
      events.watchParty((cb) => c.onChange(cb));
      return c;
    },
    name: () => sessionName(),
    promptsFor: (genres) => promptsAvailable(questions, genres),
    onChangeName: () => clearSessionName(),
    onExit: () => {
      partyApp = null;
      events.leftParty();
      solo();
    },
  });
}

unlockAudioOnGesture();
installGlobalSounds();
solo();
