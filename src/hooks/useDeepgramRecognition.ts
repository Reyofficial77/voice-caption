import { useCallback, useRef, useState } from 'react';
import { DeepgramClient } from '@deepgram/sdk';
import type { SpeechStatus, SubtitleLine, SubtitleWord } from '../lib/types';

type TokenResponse = { accessToken?: string; expiresIn?: number; error?: string };

function languageCode(locale: string): string {
  const code = locale.trim();
  if (code.toLowerCase().startsWith('zh-')) return 'zh-CN';
  if (code.toLowerCase().startsWith('pt-')) return 'pt';
  if (code.toLowerCase().startsWith('en-')) return code;
  return code.split('-')[0]?.toLowerCase() || 'en';
}

function toPcm16(input: Float32Array, inputRate: number, outputRate: number): Uint8Array {
  const ratio = inputRate / outputRate;
  const outputLength = Math.floor(input.length / ratio);
  const samples = new Int16Array(outputLength);
  for (let index = 0; index < outputLength; index += 1) {
    const start = Math.floor(index * ratio);
    const end = Math.min(Math.floor((index + 1) * ratio), input.length);
    let sum = 0;
    for (let sampleIndex = start; sampleIndex < end; sampleIndex += 1) sum += input[sampleIndex] ?? 0;
    const sample = Math.max(-1, Math.min(1, sum / Math.max(1, end - start)));
    samples[index] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
  }
  return new Uint8Array(samples.buffer);
}

