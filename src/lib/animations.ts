import type { SubtitleAnimation, SubtitleEasing } from './types';

export type SubtitleMotion = 'enter' | 'exit';

export function getSubtitleKeyframes(animation: SubtitleAnimation, motion: SubtitleMotion): Keyframe[] {
  const entering = motion === 'enter';
  const start: Keyframe = { opacity: entering ? 0 : 1, transform: 'translate(0, 0) scale(1)', filter: 'blur(0)' };
  const end: Keyframe = { opacity: entering ? 1 : 0, transform: 'translate(0, 0) scale(1)', filter: 'blur(0)' };
  const from = (transform: string, opacity = 0): Keyframe => ({ ...start, opacity, transform });
  const to = (transform: string, opacity = 0): Keyframe => ({ ...end, opacity, transform });

  switch (animation) {
    case 'fade': return [start, end];
    case 'fade-up': return entering ? [from('translateY(24px)'), end] : [start, to('translateY(-24px)')];
    case 'fade-down': return entering ? [from('translateY(-24px)'), end] : [start, to('translateY(24px)')];
    case 'slide-up': return entering ? [from('translateY(54px)', .25), end] : [start, to('translateY(-54px)')];
    case 'slide-down': return entering ? [from('translateY(-54px)', .25), end] : [start, to('translateY(54px)')];
    case 'slide-left': return entering ? [from('translateX(64px)', .25), end] : [start, to('translateX(-64px)')];
    case 'slide-right': return entering ? [from('translateX(-64px)', .25), end] : [start, to('translateX(64px)')];
    case 'zoom': return entering ? [from('scale(.82)'), end] : [start, to('scale(.82)')];
    case 'pop': return entering ? [from('scale(.65)'), { ...end, offset: .72, transform: 'scale(1.06)' }, end] : [start, to('scale(.7)')];
    case 'flip': return entering ? [from('perspective(700px) rotateX(-75deg)'), end] : [start, to('perspective(700px) rotateX(70deg)')];
    case 'blur': return entering ? [{ ...from('scale(1.025)'), filter: 'blur(12px)' }, end] : [start, { ...to('scale(.99)'), filter: 'blur(10px)' }];
    case 'bounce': return entering
      ? [from('translateY(28px) scale(.96)'), { ...end, offset: .62, transform: 'translateY(-7px) scale(1.01)' }, { ...end, offset: .82, transform: 'translateY(3px) scale(.995)' }, end]
      : [start, { ...end, offset: .35, transform: 'translateY(-8px) scale(1.01)' }, to('translateY(20px) scale(.96)')];
    default: return [start, end];
  }
}

export function getSubtitleEasing(easing: SubtitleEasing): string {
  return easing === 'ease-out-in' ? 'cubic-bezier(.42, 0, .58, 1)' : easing;
}
