import { describe, expect, it } from 'vitest';
import { questionBank } from '../src/content';
import { QUESTIONS_PER_ROUND } from '../src/core/model';

const norm = (s: string) =>
  s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

describe('question bank', () => {
  const { questions } = questionBank;

  it('has enough questions for a round', () => {
    expect(questions.length).toBeGreaterThanOrEqual(QUESTIONS_PER_ROUND);
  });

  it('has unique question ids', () => {
    expect(new Set(questions.map((q) => q.id)).size).toBe(questions.length);
  });

  for (const q of questions) {
    describe(q.id, () => {
      it('has a prompt, a time limit and valid answers', () => {
        expect(q.prompt.trim()).not.toBe('');
        expect(q.timeLimitSec).toBeGreaterThan(0);
        expect(q.validAnswers.length).toBeGreaterThan(0);
      });

      it('has unique answer ids', () => {
        const ids = q.validAnswers.map((a) => a.id);
        expect(new Set(ids).size).toBe(ids.length);
      });

      it('never lets one spelling point at two different answers', () => {
        const owner = new Map<string, string>();
        const clashes: string[] = [];
        for (const a of q.validAnswers) {
          for (const s of [a.canonical, ...a.aliases]) {
            const k = norm(s);
            const prev = owner.get(k);
            if (prev && prev !== a.id) clashes.push(`"${s}" -> ${prev} and ${a.id}`);
            owner.set(k, a.id);
          }
        }
        expect(clashes).toEqual([]);
      });
    });
  }
});
