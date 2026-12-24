import { useState } from 'react';
import { AlertTriangle, Check, Database, Globe2, HardDrive, RotateCcw, ShieldCheck, Trash2 } from 'lucide-react';
import { useSettings } from '../hooks/useSettings';
import { clearSettings } from '../lib/settings';
import { LANGUAGES } from '../lib/types';

export function SettingsPage() {
  const { settings, updateSettings, resetSettings } = useSettings();
  const [cleared, setCleared] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const clearLocalData = () => {
    clearSettings();
    try { sessionStorage.removeItem('voicecaption.overlay.credentials.v1'); } catch { /* Storage may be disabled. */ }
    resetSettings();
    setShowConfirm(false);
    setCleared(true);
    window.setTimeout(() => setCleared(false), 2200);
  };
  return (
    <div className="page-stack settings-page">
      <div className="page-heading-row"><div><div className="eyebrow">YOUR PREFERENCES</div><h1>Settings <span className="heading-period">.</span></h1><p className="page-intro">Control your language, local data, and recognition behavior.</p></div></div>
      <section className="panel settings-section"><div className="settings-section-heading"><span className="settings-section-icon"><Globe2 size={18} /></span><div><h2>Recognition</h2><p>Choose the language sent to your browser's speech service.</p></div></div><label className="field settings-field"><span>Default recognition language</span><select value={settings.recognitionLanguage} onChange={(event) => updateSettings({ recognitionLanguage: event.target.value })}>{LANGUAGES.map((language) => <option key={language.code} value={language.code}>{language.label}</option>)}</select></label><div className="settings-callout"><AlertTriangle size={16} /><p>Available languages and recognition quality depend on your browser and its speech provider. Automatic language detection is not enabled because support varies.</p></div></section>
      <section className="panel settings-section"><div className="settings-section-heading"><span className="settings-section-icon"><ShieldCheck size={18} /></span><div><h2>Privacy & processing</h2><p>Understand what stays in your browser and what may leave it.</p></div></div><div className="settings-detail-row"><div><strong>Raw microphone recordings</strong><small>Not saved by VoiceCaption.</small></div><span className="state-pill state-on">NOT STORED</span></div><div className="settings-detail-row"><div><strong>Speech recognition</strong><small>Browser-managed. Some providers process audio remotely.</small></div><span className="state-pill state-info">BROWSER</span></div><div className="settings-detail-row"><div><strong>Personal preferences</strong><small>Saved in local browser storage.</small></div><span className="state-pill state-on">LOCAL</span></div><div className="settings-detail-row"><div><strong>OBS session</strong><small>Temporary settings and transcript snapshots in Neon when enabled.</small></div><span className="state-pill state-info">OPTIONAL</span></div></section>
      <section className="panel settings-section"><div className="settings-section-heading"><span className="settings-section-icon"><Database size={18} /></span><div><h2>Overlay sessions</h2><p>Temporary shared state for your OBS Browser Source.</p></div></div><div className="settings-detail-row"><div><strong>Session duration</strong><small>Every public overlay URL expires after 4 hours.</small></div><span className="state-pill state-info">4 HOURS</span></div><div className="settings-detail-row"><div><strong>Database requirement</strong><small>Neon PostgreSQL is needed only to generate a separate OBS overlay link.</small></div><span className="state-pill state-info">OPTIONAL</span></div></section>
      <section className="panel settings-section danger-section"><div className="settings-section-heading"><span className="settings-section-icon"><HardDrive size={18} /></span><div><h2>Local data</h2><p>Reset your local preferences and forget this tab's overlay writer token.</p></div></div>{showConfirm ? <div className="confirm-row"><span>Clear local VoiceCaption data?</span><button className="button button-danger" onClick={clearLocalData}><Trash2 size={14} /> Confirm clear</button><button className="button button-secondary" onClick={() => setShowConfirm(false)}>Cancel</button></div> : <button className="button button-danger-ghost" onClick={() => setShowConfirm(true)}><Trash2 size={15} /> Clear local data</button>}{cleared && <span className="success-inline"><Check size={14} /> Local data cleared.</span>}</section>
      <div className="settings-bottom"><button className="text-button" onClick={resetSettings}><RotateCcw size={14} /> Reset appearance defaults</button><span>VoiceCaption v0.1 · MIT License</span></div>
    </div>
  );
}
