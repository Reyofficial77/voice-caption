import { useCallback, useEffect, useRef, useState } from 'react';
import { estimateWordTimings } from '../lib/timing';
import { browserSpeechAdapter } from '../features/recognition/browserSpeechAdapter';
import { useDeepgramRecognition } from './useDeepgramRecognition';
import type { SpeechStatus, SubtitleLine } from '../lib/types';

type LocalModelStatus = 'checking' | SpeechRecognitionAvailability | 'unsupported';
export type SpeechRecognitionController = {
  status: SpeechStatus;
  error: string | null;
  supported: boolean;
  engine: 'browser' | 'deepgram';
  line: SubtitleLine | null;
  localModelStatus: LocalModelStatus;
  prepareLocalModel: () => Promise<void>;
  start: () => void;
  stop: () => void;
};

type ResultBucket = { text: string; isFinal: boolean };

function setModelStatus(
  status: LocalModelStatus,
  state: { current: LocalModelStatus },
  update: (value: LocalModelStatus) => void,
) {
  state.current = status;
  update(status);
}

export function useSpeechRecognition(language: string, deviceId = ''): SpeechRecognitionController {
  const [status, setStatus] = useState<SpeechStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [line, setLine] = useState<SubtitleLine | null>(null);
  const [supported, setSupported] = useState(false);
  const [localModelStatus, setLocalModelStatus] = useState<LocalModelStatus>('checking');
  const [engine, setEngine] = useState<'browser' | 'deepgram'>('browser');
  const activeEngineRef = useRef<'browser' | 'deepgram'>('browser');
  const cloud = useDeepgramRecognition(language, deviceId);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const shouldRunRef = useRef(false);
  const resultsRef = useRef<Map<number, ResultBucket>>(new Map());
  const utteranceStartedRef = useRef<number>(0);
  const restartTimerRef = useRef<number | null>(null);
  const localModelStatusRef = useRef<LocalModelStatus>('checking');

  useEffect(() => {
    const Constructor = browserSpeechAdapter.getConstructor();
    setSupported(Boolean(Constructor));
    if (!Constructor) {
      setStatus('unsupported');
      setModelStatus('unsupported', localModelStatusRef, setLocalModelStatus);
      return;
    }
    if (!Constructor.available) {
      setModelStatus('unsupported', localModelStatusRef, setLocalModelStatus);
      return;
    }
    let cancelled = false;
    setModelStatus('checking', localModelStatusRef, setLocalModelStatus);
    void Constructor.available({ langs: [language], processLocally: true }).then((availability) => {
      if (!cancelled) setModelStatus(availability, localModelStatusRef, setLocalModelStatus);
    }).catch(() => {
      if (!cancelled) setModelStatus('unsupported', localModelStatusRef, setLocalModelStatus);
    });
    return () => { cancelled = true; };
  }, [language]);

  const prepareLocalModel = useCallback(async () => {
    const Constructor = browserSpeechAdapter.getConstructor();
    if (!Constructor?.available || !Constructor.install) {
      setError('This browser does not support installing on-device speech language packs.');
      return;
    }
    const options: SpeechRecognitionOptionsLike = { langs: [language], processLocally: true };
    try {
      const availability = await Constructor.available(options);
      if (availability === 'available') {
        setModelStatus('available', localModelStatusRef, setLocalModelStatus);
        setError('The on-device speech model is ready. Click Start live session to begin.');
        return;
      }
      if (availability === 'unavailable') {
        setModelStatus('unavailable', localModelStatusRef, setLocalModelStatus);
        setError(`This browser does not offer an on-device speech model for ${language}. Try Chrome or select another supported language.`);
        return;
      }
      if (availability === 'downloading') {
        setModelStatus('downloading', localModelStatusRef, setLocalModelStatus);
        setError('The speech model is already downloading. Wait until the browser finishes, then start again.');
        return;
      }
      setModelStatus('downloading', localModelStatusRef, setLocalModelStatus);
      setError(`Downloading the on-device speech model for ${language}…`);
      const installed = await Constructor.install(options);
      if (!installed) throw new Error(`The browser could not install the speech model for ${language}. Check browser permissions and try again.`);
      setModelStatus('available', localModelStatusRef, setLocalModelStatus);
      setError('The on-device speech model is ready. Click Start live session to begin.');
    } catch (cause) {
      setModelStatus('downloadable', localModelStatusRef, setLocalModelStatus);
      setError(cause instanceof Error ? cause.message : 'Could not install the on-device speech model.');
    }
  }, [language]);

  const beginDeepgram = useCallback(() => {
    if (!shouldRunRef.current) return;
    activeEngineRef.current = 'deepgram';
    setEngine('deepgram');
    if (restartTimerRef.current !== null) window.clearTimeout(restartTimerRef.current);
    restartTimerRef.current = null;
    recognitionRef.current?.abort();
    recognitionRef.current = null;
    setError(null);
    void cloud.start();
  }, [cloud.start]);

  const startRecognition = useCallback(() => {
    const Constructor = browserSpeechAdapter.getConstructor();
    if (!Constructor) {
      setSupported(false);
      beginDeepgram();
      return;
    }
    const recognition = new Constructor();
    setSupported(true);
    recognition.lang = language;
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    if (localModelStatusRef.current === 'available') recognition.processLocally = true;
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
      const transcript = ordered.map((result) => result.text).filter(Boolean).join(' ').replace(/\s+/gu, ' ').trim();
      if (!transcript) return;
      const isFinal = ordered.length > 0 && ordered.every((result) => result.isFinal);
      const startAt = utteranceStartedRef.current || now - 1200;
      setLine({
        words: estimateWordTimings(transcript, startAt, now),
        startedAt: startAt,
        updatedAt: now,
        isFinal,
        timingQuality: 'estimated',
      });
      if (isFinal) utteranceStartedRef.current = 0;
    };
    recognition.onerror = (event) => {
      const isBrave = Boolean(navigator.brave);
      const description: Record<string, string> = {
        'not-allowed': 'Microphone access for speech recognition was denied. Allow microphone access for this site, then try again.',
        'service-not-allowed': localModelStatusRef.current === 'unavailable'
          ? `No on-device speech model is available for ${language} in this browser.`
          : 'This browser does not provide an available speech-recognition service for the selected language.',
        'audio-capture': 'The browser could not capture audio for speech recognition. Check the selected microphone and system permissions.',
        network: isBrave
          ? (language.toLowerCase().startsWith('en-')
            ? 'Brave could not reach its on-device speech model. Check brave://components and confirm the model is installed.'
            : 'Brave desktop supports on-device recognition in English only. Indonesian captions require a browser with Indonesian speech recognition support, such as Chrome.')
          : (localModelStatusRef.current === 'downloadable'
            ? `The browser speech service failed. You can install the on-device ${language} model below and retry.`
            : 'The browser speech service failed before returning a transcript. Check the browser speech service and microphone permissions.'),
        'language-not-supported': `The browser does not support speech recognition for ${language}.`,
        'no-speech': 'No speech was detected. Keep speaking or check your microphone.',
      };
      if (['service-not-allowed', 'network', 'language-not-supported'].includes(event.error)) {
        beginDeepgram();
        return;
      }
      setError(description[event.error] ?? `Speech recognition error: ${event.error}`);
      if (['not-allowed', 'audio-capture'].includes(event.error)) {
        shouldRunRef.current = false;
        if (restartTimerRef.current !== null) window.clearTimeout(restartTimerRef.current);
        restartTimerRef.current = null;
        setStatus('error');
      }
    };
    recognition.onend = () => {
      if (activeEngineRef.current !== 'browser') return;
      if (!shouldRunRef.current) {
        setStatus((current) => current === 'error' ? 'error' : 'idle');
        return;
      }
      if (restartTimerRef.current !== null) window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = window.setTimeout(() => {
        if (shouldRunRef.current) startRecognition();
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
  }, [beginDeepgram, language]);

  const start = useCallback(() => {
    if (shouldRunRef.current) return;
    shouldRunRef.current = true;
    setError(null);
    if (!browserSpeechAdapter.isSupported()) {
      setSupported(false);
      beginDeepgram();
      return;
    }
    activeEngineRef.current = 'browser';
    setEngine('browser');
    // Start synchronously inside the button click so the browser's user-activation requirement is preserved.
    startRecognition();
  }, [beginDeepgram, startRecognition]);

  const stop = useCallback(() => {
    shouldRunRef.current = false;
    activeEngineRef.current = 'browser';
    cloud.stop();
    setEngine('browser');
    if (restartTimerRef.current !== null) window.clearTimeout(restartTimerRef.current);
    restartTimerRef.current = null;
    recognitionRef.current?.stop();
    recognitionRef.current = null;
    setLine(null);
    setStatus('idle');
  }, [cloud.stop]);

  useEffect(() => () => {
    shouldRunRef.current = false;
    cloud.stop();
    if (restartTimerRef.current !== null) window.clearTimeout(restartTimerRef.current);
    recognitionRef.current?.abort();
  }, []);

  return { status: engine === 'deepgram' ? cloud.status : status, error: engine === 'deepgram' ? cloud.error : error, supported, engine, line: engine === 'deepgram' ? cloud.line : line, localModelStatus, prepareLocalModel, start, stop };
}
