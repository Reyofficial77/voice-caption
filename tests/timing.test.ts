import { describe, expect, it } from 'vitest';
import { activeWordIndex, estimateWordTimings, isLineVisible } from '../src/lib/timing';

describe('subtitle timing helpers', () => {
  it('creates monotonic estimated timestamps for each word', () => {
    const words = estimateWordTimings('Hello from VoiceCaption', 1000, 2200);
    expect(words).toHaveLength(3);
    expect(words[0]?.startAt).toBe(1000);
    expect(words[2]?.endAt).toBeCloseTo(2200);
    expect(words[0]!.endAt).toBeLessThanOrEqual(words[1]!.startAt + 0.001);
  });

  it('returns the word active at a given time', () => {
    const words = estimateWordTimings('one two three', 1000, 1600);
    expect(activeWordIndex(words, words[0]!.startAt + 1)).toBe(0);
    expect(activeWordIndex(words, words[1]!.startAt + 1)).toBe(1);
    expect(activeWordIndex(words, words[2]!.startAt + 1)).toBe(2);
    expect(activeWordIndex(words, words[0]!.startAt - 1)).toBe(-1);
    expect(activeWordIndex(words, words[2]!.endAt)).toBe(-1);
  });

  it('keeps a final line visible only during its configured delay', () => {
    const line = { words: estimateWordTimings('finished', 100, 200), updatedAt: 200, isFinal: true };
    expect(isLineVisible(line, 1000, 1200)).toBe(true);
    expect(isLineVisible(line, 1500, 1200)).toBe(false);
  });

  it('does not show an empty line', () => {
    expect(isLineVisible({ words: [], updatedAt: 10, isFinal: false }, 10, 1000)).toBe(false);
  });
});
