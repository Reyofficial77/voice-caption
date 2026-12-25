import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, ArrowDownToLine, Check, CircleHelp, Copy, ExternalLink, Headphones, Mic, MonitorPlay, Pause, Play, RefreshCw, Settings2, ShieldAlert, Sparkles, Square, Volume2, Waves, X } from 'lucide-react';
import { SubtitleDisplay } from '../components/SubtitleDisplay';
import { useAudioMonitor } from '../hooks/useAudioMonitor';
import { useSettings } from '../hooks/useSettings';
import { useSpeechRecognition } from '../hooks/useSpeechRecognition';
import { createOverlaySession, stopOverlaySession, updateOverlaySession } from '../lib/api';
import { isLineVisible } from '../lib/timing';
import { LANGUAGES, type OverlaySnapshot, type SessionCredentials, type SubtitleSettings } from '../lib/types';

const CREDENTIALS_KEY = 'voicecaption.overlay.credentials.v1';

type PendingOverlaySync = {
  credentials: SessionCredentials;
  settings: SubtitleSettings;
  snapshot: OverlaySnapshot;
};

function readCredentialsFromStorage(storageName: 'localStorage' | 'sessionStorage'): SessionCredentials | null {
  try {
    const storage = window[storageName];
    const raw = storage.getItem(CREDENTIALS_KEY);
    if (!raw) return null;
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== 'object') return null;
    const credentials = value as Partial<SessionCredentials>;
    if (![credentials.sessionId, credentials.writeToken, credentials.overlayToken].every((part) => typeof part === 'string' && part.length > 0)) return null;
    return credentials as SessionCredentials;
  } catch {
    // A browser may block one storage API while allowing the other.
    return null;
  }
}

function readSavedCredentials(): SessionCredentials | null {
  const persistent = readCredentialsFromStorage('localStorage');
  const temporary = persistent ? null : readCredentialsFromStorage('sessionStorage');
  const saved = persistent ?? temporary;
  if (saved && !persistent) {
    try { window.localStorage.setItem(CREDENTIALS_KEY, JSON.stringify(saved)); } catch { /* Session storage remains the fallback. */ }
  }
  return saved;
}

function saveCredentials(credentials: SessionCredentials): boolean {
  const serialized = JSON.stringify(credentials);
  try {
    window.localStorage.setItem(CREDENTIALS_KEY, serialized);
    if (window.localStorage.getItem(CREDENTIALS_KEY) === serialized) {
      try { window.sessionStorage.removeItem(CREDENTIALS_KEY); } catch { /* Ignore migration cleanup failures. */ }
      return true;
    }
  } catch { /* Try session storage when persistent storage is unavailable. */ }
  try {
    window.sessionStorage.setItem(CREDENTIALS_KEY, serialized);
    return false;
  } catch {
    return false;
  }
}

function removeSavedCredentials(): void {
  try { localStorage.removeItem(CREDENTIALS_KEY); } catch { /* Storage may be unavailable. */ }
  try { sessionStorage.removeItem(CREDENTIALS_KEY); } catch { /* Storage may be unavailable. */ }
}

