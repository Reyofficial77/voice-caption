import { useCallback, useEffect, useRef, useState } from 'react';
import { getMeterAudioConstraints } from '../features/audio/constraints';

type InputDevice = { deviceId: string; label: string };
type AudioMonitorResult = {
  devices: InputDevice[];
  selectedDeviceId: string;
  setSelectedDeviceId: (id: string) => void;
  level: number;
  isVoiceActive: boolean;
  isCapturing: boolean;
  error: string | null;
  start: () => Promise<void>;
  stop: () => void;
};

export function useAudioMonitor(): AudioMonitorResult {
  const [devices, setDevices] = useState<InputDevice[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState('');
  const [level, setLevel] = useState(0);
  const [isVoiceActive, setIsVoiceActive] = useState(false);
  const [isCapturing, setIsCapturing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const contextRef = useRef<AudioContext | null>(null);
  const frameRef = useRef<number | null>(null);
  const generationRef = useRef(0);

  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    const list = await navigator.mediaDevices.enumerateDevices();
    const inputs = list.filter((device) => device.kind === 'audioinput').map((device, index) => ({
      deviceId: device.deviceId,
      label: device.label || `Microphone ${index + 1}`,
    }));
    setDevices(inputs);
    setSelectedDeviceId((current) => current && inputs.some((input) => input.deviceId === current) ? current : '');
  }, []);

  const stop = useCallback(() => {
    generationRef.current += 1;
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    frameRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    void contextRef.current?.close();
    contextRef.current = null;
    setLevel(0);
    setIsVoiceActive(false);
    setIsCapturing(false);
  }, []);

  const start = useCallback(async () => {
    stop();
    const generation = generationRef.current;
    setError(null);
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Microphone capture requires a supported browser and HTTPS.');
      const audio = getMeterAudioConstraints(selectedDeviceId);
      const stream = await navigator.mediaDevices.getUserMedia({ audio, video: false });
      if (generation !== generationRef.current) { stream.getTracks().forEach((track) => track.stop()); return; }
      streamRef.current = stream;
      const context = new AudioContext();
      contextRef.current = context;
      if (context.state === 'suspended') await context.resume();
      if (generation !== generationRef.current) return;
      const source = context.createMediaStreamSource(stream);
      const analyser = context.createAnalyser();
      analyser.fftSize = 1024;
      source.connect(analyser);
      const samples = new Uint8Array(analyser.fftSize);
      let lastUiUpdate = 0;
      setIsCapturing(true);
      await refreshDevices();
      if (generation !== generationRef.current) return;
      const measure = (timestamp: number) => {
        if (timestamp - lastUiUpdate >= 50) {
          lastUiUpdate = timestamp;
          analyser.getByteTimeDomainData(samples);
          let sum = 0;
          for (const sample of samples) {
            const normalized = (sample - 128) / 128;
            sum += normalized * normalized;
          }
          const rms = Math.sqrt(sum / samples.length);
          const normalizedLevel = Math.min(100, Math.round(rms * 340));
          setLevel(normalizedLevel);
          setIsVoiceActive(normalizedLevel > 8);
        }
        frameRef.current = requestAnimationFrame(measure);
      };
      frameRef.current = requestAnimationFrame(measure);
    } catch (cause) {
      stop();
      const message = cause instanceof Error ? cause.message : 'Unable to access the microphone.';
      setError(message);
      throw new Error(message);
    }
  }, [refreshDevices, selectedDeviceId, stop]);

  useEffect(() => {
    const mediaDevices = navigator.mediaDevices;
    const handleDeviceChange = () => { void refreshDevices().catch(() => undefined); };
    void refreshDevices().catch(() => undefined);
    mediaDevices?.addEventListener('devicechange', handleDeviceChange);
    return () => {
      mediaDevices?.removeEventListener('devicechange', handleDeviceChange);
      stop();
    };
  }, [refreshDevices, stop]);

  return { devices, selectedDeviceId, setSelectedDeviceId, level, isVoiceActive, isCapturing, error, start, stop };
}
