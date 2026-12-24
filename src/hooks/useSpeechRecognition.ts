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

  const createRecognition = useCallback(() => {
    const recognition = browserSpeechAdapter.create();
    if (!recognition) {
      setSupported(false);
      setStatus('unsupported');
      setError('This browser does not provide the Web Speech Recognition API. Try a current Chromium-based browser.');
      return;
    }
    setSupported(true);
    recognition.lang = language;
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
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
      const description: Record<string, string> = {
        'not-allowed': 'Microphone access for speech recognition was denied. Check your browser permission.',
        'service-not-allowed': 'The browser speech service is unavailable or blocked.',
        'audio-capture': 'The browser could not capture audio for speech recognition.',
        network: 'The browser speech service reported a network error.',
        'language-not-supported': `The selected language (${language}) is not supported by this speech service.`,
        'no-speech': 'No speech was detected. Keep speaking or check your microphone.',
      };
      const message = description[event.error] ?? `Speech recognition error: ${event.error}`;
      setError(message);
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed' || event.error === 'audio-capture') {
        shouldRunRef.current = false;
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
        if (shouldRunRef.current) createRecognition();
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
    createRecognition();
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
