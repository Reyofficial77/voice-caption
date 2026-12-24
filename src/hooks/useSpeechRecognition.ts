import { useCallback, useEffect, useRef, useState } from 'react';
import { estimateWordTimings } from '../lib/timing';
import { browserSpeechAdapter } from '../features/recognition/browserSpeechAdapter';
import type { SpeechStatus, SubtitleLine } from '../lib/types';

export type SpeechRecognitionController = {
  status: SpeechStatus;
  error: string | null;
  supported: boolean;
  line: SubtitleLine | null;
  start: () => void;
  stop: () => void;
};

type ResultBucket = { text: string; isFinal: boolean };

async function isBraveBrowser(): Promise<boolean> {
  try {
    if (navigator.brave?.isBrave) return await navigator.brave.isBrave();
  } catch { /* Use the presence of Brave's browser API as a fallback. */ }
  return Boolean(navigator.brave);
}

export function useSpeechRecognition(language: string): SpeechRecognitionController {
  const [status, setStatus] = useState<SpeechStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [line, setLine] = useState<SubtitleLine | null>(null);
  const [supported, setSupported] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const shouldRunRef = useRef(false);
  const resultsRef = useRef<Map<number, ResultBucket>>(new Map());
  const utteranceStartedRef = useRef<number>(0);
  const restartTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const available = browserSpeechAdapter.isSupported();
    setSupported(available);
    if (!available) setStatus('unsupported');
  }, []);

  const createRecognition = useCallback(async () => {
    const Constructor = browserSpeechAdapter.getConstructor();
    if (!Constructor) {
      setSupported(false);
      shouldRunRef.current = false;
      setStatus('unsupported');
      setError('This browser does not provide the Web Speech Recognition API. Try a current Chromium-based browser.');
      return;
    }

    let processLocally = false;
    if (Constructor.available) {
      const options: SpeechRecognitionOptionsLike = { langs: [language], processLocally: true };
      try {
        let availability = await Constructor.available(options);
        if (!shouldRunRef.current) return;
        if (availability === 'downloadable' && Constructor.install) {
          setStatus('idle');
          setError(`Preparing the on-device speech model for ${language}. Approve the browser download if prompted.`);
          const installed = await Constructor.install(options);
          if (!shouldRunRef.current) return;
          if (!installed) throw new Error(`The browser could not install the on-device speech model for ${language}.`);
          availability = await Constructor.available(options);
        }
        if (!shouldRunRef.current) return;
        if (availability === 'available') {
          processLocally = true;
        } else if (availability === 'downloading') {
          throw new Error('The on-device speech model is still downloading. Wait for the browser download to finish, then start again.');
        } else if (availability === 'unavailable' && await isBraveBrowser()) {
          throw new Error(language.toLowerCase().startsWith('en-')
            ? 'Brave cannot access its on-device speech model. Check brave://components and make sure Brave On-Device Speech Models is installed.'
            : 'Brave currently supports on-device speech recognition in English only. Select English (US) in VoiceCaption, or use a browser with Indonesian speech recognition support.');
        }
      } catch (cause) {
        if (!shouldRunRef.current) return;
        shouldRunRef.current = false;
        setStatus('error');
        setError(cause instanceof Error ? cause.message : 'Could not prepare the browser speech model.');
        return;
      }
    }

    const recognition = new Constructor();
    setSupported(true);
    recognition.lang = language;
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    if (processLocally) recognition.processLocally = true;
    resultsRef.current = new Map();
    utteranceStartedRef.current = 0;

    recognition.onstart = () => {
      setStatus('listening');
      setError(null);
    };
    recognition.onspeechstart = () => {
      utteranceStartedRef.current = Date.now();
      resultsRef.current.clear();
    };
    recognition.onresult = (event) => {
      const now = Date.now();
      if (!utteranceStartedRef.current) utteranceStartedRef.current = now - 900;
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index];
        const alternative = result?.[0];
        if (result && alternative?.transcript) {
          resultsRef.current.set(index, { text: alternative.transcript.trim(), isFinal: result.isFinal });
        }
      }
      const ordered = [...resultsRef.current.entries()].sort(([a], [b]) => a - b).map(([, result]) => result);
      const text = ordered.map((result) => result.text).filter(Boolean).join(' ').replace(/\s+/gu, ' ').trim();
      if (!text) return;
      const isFinal = ordered.length > 0 && ordered.every((result) => result.isFinal);
      const startAt = utteranceStartedRef.current || now - 1200;
      setLine({
        words: estimateWordTimings(text, startAt, now),
        startedAt: startAt,
        updatedAt: now,
        isFinal,
        timingQuality: 'estimated',
      });
      if (isFinal) utteranceStartedRef.current = 0;
    };
    recognition.onerror = (event) => {
      const brave = Boolean(navigator.brave);
      const description: Record<string, string> = {
        'not-allowed': 'Microphone access for speech recognition was denied. Allow microphone access for this site, then try again.',
        'service-not-allowed': 'This browser does not provide an available speech-recognition service for the selected language.',
        'audio-capture': 'The browser could not capture audio for speech recognition. Check the selected microphone and system permissions.',
        network: brave
          ? (language.toLowerCase().startsWith('en-')
            ? 'Brave could not reach its on-device speech model. Check brave://components and confirm the model is installed.'
            : 'Brave currently supports on-device speech recognition in English only. Select English (US) or use another browser for Indonesian.')
          : 'The browser speech service could not complete recognition. This is separate from VoiceCaption and its OBS database; check browser connectivity, VPN/proxy settings, and speech-service availability.',
        'language-not-supported': `The browser does not support speech recognition for ${language}.`,
        'no-speech': 'No speech was detected. Keep speaking or check your microphone.',
      };
      const message = description[event.error] ?? `Speech recognition error: ${event.error}`;
      setError(message);
      if (['not-allowed', 'service-not-allowed', 'audio-capture', 'network', 'language-not-supported'].includes(event.error)) {
        shouldRunRef.current = false;
        if (restartTimerRef.current !== null) window.clearTimeout(restartTimerRef.current);
        restartTimerRef.current = null;
        setStatus('error');
      }
    };
    recognition.onend = () => {
      if (!shouldRunRef.current) {
        setStatus((current) => current === 'error' ? 'error' : 'idle');
        return;
      }
      if (restartTimerRef.current !== null) window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = window.setTimeout(() => {
        if (shouldRunRef.current) void createRecognition();
      }, 450);
    };
    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch (cause) {
      setStatus('error');
      setError(cause instanceof Error ? cause.message : 'Unable to start browser speech recognition.');
      shouldRunRef.current = false;
    }
  }, [language]);

  const start = useCallback(() => {
    if (shouldRunRef.current) return;
    shouldRunRef.current = true;
    setError(null);
    void createRecognition();
  }, [createRecognition]);

  const stop = useCallback(() => {
    shouldRunRef.current = false;
    if (restartTimerRef.current !== null) window.clearTimeout(restartTimerRef.current);
    restartTimerRef.current = null;
    recognitionRef.current?.stop();
    recognitionRef.current = null;
    setLine(null);
    setStatus('idle');
  }, []);

  useEffect(() => () => {
    shouldRunRef.current = false;
    if (restartTimerRef.current !== null) window.clearTimeout(restartTimerRef.current);
    recognitionRef.current?.abort();
  }, []);

  return { status, error, supported, line, start, stop };
}
