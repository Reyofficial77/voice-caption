import type { SubtitleWord } from './types';

export function estimateWordTimings(text: string, startAt: number, endAt: number): SubtitleWord[] {
  const tokens = text.trim().match(/\S+/gu) ?? [];
  if (!tokens.length) return [];
  const duration = Math.max(tokens.length * 65, endAt - startAt);
  const weights = tokens.map((token) => Math.max(2, token.replace(/[^\p{L}\p{N}]/gu, '').length));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let cursor = startAt;
  return tokens.map((token, index) => {
    const wordDuration = duration * (weights[index] ?? 1) / total;
    const word: SubtitleWord = { text: token, startAt: cursor, endAt: cursor + wordDuration };
    cursor += wordDuration;
    return word;
  });
}

export function activeWordIndex(words: SubtitleWord[], now: number): number {
  if (!words.length) return -1;
  const active = words.findIndex((word) => now >= word.startAt && now < word.endAt);
  if (active >= 0) return active;
  // Provider timestamps can arrive slightly behind the local clock. Keep the
  // nearest word highlighted instead of dropping the highlight entirely.
  const next = words.findIndex((word) => now < word.startAt);
  return next === 0 ? 0 : next < 0 ? words.length - 1 : next - 1;
}

export function isLineVisible(
  line: { words: SubtitleWord[]; updatedAt: number; isFinal: boolean } | null,
  now: number,
  disappearanceDelayMs: number,
): boolean {
  if (!line?.words.length) return false;
  return line.isFinal ? now <= line.updatedAt + disappearanceDelayMs : now <= line.updatedAt + 5000;
}
