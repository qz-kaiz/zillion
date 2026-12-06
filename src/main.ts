// Composition root: the only place that knows which concrete pieces are used.
import { questionBank } from './content';
import { pickQuestions } from './core/round';
import { createGameSession } from './core/session';
import { createFakeRarityProvider } from './services/fakeRarity';
import { mountApp } from './ui/app';
import './ui/styles.css';

const questions = questionBank.questions;
const rarity = createFakeRarityProvider(questions);
const player = { id: 'local', displayName: 'You' };

const root = document.querySelector<HTMLElement>('#app')!;
mountApp(root, () =>
  createGameSession(player, pickQuestions(questions, Date.now()), { questions, rarity }),
);
