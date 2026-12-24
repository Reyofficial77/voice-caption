import { useEffect, useState } from 'react';
import { activeWordIndex, isLineVisible } from '../lib/timing';
import type { SubtitleLine, SubtitleSettings } from '../lib/types';

type Props = {
  line: SubtitleLine | null;
  settings: SubtitleSettings;
  forceVisible?: boolean;
  transparent?: boolean;
};

export function SubtitleDisplay({ line, settings, forceVisible, transparent = false }: Props) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 55);
    return () => window.clearInterval(timer);
  }, []);
  const visible = forceVisible ?? isLineVisible(line, now, settings.disappearanceDelayMs);
  const currentWord = line ? activeWordIndex(line.words, now) : -1;
  const subtitleStyle = {
    fontFamily: settings.fontFamily,
    fontSize: `${settings.fontSize}px`,
    fontWeight: settings.fontWeight,
    color: settings.textColor,
    textAlign: settings.alignment,
    width: `${settings.widthPercent}%`,
    maxHeight: `${settings.maxLines * 1.35}em`,
    display: '-webkit-box',
    WebkitLineClamp: settings.maxLines,
    WebkitBoxOrient: 'vertical' as const,
    backgroundColor: transparent ? 'transparent' : `rgba(0, 0, 0, ${settings.backgroundOpacity})`,
    WebkitTextStroke: settings.outlineWidth ? `${settings.outlineWidth}px ${settings.outlineColor}` : undefined,
    paintOrder: 'stroke fill' as const,
    textShadow: settings.shadow ? `0 2px 12px rgba(0,0,0,.9), 0 1px 3px ${settings.outlineColor}` : 'none',
  };
  return (
    <div className={`subtitle-stage subtitle-${settings.verticalPosition} ${transparent ? 'subtitle-stage-transparent' : ''}`}>
      <div className="subtitle-shell" style={{ opacity: visible ? 1 : 0, transition: 'opacity 120ms ease' }}>
        <div className="subtitle-copy" style={subtitleStyle} aria-live="polite">
          {line?.words.map((word, index) => (
            <span key={`${word.text}-${index}`} className={index === currentWord ? 'subtitle-word active' : 'subtitle-word'} style={{ color: index === currentWord ? settings.highlightColor : settings.textColor }}>
              {word.text}{index < (line?.words.length ?? 0) - 1 ? ' ' : ''}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
