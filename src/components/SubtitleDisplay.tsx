import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { getSubtitleEasing, getSubtitleKeyframes } from '../lib/animations';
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
  const [displayLine, setDisplayLine] = useState<SubtitleLine | null>(null);
  const [rendered, setRendered] = useState(false);
  const [motion, setMotion] = useState<MotionState>('none');
  const [motionRun, setMotionRun] = useState(0);
  const shellRef = useRef<HTMLDivElement>(null);
  const animationRef = useRef<Animation | null>(null);
  const previousVisible = useRef(false);
  const previousStartedAt = useRef<number | null>(null);
  const previousReplayKey = useRef(replayKey);

  useEffect(() => {
    if (!rendered || !visible) { setNow(Date.now()); return; }
    let frame = 0;
    const tick = () => {
      setNow(Date.now());
      frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [rendered, visible]);

  const visible = forceVisible ?? isLineVisible(line, now, settings.disappearanceDelayMs);

  useEffect(() => {
    if (visible && line) setDisplayLine(line);
  }, [visible, line]);

  useEffect(() => {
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
        setMotionRun((value) => value + 1);
      } else {
        setMotion('none');
      }
    } else if (previousVisible.current) {
      previousVisible.current = false;
      if (settings.exitAnimation !== 'none' && duration > 0) {
        setMotion('exit');
        setMotionRun((value) => value + 1);
      } else {
        setMotion('none');
        setRendered(false);
        setDisplayLine(null);
      }
    } else {
      setMotion('none');
      setRendered(false);
      setDisplayLine(null);
    }
  }, [visible, line?.startedAt, replayKey, settings.entranceAnimation, settings.exitAnimation, settings.animationDurationMs]);

  useEffect(() => {
    const element = shellRef.current;
    if (!element || !rendered || motion === 'none') {
      animationRef.current?.cancel();
      animationRef.current = null;
      return;
    }

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const duration = reducedMotion ? 0 : settings.animationDurationMs;
    const animationType = motion === 'enter' ? settings.entranceAnimation : settings.exitAnimation;
    if (reducedMotion || duration <= 0 || animationType === 'none') {
      setMotion('none');
      if (motion === 'exit') {
        setRendered(false);
        setDisplayLine(null);
      }
      return;
    }

    if (typeof element.animate !== 'function') {
      const fallback = window.setTimeout(() => {
        setMotion('none');
        if (motion === 'exit') {
          setRendered(false);
          setDisplayLine(null);
        }
      }, duration);
      return () => window.clearTimeout(fallback);
    }

    const animation = element.animate(getSubtitleKeyframes(animationType, motion), {
      duration,
      easing: getSubtitleEasing(settings.animationEasing),
      fill: 'both',
      iterations: 1,
    });
    animationRef.current = animation;
    animation.onfinish = () => {
      if (animationRef.current !== animation) return;
      animationRef.current = null;
      setMotion('none');
      if (motion === 'exit') {
        setRendered(false);
        setDisplayLine(null);
      }
    };

    return () => {
      animation.onfinish = null;
      animation.cancel();
      if (animationRef.current === animation) animationRef.current = null;
    };
  }, [rendered, motion, motionRun, settings.entranceAnimation, settings.exitAnimation, settings.animationDurationMs, settings.animationEasing]);

  const currentWord = displayLine ? activeWordIndex(displayLine.words, now) : -1;
  const messageTime = displayLine ? new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date(displayLine.startedAt)) : '';
  const fontStyle = {
    fontFamily: settings.fontFamily,
    fontSize: 'clamp(32px, var(--subtitle-responsive-size), var(--subtitle-base-size))',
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
    '--subtitle-base-size': `${settings.fontSize * 1.25}px`,
    '--subtitle-responsive-size': `${(settings.fontSize * 125) / 1920}cqw`,
  } as CSSProperties & { '--subtitle-base-size': string; '--subtitle-responsive-size': string };

  return (
    <div className={`subtitle-stage subtitle-${settings.verticalPosition} ${transparent ? 'subtitle-stage-transparent' : ''}`}>
      <div ref={shellRef} className="subtitle-shell" style={{ ...motionStyle, visibility: rendered ? 'visible' : 'hidden' }}>
        <div className="subtitle-copy" style={fontStyle} aria-live="polite">
          {displayLine?.words.map((word, index) => (
            <span key={`${word.text}-${index}`} className={index === currentWord ? 'subtitle-word active' : 'subtitle-word'} style={{ color: index === currentWord ? settings.highlightColor : settings.textColor }}>
              {word.text}{index < (displayLine?.words.length ?? 0) - 1 ? ' ' : ''}
            </span>
          ))}
        </div>
        {displayLine && <time className="subtitle-timestamp" dateTime={new Date(displayLine.startedAt).toISOString()}>{messageTime}</time>}
      </div>
    </div>
  );
}
