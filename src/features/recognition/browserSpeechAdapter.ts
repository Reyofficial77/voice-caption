import type { RecognitionAdapter } from './adapter';

export const browserSpeechAdapter: RecognitionAdapter = {
  id: 'browser-speech-recognition',
  isSupported: () => Boolean(window.SpeechRecognition ?? window.webkitSpeechRecognition),
  create: () => {
    const Constructor = window.SpeechRecognition ?? window.webkitSpeechRecognition;
    return Constructor ? new Constructor() : null;
  },
};
