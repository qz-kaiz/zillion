import { describe, expect, it } from 'vitest';
import { groupMisses, report } from '../scripts/questions/misses';
import { questionBank } from '../src/content';

const q = questionBank.questions.find((x) => x.id === 'world-us-state')!;
const row = (raw: string, player = 'p1') => ({ question_id: q.id, raw, player_id: player });

describe('rejected-answer report', () => {
  it('groups spellings, counts players and drops answers the bank accepts', () => {
    const g = groupMisses([row('Puerto Rico'), row('puerto rico ', 'p2'), row('Hawaii'), row('Guam')]);
    expect(g.find((x) => x.typed === 'hawaii')).toBeUndefined();
    expect(g.find((x) => x.typed === 'puerto rico')).toMatchObject({ times: 2, players: 2 });
    expect(g[0]!.typed).toBe('puerto rico');
  });
  it('ignores questions that are no longer in the bank', () => {
    expect(groupMisses([{ question_id: 'gone', raw: 'abc', player_id: 'p' }])).toEqual([]);
  });
  it('writes a markdown table per question', () => {
    const md = report(groupMisses([row('Guam')]), 30);
    expect(md).toContain(q.prompt);
    expect(md).toContain('| guam | 1 | 1 |');
  });
});
