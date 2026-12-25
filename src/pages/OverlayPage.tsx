import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { SubtitleDisplay } from '../components/SubtitleDisplay';
import { ApiError, getOverlaySnapshot } from '../lib/api';
import { DEFAULT_SETTINGS, type OverlaySnapshot, type SubtitleSettings } from '../lib/types';

export function OverlayPage() {
  const { token = '' } = useParams();

  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const appRoot = document.getElementById('root');
    const previous = {
      html: html.style.background,
      body: body.style.background,
      appRoot: appRoot?.style.background ?? '',
    };
    html.style.background = 'transparent';
    body.style.background = 'transparent';
    if (appRoot) appRoot.style.background = 'transparent';
    return () => {
      html.style.background = previous.html;
      body.style.background = previous.body;
      if (appRoot) appRoot.style.background = previous.appRoot;
    };
  }, []);
  const [settings, setSettings] = useState<SubtitleSettings>(DEFAULT_SETTINGS);
  const [snapshot, setSnapshot] = useState<OverlaySnapshot>({ line: null, active: false, updatedAt: 0 });
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    let timer = 0;
    let terminated = false;
    const refresh = async () => {
      let nextDelay = 350;
      try {
        const result = await getOverlaySnapshot(token);
        if (!active) return;
        setSettings({ ...DEFAULT_SETTINGS, ...result.settings });
        setSnapshot(result.status === 'active' ? result.snapshot : { line: null, active: false, updatedAt: Date.now() });
        setError(false);
        if (result.status === 'stopped') terminated = true;
      } catch (cause) {
        if (active) setError(true);
        if (cause instanceof ApiError && (cause.status === 400 || cause.status === 404)) terminated = true;
        else nextDelay = 5000;
      } finally {
        if (active && !terminated) timer = window.setTimeout(() => void refresh(), nextDelay);
      }
    };
    void refresh();
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [token]);

  const showDebug = new URLSearchParams(window.location.search).get('debug') === '1';
  return (
    <main className="obs-overlay-page">
      <SubtitleDisplay line={snapshot.active ? snapshot.line : null} settings={settings} transparent forceVisible={snapshot.active} />
      {showDebug && <div className="overlay-debug">{error ? 'Overlay API unavailable; retrying.' : `API connected · ${snapshot.active ? 'LIVE' : 'WAITING'} · ${snapshot.line?.words.length ?? 0} words · updated ${snapshot.updatedAt ? new Date(snapshot.updatedAt).toLocaleTimeString() : 'never'}`}</div>}
    </main>
  );
}
