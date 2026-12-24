import type { RecognitionAdapter } from './adapter';

export const browserSpeechAdapter: RecognitionAdapter = {
  id: 'browser-speech-recognition',
  getConstructor: () => window.SpeechRecognition ?? window.webkitSpeechRecognition ?? null,
  isSupported: () => Boolean(window.SpeechRecognition ?? window.webkitSpeechRecognition),
  create: () => {
    const Constructor = window.SpeechRecognition ?? window.webkitSpeechRecognition;
    return Constructor ? new Constructor() : null;
  },
};