const CREDENTIALS_DB = 'voicecaption-browser';
const CREDENTIALS_STORE = 'session';
function openCredentialsDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) { reject(new Error('IndexedDB unavailable')); return; }
    const request = window.indexedDB.open(CREDENTIALS_DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(CREDENTIALS_STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Could not open browser storage.'));
  });
}
async function readIndexedCredentials(): Promise<SessionCredentials | null> {
  const db = await openCredentialsDb();
  return new Promise((resolve, reject) => {
    const request = db.transaction(CREDENTIALS_STORE, 'readonly').objectStore(CREDENTIALS_STORE).get(CREDENTIALS_KEY);
    request.onsuccess = () => {
      const value = request.result as Partial<SessionCredentials> | undefined;
      db.close();
      resolve(value && [value.sessionId, value.writeToken, value.overlayToken].every((part) => typeof part === 'string' && part.length > 0) ? value as SessionCredentials : null);
    };
    request.onerror = () => { db.close(); reject(request.error ?? new Error('Could not read saved OBS credentials.')); };
  });
}
async function writeIndexedCredentials(credentials: SessionCredentials): Promise<void> {
  const db = await openCredentialsDb();
  return new Promise((resolve, reject) => {
    const request = db.transaction(CREDENTIALS_STORE, 'readwrite').objectStore(CREDENTIALS_STORE).put(credentials, CREDENTIALS_KEY);
    request.onsuccess = () => { db.close(); resolve(); };
    request.onerror = () => { db.close(); reject(request.error ?? new Error('Could not save OBS credentials.')); };
  });
}
async function removeIndexedCredentials(): Promise<void> {
  try {
    const db = await openCredentialsDb();
    await new Promise<void>((resolve) => {
      const request = db.transaction(CREDENTIALS_STORE, 'readwrite').objectStore(CREDENTIALS_STORE).delete(CREDENTIALS_KEY);
      request.onsuccess = request.onerror = () => { db.close(); resolve(); };
    });
  } catch { /* Browser storage may be unavailable. */ }
}
function createOverlayUrl(credentials: SessionCredentials): string {
  return `${window.location.origin}/overlay/${credentials.overlayToken}`;
}