export function useDeepgramRecognition(language: string, deviceId = '') {
  const [status, setStatus] = useState<SpeechStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [line, setLine] = useState<SubtitleLine | null>(null);
  const runningRef = useRef(false);
  const generationRef = useRef(0);
  const cleanupRef = useRef<() => void>(() => undefined);
  const sessionStartedAtRef = useRef(0);

  const stop = useCallback(() => {
    runningRef.current = false;
    generationRef.current += 1;
    cleanupRef.current();
    cleanupRef.current = () => undefined;
    setStatus('idle');
    setLine(null);
  }, []);

  const start = useCallback(async () => {
    if (runningRef.current) return;
    runningRef.current = true;
    const generation = ++generationRef.current;
    setStatus('idle');
    setError(null);
    setLine(null);

    let stream: MediaStream | null = null;
    let audioContext: AudioContext | null = null;
    let source: MediaStreamAudioSourceNode | null = null;
    let processor: ScriptProcessorNode | null = null;
    let silentGain: GainNode | null = null;
    let socketOpen = false;
    let closeConnection: (() => void) | null = null;
    const cleanup = () => {
      socketOpen = false;
      if (processor) {
        processor.onaudioprocess = null;
        try { processor.disconnect(); } catch { /* Already disconnected. */ }
      }
      if (source) { try { source.disconnect(); } catch { /* Already disconnected. */ } }
      if (silentGain) { try { silentGain.disconnect(); } catch { /* Already disconnected. */ } }
      stream?.getTracks().forEach((track) => track.stop());
      if (audioContext && audioContext.state !== 'closed') void audioContext.close();
      try { closeConnection?.(); } catch { /* Socket may already be closed. */ }
    };
    cleanupRef.current = cleanup;

    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Microphone capture requires HTTPS and a browser with MediaDevices support.');
      const audioConstraints: MediaTrackConstraints = {
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
      };

      // Begin microphone permission and AudioContext resume before awaiting the token request.
      // This preserves browser user activation when Deepgram is started from the Studio button.
      audioContext = new AudioContext({ latencyHint: 'interactive' });
      const resumePromise = audioContext.resume();
      const tokenPromise = (async () => {
        const response = await fetch('/api/v1/speech-token', { method: 'POST', cache: 'no-store' });
        const data = await response.json().catch(() => ({})) as TokenResponse;
        if (!response.ok || !data.accessToken) {
          throw new Error(data.error || 'Deepgram could not authorize this streaming session. Check DEEPGRAM_API_KEY in Vercel.');
        }
        return data.accessToken;
      })();
      const streamPromise = navigator.mediaDevices.getUserMedia({ audio: audioConstraints, video: false }).then((media) => {
        stream = media;
        if (generation !== generationRef.current || !runningRef.current) media.getTracks().forEach((track) => track.stop());
        return media;
      });

      const [accessToken, media] = await Promise.all([tokenPromise, streamPromise, resumePromise])
        .then(([token, captured]) => [token, captured] as [string, MediaStream]);
      stream = media;
      if (generation !== generationRef.current) { cleanup(); return; }
      if (!audioContext || audioContext.state !== 'running') throw new Error('The browser suspended the microphone audio context. Allow audio playback for this site and start the session again.');

      const client = new DeepgramClient({ accessToken });
      const connection = await client.listen.v1.connect({
        model: 'nova-3',
        language: languageCode(language),
        diarize_model: 'latest',
        encoding: 'linear16',
        sample_rate: 16000,
        channels: 1,
        interim_results: 'true',
        punctuate: 'true',
        smart_format: 'true',
        utterance_end_ms: 1000,
      });
      closeConnection = () => connection.close();
      connection.on('message', (message) => {
        if (message.type !== 'Results') return;
        const alternative = message.channel?.alternatives?.[0];
        if (!alternative?.transcript?.trim()) return;
        const now = Date.now();
        const sessionStart = sessionStartedAtRef.current;
        const providerWords = alternative.words ?? [];
        const words: SubtitleWord[] = providerWords.map((word) => ({
          text: word.punctuated_word || word.word || '',
          startAt: sessionStart + word.start * 1000,
          endAt: sessionStart + word.end * 1000,
          ...(typeof word.speaker === 'number' ? { speaker: word.speaker } : {}),
        })).filter((word) => word.text.length > 0);
        if (!words.length) {
          const text = alternative.transcript.trim().split(/\s+/u);
          const duration = Math.max(300, text.length * 180);
          text.forEach((token, index) => words.push({
            text: token,
            startAt: now - duration + (duration * index) / text.length,
            endAt: now - duration + (duration * (index + 1)) / text.length,
          }));
        }
        const latestEnd = words[words.length - 1]?.endAt;
        if (typeof latestEnd === 'number') {
          const shift = now - latestEnd;
          words.forEach((word) => { word.startAt += shift; word.endAt += shift; });
        }
        const startedAt = words[0]?.startAt ?? now;
        setLine({
          words,
          startedAt,
          updatedAt: now,
          isFinal: Boolean(message.speech_final || message.is_final),
          timingQuality: providerWords.length ? 'provider' : 'estimated',
        });
      });
      connection.on('error', (cause) => {
        if (!runningRef.current || generation !== generationRef.current) return;
        runningRef.current = false;
        cleanup();
        setStatus('error');
        setError(cause instanceof Error ? cause.message : 'Deepgram streaming connection failed.');
      });
      connection.on('close', () => {
        if (!runningRef.current || generation !== generationRef.current) return;
        runningRef.current = false;
        cleanup();
        setStatus('error');
        setError('Deepgram closed the live transcription connection. Check your network and start a new session.');
      });

      connection.connect();
      await connection.waitForOpen();
      if (generation !== generationRef.current) { cleanup(); return; }
      socketOpen = true;
      sessionStartedAtRef.current = Date.now();
      setStatus('listening');

      if (!audioContext || !stream) throw new Error('Microphone audio stream is unavailable.');
      const activeContext = audioContext;
      const activeStream = stream;
      source = activeContext.createMediaStreamSource(activeStream);
      processor = activeContext.createScriptProcessor(4096, 1, 1);
      silentGain = audioContext.createGain();
      silentGain.gain.value = 0;
      processor.onaudioprocess = (event) => {
        if (!socketOpen || !runningRef.current) return;
        const audio = event.inputBuffer.getChannelData(0);
        const pcm = toPcm16(audio, activeContext.sampleRate, 16000);
        if (pcm.byteLength) {
          try { connection.sendMedia(pcm); }
          catch (cause) {
            runningRef.current = false;
            cleanup();
            cleanupRef.current = () => undefined;
            setStatus('error');
            setError(cause instanceof Error ? `Deepgram could not receive microphone audio: ${cause.message}` : 'Deepgram could not receive microphone audio.');
          }
        }
      };
      source.connect(processor);
      processor.connect(silentGain);
      silentGain.connect(activeContext.destination);
    } catch (cause) {
      if (generation !== generationRef.current) return;
      runningRef.current = false;
      cleanup();
      cleanupRef.current = () => undefined;
      setStatus('error');
      const message = cause instanceof Error ? cause.message : 'Could not start cloud speech recognition.';
      setError(message);
    }
  }, [deviceId, language]);

  return { status, error, line, start, stop };
}
