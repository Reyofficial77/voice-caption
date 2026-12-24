import { describe, expect, it } from 'vitest';
import { getSubtitleEasing, getSubtitleKeyframes } from '../src/lib/animations';
import type { SubtitleAnimation } from '../src/lib/types';

const effects: SubtitleAnimation[] = [
  'fade', 'fade-up', 'fade-down', 'slide-up', 'slide-down', 'slide-left',
  'slide-right', 'zoom', 'pop', 'flip', 'blur', 'bounce',
];

describe('subtitle animation presets', () => {
  it.each(effects)('provides entrance and exit frames for %s', (effect) => {
    const enter = getSubtitleKeyframes(effect, 'enter');
    const exit = getSubtitleKeyframes(effect, 'exit');
    expect(enter.length).toBeGreaterThanOrEqual(2);
    expect(exit.length).toBeGreaterThanOrEqual(2);
    expect(enter[0]).toHaveProperty('opacity', 0);
    expect(enter.at(-1)).toHaveProperty('opacity', 1);
    expect(exit[0]).toHaveProperty('opacity', 1);
    expect(exit.at(-1)).toHaveProperty('opacity', 0);
  });

  it('supports the custom ease-out-in curve', () => {
    expect(getSubtitleEasing('ease-out-in')).toBe('cubic-bezier(.42, 0, .58, 1)');
  });

  it('preserves native easing names', () => {
    expect(getSubtitleEasing('ease-in-out')).toBe('ease-in-out');
    expect(getSubtitleEasing('linear')).toBe('linear');
  });
});