export function StudioPage() {
  const { settings, updateSettings } = useSettings();
  const [running, setRunning] = useState(false);
  const [paused, setPaused] = useState(false);
  const [sessionCredentials, setSessionCredentials] = useState<SessionCredentials | null>(() => readSavedCredentials());
  const [isRestoringCredentials, setIsRestoringCredentials] = useState(true);
  const overlayUrl = sessionCredentials ? createOverlayUrl(sessionCredentials) : '';
  const [notice, setNotice] = useState<{ type: 'error' | 'success' | 'info'; text: string } | null>(null);
  const [isCreatingOverlay, setIsCreatingOverlay] = useState(false);
  const [copied, setCopied] = useState(false);
  const [selectedSpeaker, setSelectedSpeaker] = useState('all');
  const [overlaySyncState, setOverlaySyncState] = useState<'idle' | 'syncing' | 'synced' | 'error'>('idle');
  const audio = useAudioMonitor();
  const speech = useSpeechRecognition(settings.recognitionLanguage, audio.selectedDeviceId);
  const syncPendingRef = useRef<PendingOverlaySync | null>(null);
  const syncBusyRef = useRef(false);
  const syncSignatureRef = useRef('');
  const syncRetryAtRef = useRef(0);
  const liveStateRef = useRef({ line: speech.line, running, paused, settings, selectedSpeaker });
  liveStateRef.current = { line: speech.line, running, paused, settings, selectedSpeaker };
  const queueOverlaySync = useCallback((credentials: SessionCredentials, nextSettings: typeof settings, snapshot: OverlaySnapshot) => {
    syncPendingRef.current = { credentials, settings: nextSettings, snapshot };
    if (syncBusyRef.current) return;
    syncBusyRef.current = true;
    void (async () => {
      while (syncPendingRef.current) {
        const pending = syncPendingRef.current;
        syncPendingRef.current = null;
        setOverlaySyncState('syncing');
        try {
          await updateOverlaySession(pending.credentials, pending.settings, pending.snapshot);
          setOverlaySyncState('synced');
        } catch (cause) {
          syncSignatureRef.current = '';
          syncRetryAtRef.current = Date.now() + 2000;
          setOverlaySyncState('error');
          setNotice({ type: 'error', text: cause instanceof Error ? `OBS overlay sync failed: ${cause.message}` : 'OBS overlay sync failed. Check the database connection.' });
        }
      }
      syncBusyRef.current = false;
    })();
  }, []);
  const startSession = async () => {
    setNotice(null);
    speech.start();
    setRunning(true);
    setPaused(false);
    try {
      await audio.start();
    } catch (cause) {
      setNotice({ type: 'error', text: `Speech recognition is still running, but the audio meter could not start: ${cause instanceof Error ? cause.message : 'Microphone meter unavailable.'}` });
    }
  };

  const pauseSession = () => {
    speech.stop();
    audio.stop();
    setPaused(true);
    setNotice({ type: 'info', text: 'Session paused. Resume to continue listening.' });
  };

  const resumeSession = async () => {
    setNotice(null);
    speech.start();
    setPaused(false);
    try {
      await audio.start();
    } catch (cause) {
      setNotice({ type: 'error', text: `Speech recognition is still running, but the audio meter could not resume: ${cause instanceof Error ? cause.message : 'Microphone meter unavailable.'}` });
    }
  };

  const endSession = async () => {
    speech.stop();
    audio.stop();
    setRunning(false);
    setPaused(false);
    if (sessionCredentials) {
      try { await stopOverlaySession(sessionCredentials); } catch { /* A previously stopped overlay session can be ignored. */ }
    }
    setSessionCredentials(null);
    setOverlaySyncState('idle');
    syncSignatureRef.current = '';
    removeSavedCredentials();
    void removeIndexedCredentials();
    setNotice({ type: 'info', text: 'Session ended. Your microphone has been released.' });
  };

  useEffect(() => {
    let mounted = true;
    const restoreCredentials = async () => {
      const existing = readSavedCredentials();
      if (existing) {
        await writeIndexedCredentials(existing).catch(() => undefined);
        if (mounted) setIsRestoringCredentials(false);
        return;
      }
      try {
        const saved = await readIndexedCredentials();
        if (mounted && saved) {
          setSessionCredentials(saved);
          saveCredentials(saved);
        }
      } catch {
        // Keep the create-link action available if browser storage cannot be read.
      } finally {
        if (mounted) setIsRestoringCredentials(false);
      }
    };
    void restoreCredentials();
    return () => { mounted = false; };
  }, []);

  const makeOverlay = async () => {
    setIsCreatingOverlay(true);
    setNotice(null);
    try {
      if (sessionCredentials) await stopOverlaySession(sessionCredentials).catch(() => undefined);
      const credentials = await createOverlaySession(settings);
      setSessionCredentials(credentials);
      const savedPersistently = saveCredentials(credentials);
      const indexedSaved = await writeIndexedCredentials(credentials).then(() => true).catch(() => false);
      syncSignatureRef.current = '';
      setOverlaySyncState('idle');
      setNotice({ type: 'success', text: (savedPersistently || indexedSaved) ? 'OBS overlay link saved in persistent browser storage. It stays active until you stop or replace it.' : 'Persistent browser storage is blocked. Copy the URL before closing this tab.' });
    } catch (cause) {
      setNotice({ type: 'error', text: cause instanceof Error ? cause.message : 'Could not create the OBS overlay. Check Neon setup.' });
    } finally {
      setIsCreatingOverlay(false);
    }
  };

  useEffect(() => {
    if (!sessionCredentials) return;
    const publishLatestSnapshot = () => {
      if (Date.now() < syncRetryAtRef.current) return;
      const current = liveStateRef.current;
      const selectedLine = current.line && current.selectedSpeaker !== 'all' ? { ...current.line, words: current.line.words.filter((word) => word.speaker === Number(current.selectedSpeaker)) } : current.line;
      const active = current.running && !current.paused && isLineVisible(selectedLine, Date.now(), current.settings.disappearanceDelayMs);
      const snapshot: OverlaySnapshot = { line: active ? selectedLine : null, active, updatedAt: Date.now() };
      const signature = JSON.stringify({ settings: current.settings, line: snapshot.line, active: snapshot.active });
      if (signature === syncSignatureRef.current) return;
      syncSignatureRef.current = signature;
      queueOverlaySync(sessionCredentials, current.settings, snapshot);
    };
    publishLatestSnapshot();
    const timer = window.setInterval(publishLatestSnapshot, 200);
    return () => window.clearInterval(timer);
  }, [sessionCredentials, queueOverlaySync]);

  useEffect(() => {
    if (speech.status === 'error') {
      audio.stop();
      setRunning(false);
      setPaused(false);
    }
  }, [speech.status, audio.stop]);

  useEffect(() => () => {
    speech.stop();
    audio.stop();
  }, []);

  const copyOverlay = async () => {
    if (!overlayUrl) return;
    try {
      await navigator.clipboard.writeText(overlayUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setNotice({ type: 'error', text: 'Clipboard permission was blocked. Copy the URL manually.' });
    }
  };

  const currentLine = speech.line && selectedSpeaker !== 'all' ? { ...speech.line, words: speech.line.words.filter((word) => word.speaker === Number(selectedSpeaker)) } : speech.line;
  const availableSpeakers = [...new Set((speech.line?.words ?? []).map((word) => word.speaker).filter((speaker): speaker is number => typeof speaker === 'number'))].sort((a, b) => a - b);
  const speechLabel = speech.status === 'listening' ? 'Listening' : speech.status === 'unsupported' ? 'Unsupported browser' : speech.status === 'error' ? 'Recognition error' : paused ? 'Paused' : running ? 'Starting' : 'Standby';

  return (
    <div className="page-stack">
      <div className="page-heading-row">
        <div><div className="eyebrow">YOUR CREATOR WORKSPACE</div><h1>Studio <span className="heading-period">.</span></h1><p className="page-intro">Turn your voice into live captions. Your next stream starts here.</p></div>
        <div className={`session-state ${running && !paused ? 'state-live' : ''}`}><span className="status-dot" />{running && !paused ? 'SESSION LIVE' : paused ? 'SESSION PAUSED' : 'READY TO START'}</div>
      </div>

      {notice && <div className={`notice notice-${notice.type}`} role="status"><span>{notice.type === 'error' ? <AlertCircle size={17} /> : notice.type === 'success' ? <Check size={17} /> : <CircleHelp size={17} />}</span><p>{notice.text}</p><button className="icon-button" onClick={() => setNotice(null)} aria-label="Dismiss notice"><X size={15} /></button></div>}

      <div className="studio-grid">
        <section className="studio-main-column">
          <article className="panel session-panel">
            <div className="panel-heading"><div><div className="panel-kicker">01 / CAPTURE</div><h2>Microphone & recognition</h2><p>Choose a language and start your live session.</p></div><div className={`engine-chip ${speech.status === 'listening' ? 'engine-ready' : ''}`}><span className="engine-dot" /> {speech.engine === 'deepgram' ? 'Deepgram Streaming' : speech.supported ? 'Browser Speech API' : 'Cloud fallback on start'}</div></div>
            <div className="control-grid">
              <label className="field"><span>Recognition language</span><select value={settings.recognitionLanguage} onChange={(event) => updateSettings({ recognitionLanguage: event.target.value })} disabled={running && !paused}>{LANGUAGES.map((option) => <option key={option.code} value={option.code}>{option.label}</option>)}</select></label>
              <label className="field"><span>Microphone input</span><select value={audio.selectedDeviceId} onChange={(event) => audio.setSelectedDeviceId(event.target.value)} disabled={audio.isCapturing}><option value="">Default microphone</option>{audio.devices.map((device) => <option key={device.deviceId} value={device.deviceId}>{device.label}</option>)}</select></label>
            </div>
            <div className="audio-meter-block">
              <div className="meter-label-row"><span><Volume2 size={15} /> Input activity</span><span className={audio.isVoiceActive ? 'meter-active-label' : ''}>{audio.isCapturing ? audio.isVoiceActive ? 'Audio above threshold' : 'Waiting for audio' : 'Microphone inactive'}</span></div>
              <div className="audio-meter" aria-label={`Microphone level ${audio.level} percent`}><div className="audio-meter-fill" style={{ width: `${audio.level}%` }} /></div>
            </div>
            <div className="session-actions">
              {!running ? <button className="button button-primary button-large" onClick={() => void startSession()}><Mic size={17} /> Start live session</button> : paused ? <button className="button button-primary" onClick={() => void resumeSession()}><Play size={16} /> Resume</button> : <button className="button button-secondary" onClick={pauseSession}><Pause size={16} /> Pause</button>}
              {running && <button className="button button-danger-ghost" onClick={() => void endSession()}><Square size={14} /> End session</button>}
              {!running && <span className="action-hint">Microphone permission is requested only when you start.</span>}
            </div>
            {audio.error && <p className="inline-error"><AlertCircle size={14} /> {audio.error}</p>}
            {speech.error && <p className="inline-error"><AlertCircle size={14} /> {speech.error}</p>}
            {!running && speech.localModelStatus === 'downloadable' && <button className="text-button" onClick={() => void speech.prepareLocalModel()}><ArrowDownToLine size={13} /> Download on-device speech model for {settings.recognitionLanguage}</button>}
            <div className="engine-disclosure"><ShieldAlert size={16} /><p><strong>{speech.engine === 'deepgram' ? 'Cloud streaming recognition.' : 'Browser-managed recognition.'}</strong> {speech.engine === 'deepgram' ? 'Audio is streamed securely to Deepgram for live transcription and word timestamps. This fallback requires the deployment owner to configure DEEPGRAM_API_KEY; provider usage may be billable.' : 'VoiceCaption automatically switches to Deepgram if browser recognition is unavailable or fails. Browser recognition may send audio to the browser provider; the selected microphone is only guaranteed for the audio meter.'}</p></div>
          </article>

          <article className="panel transcript-panel">
            <div className="panel-heading panel-heading-compact"><div><div className="panel-kicker">02 / LIVE OUTPUT</div><h2>Transcript preview</h2></div><div className={`transcript-badge ${speech.status === 'listening' ? 'badge-live' : ''}`}><span className="status-dot" />{speechLabel}</div></div>
            {speech.engine === 'deepgram' && availableSpeakers.length > 0 && <label className="field speaker-filter"><span>Caption speaker</span><select value={selectedSpeaker} onChange={(event) => setSelectedSpeaker(event.target.value)}><option value="all">All speakers</option>{availableSpeakers.map((speaker) => <option key={speaker} value={String(speaker)}>Speaker {speaker + 1} (detected)</option>)}</select><small>Choose your voice to hide other detected speakers. Speaker numbers may change between sessions.</small></label>}
            <div className="transcript-canvas">
              {currentLine?.words.length ? <SubtitleDisplay line={currentLine} settings={settings} /> : <div className="transcript-empty"><div className="empty-wave"><i /><i /><i /><i /><i /></div><strong>Your words will appear here</strong><span>Start a live session and begin speaking.</span></div>}
            </div>
            <div className="transcript-foot"><span><Waves size={14} /> {currentLine?.words.length ?? 0} words in current segment</span><span className="timing-tag">Timing: estimated</span></div>
          </article>
        </section>

        <aside className="studio-side-column">
          <article className="panel overlay-panel">
            <div className="panel-kicker">03 / STREAM OUTPUT</div><h2>OBS overlay</h2><p className="panel-copy">Add a clean, transparent caption layer to your stream.</p>
            <div className="overlay-mini-preview"><div className="mini-checker" /><div className="mini-caption">Your voice <strong>matters.</strong></div><span className="mini-label">TRANSPARENT PREVIEW</span></div>
            {isRestoringCredentials ? <button className="button button-primary button-full" disabled><RefreshCw className="spin" size={16} /> Restoring saved OBS link…</button> : overlayUrl ? <div className="overlay-url-block"><span>YOUR OVERLAY URL</span><div className="url-row"><input readOnly value={overlayUrl} aria-label="OBS overlay URL" /><button className="icon-button copy-button" onClick={() => void copyOverlay()} aria-label="Copy overlay URL">{copied ? <Check size={16} /> : <Copy size={16} />}</button></div><button className="button button-primary button-full" onClick={() => void copyOverlay()}>{copied ? <Check size={16} /> : <Copy size={15} />}{copied ? 'Copied' : 'Copy OBS URL'}</button><button className="text-button regenerate-link" onClick={() => void makeOverlay()} disabled={isCreatingOverlay}><RefreshCw size={12} /> Generate a fresh link</button></div> : <button className="button button-primary button-full" onClick={() => void makeOverlay()} disabled={isCreatingOverlay}>{isCreatingOverlay ? <RefreshCw className="spin" size={16} /> : <MonitorPlay size={16} />}{isCreatingOverlay ? 'Creating link…' : 'Create OBS overlay link'}</button>}
            <div className="overlay-expiry"><CircleHelp size={14} /><span>Links stay active until stopped or replaced. Neon is required for cross-context OBS sync.</span></div>
            <a className="panel-text-link" href="https://obsproject.com/kb/browser-source" target="_blank" rel="noreferrer">OBS Browser Source guide <ExternalLink size={13} /></a>
          </article>
          <article className="panel status-panel">
            <div className="panel-heading panel-heading-compact"><div><div className="panel-kicker">SYSTEM CHECK</div><h2>Session health</h2></div><Settings2 size={17} className="muted-icon" /></div>
            <div className="health-row"><span className="health-icon"><Mic size={15} /></span><div><strong>Microphone meter</strong><small>{audio.isCapturing ? 'Connected' : 'Not active'}</small></div><span className={`health-state ${audio.isCapturing ? 'health-ok' : ''}`}>{audio.isCapturing ? 'READY' : 'IDLE'}</span></div>
            <div className="health-row"><span className="health-icon"><Headphones size={15} /></span><div><strong>Speech recognition</strong><small>{speech.engine === 'deepgram' ? 'Deepgram streaming engine' : speech.supported ? 'Browser API detected' : 'Cloud fallback available'}</small></div><span className={`health-state ${speech.supported ? 'health-ok' : 'health-warn'}`}>{speech.status === 'listening' || speech.supported ? 'READY' : 'CHECK'}</span></div>
            <div className="health-row"><span className="health-icon"><ShieldAlert size={15} /></span><div><strong>Speaker detection</strong><small>{speech.engine === "deepgram" ? "Deepgram diarization enabled" : "Available with Deepgram streaming"}</small></div><span className={`health-state ${speech.engine === "deepgram" ? "health-ok" : "health-warn"}`}>{speech.engine === "deepgram" ? "ON" : "OFF"}</span></div>
            <div className="health-row"><span className="health-icon"><MonitorPlay size={15} /></span><div><strong>OBS connection</strong><small>{!sessionCredentials ? 'Not connected' : overlaySyncState === 'syncing' ? 'Sending latest captions…' : overlaySyncState === 'error' ? 'Overlay update failed' : overlaySyncState === 'synced' ? 'Captions synced to OBS' : 'Overlay session created'}</small></div><span className={`health-state ${overlaySyncState === 'synced' ? 'health-ok' : overlaySyncState === 'error' ? 'health-warn' : ''}`}>{!sessionCredentials ? 'IDLE' : overlaySyncState === 'error' ? 'ERROR' : overlaySyncState === 'synced' ? 'SYNCED' : 'WAIT'}</span></div>
            <a className="panel-text-link" href="/overlay-editor">Customize subtitle appearance <ArrowDownToLine size={13} /></a>
          </article>
        </aside>
      </div>
      <div className="bottom-note"><Sparkles size={14} /><span>VoiceCaption is free and open source. Organizations can self-host their own instance instead of sharing this public deployment.</span></div>
    </div>
  );
}
