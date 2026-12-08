import { describe, expect, it } from 'vitest';
import { scrambleFrames, typedLabel } from '../src/ui/autocorrectPop';

describe('scrambleFrames', () => {
  const f = scrambleFrames('james', 'jasmine', () => 0.5);
  it('ends on the uppercased target', () => expect(f.at(-1)).toBe('JASMINE'));
  it('has one frame per settled letter plus the start', () => expect(f.length).toBe('jasmine'.length + 1));
  it('always has the target length', () => expect(f[0]!.length).toBe(7));
  it('settles letters left to right', () => expect(f[3]!.slice(0, 3)).toBe('JAS'));
});

describe('typedLabel', () => {
  it('trims and lowercases', () => expect(typedLabel('  JAMES ')).toBe('james'));
  it('trims long input with an ellipsis', () => {
    const l = typedLabel('a'.repeat(40));
    expect(l.length).toBeLessThanOrEqual(19);
    expect(l.endsWith('…')).toBe(true);
  });
});
