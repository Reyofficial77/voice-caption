export type LanguageOption = { code: string; label: string };
export type SpeechStatus = 'idle' | 'listening' | 'paused' | 'error' | 'unsupported';
export type TimingQuality = 'estimated' | 'provider';
export type SubtitleAnimation = 'none' | 'fade' | 'fade-up' | 'fade-down' | 'slide-up' | 'slide-down' | 'slide-left' | 'slide-right' | 'zoom' | 'pop' | 'flip' | 'blur' | 'bounce';
export type SubtitleEasing = 'linear' | 'ease' | 'ease-in' | 'ease-out' | 'ease-in-out' | 'ease-out-in';
export type SubtitleWord = { text: string; startAt: number; endAt: number };
export type SubtitleLine = {
  words: SubtitleWord[];
  startedAt: number;
  updatedAt: number;
  isFinal: boolean;
  timingQuality: TimingQuality;
};
export type SubtitleSettings = {
  fontFamily: string;
  fontSize: number;
  fontWeight: 700 | 800;
  textColor: string;
  highlightColor: string;
  outlineColor: string;
  outlineWidth: number;
  shadow: boolean;
  alignment: 'left' | 'center' | 'right';
  verticalPosition: 'top' | 'middle' | 'bottom';
  widthPercent: number;
  maxLines: number;
  backgroundOpacity: number;
  disappearanceDelayMs: number;
  entranceAnimation: SubtitleAnimation;
  exitAnimation: SubtitleAnimation;
  animationEasing: SubtitleEasing;
  animationDurationMs: number;
  recognitionLanguage: string;
};
export type OverlaySnapshot = {
  line: SubtitleLine | null;
  active: boolean;
  updatedAt: number;
};
export type SessionCredentials = {
  sessionId: string;
  writeToken: string;
  overlayToken: string;
  expiresAt: string;
};

export const LANGUAGES: LanguageOption[] = [
  { code: 'id-ID', label: 'Bahasa Indonesia' },
  { code: 'en-US', label: 'English (US)' },
  { code: 'en-GB', label: 'English (UK)' },
  { code: 'ms-MY', label: 'Bahasa Melayu' },
  { code: 'ja-JP', label: '日本語' },
  { code: 'ko-KR', label: '한국어' },
  { code: 'zh-CN', label: '简体中文' },
  { code: 'es-ES', label: 'Español' },
  { code: 'fr-FR', label: 'Français' },
  { code: 'de-DE', label: 'Deutsch' },
  { code: 'pt-BR', label: 'Português (Brasil)' },
];

export const DEFAULT_SETTINGS: SubtitleSettings = {
  fontFamily: 'Segoe UI, Arial, sans-serif',
  fontSize: 48,
  fontWeight: 800,
  textColor: '#FFFFFF',
  highlightColor: '#F5D547',
  outlineColor: '#101619',
  outlineWidth: 3,
  shadow: true,
  alignment: 'center',
  verticalPosition: 'bottom',
  widthPercent: 82,
  maxLines: 2,
  backgroundOpacity: 0,
  disappearanceDelayMs: 1200,
  entranceAnimation: 'fade-up',
  exitAnimation: 'fade',
  animationEasing: 'ease-out-in',
  animationDurationMs: 420,
  recognitionLanguage: 'id-ID',
};
