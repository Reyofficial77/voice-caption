import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { activeWordIndex, isLineVisible } from '../lib/timing';
import type { SubtitleLine, SubtitleSettings } from '../lib/types';

type Props = {
  line: SubtitleLine | null;
  settings: SubtitleSettings;
  forceVisible?: boolean;
  transparent?: boolean;
  replayKey?: number;
};

type MotionState = 'none' | 'enter' | 'exit';

export function SubtitleDisplay({ line, settings, forceVisible, transparent = false, replayKey = 0 }: Props) {
  const [now, setNow] = useState(Date.now());
  const [rendered, setRendered] = useState(false);
  const [motion, setMotion] = useState<MotionState>('none');
  const previousVisible = useRef(false);
  const previousStartedAt = useRef<number | null>(null);
  const previousReplayKey = useRef(replayKey);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 55);
    return () => window.clearInterval(timer);
  }, []);

  const visible = forceVisible ?? isLineVisible(line, now, settings.disappearanceDelayMs);

  useEffect(() => {
    let timer: number | undefined;
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const duration = reducedMotion ? 0 : settings.animationDurationMs;

    if (visible) {
      const startedAt = line?.startedAt ?? null;
      const isNewUtterance = startedAt !== previousStartedAt.current;
      const shouldEnter = !previousVisible.current || isNewUtterance || replayKey !== previousReplayKey.current;
      setRendered(true);
      previousVisible.current = true;
      previousStartedAt.current = startedAt;
      previousReplayKey.current = replayKey;

      if (shouldEnter && settings.entranceAnimation !== 'none' && duration > 0) {
        setMotion('enter');
        timer = window.setTimeout(() => setMotion('none'), duration + 40);
      } else {
        setMotion('none');
      }
    } else if (previousVisible.current) {
      previousVisible.current = false;
      if (settings.exitAnimation !== 'none' && duration > 0) {
        setMotion('exit');
        timer = window.setTimeout(() => {
          setRendered(false);
          setMotion('none');
        }, duration + 40);
      } else {
        setRendered(false);
        setMotion('none');
      }
    } else {
      setRendered(false);
      setMotion('none');
    }

    return () => {
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [visible, line?.startedAt, replayKey, settings.entranceAnimation, settings.exitAnimation, settings.animationDurationMs]);

  const currentWord = line ? activeWordIndex(line.words, now) : -1;
  const fontStyle = {
    fontFamily: settings.fontFamily,
    fontSize: 'clamp(18px, var(--subtitle-responsive-size), var(--subtitle-base-size))',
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
  const motionStyle = {
    '--motion-duration': `${settings.animationDurationMs}ms`,
    '--subtitle-base-size': `${settings.fontSize}px`,
    '--subtitle-responsive-size': `${(settings.fontSize * 100) / 1920}cqw`,
  } as CSSProperties & { '--motion-duration': string; '--subtitle-base-size': string; '--subtitle-responsive-size': string };
  const animation = motion === 'enter' ? settings.entranceAnimation : settings.exitAnimation;

  return (
    <div className={`subtitle-stage subtitle-${settings.verticalPosition} ${transparent ? 'subtitle-stage-transparent' : ''}`}>
      <div
        className="subtitle-shell"
        data-motion={motion}
        data-animation={animation}
        data-easing={settings.animationEasing}
        style={{ ...motionStyle, visibility: rendered ? 'visible' : 'hidden' }}
      >
        <div className="subtitle-copy" style={fontStyle} aria-live="polite">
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
