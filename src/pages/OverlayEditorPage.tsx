import { useMemo, useState } from 'react';
import { Check, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { SubtitleDisplay } from '../components/SubtitleDisplay';
import { useSettings } from '../hooks/useSettings';
import type { SubtitleLine } from '../lib/types';

const defaultPreviewText = 'This is how your captions will look.';

export function OverlayEditorPage() {
  const { settings, updateSettings, resetSettings } = useSettings();
  const [previewText, setPreviewText] = useState(defaultPreviewText);
  const sampleLine = useMemo<SubtitleLine>(() => {
    const now = Date.now();
    let cursor = now - 950;
    const words = previewText.trim().split(/\s+/).filter(Boolean).slice(0, 16).map((text) => {
      const startAt = cursor;
      cursor += 420;
      return { text, startAt, endAt: cursor };
    });
    return { words, startedAt: words[0]?.startAt ?? now, updatedAt: now + 2500, isFinal: false, timingQuality: 'estimated' };
  }, [previewText]);

  return (
    <div className="page-stack">
      <div className="page-heading-row"><div><div className="eyebrow">MAKE IT YOURS</div><h1>Overlay editor <span className="heading-period">.</span></h1><p className="page-intro">Shape the subtitles your viewers will see. Changes are saved in this browser.</p></div><button className="button button-secondary" onClick={resetSettings}><RotateCcw size={15} /> Reset defaults</button></div>
      <div className="editor-grid">
        <section className="panel editor-preview-panel">
          <div className="panel-heading panel-heading-compact"><div><div className="panel-kicker">LIVE CANVAS</div><h2>1920 × 1080 preview</h2></div><span className="preview-live-indicator"><i /> LIVE PREVIEW</span></div>
          <div className="editor-canvas">
            <div className="editor-safe-area" />
            <SubtitleDisplay line={sampleLine} settings={settings} forceVisible />
            <span className="canvas-hint">PREVIEW ONLY · TRANSPARENT BACKGROUND</span>
          </div>
          <label className="field preview-text-control"><span>Preview text</span><input type="text" maxLength={120} value={previewText} onChange={(event) => setPreviewText(event.target.value)} placeholder="Type a sample caption…" /></label><div className="preview-legend"><span><i className="legend-white" /> Normal text</span><span><i className="legend-yellow" /> Active word</span></div>
        </section>
        <section className="panel editor-controls">
          <div className="panel-heading panel-heading-compact"><div><div className="panel-kicker">STYLE CONTROLS</div><h2>Appearance</h2></div><SlidersHorizontal size={17} className="muted-icon" /></div>
          <label className="field"><span>Font family</span><select value={settings.fontFamily} onChange={(event) => updateSettings({ fontFamily: event.target.value })}><option value="Segoe UI, Arial, sans-serif">System sans</option><option value="Arial, sans-serif">Arial</option><option value="Verdana, sans-serif">Verdana</option><option value="Georgia, serif">Georgia</option><option value="Impact, sans-serif">Impact</option></select></label>
          <label className="field"><span>Font weight</span><select value={settings.fontWeight} onChange={(event) => updateSettings({ fontWeight: Number(event.target.value) as 700 | 800 })}><option value="700">Bold</option><option value="800">Extra bold</option></select></label>
          <div className="field"><div className="field-row"><label htmlFor="font-size">Font size</label><output>{Math.round(settings.fontSize * 1.25)}px</output></div><input id="font-size" type="range" min="24" max="96" step="1" value={settings.fontSize} onChange={(event) => updateSettings({ fontSize: Number(event.target.value) })} /></div>
          <div className="field"><div className="field-row"><label htmlFor="width">Subtitle width</label><output>{settings.widthPercent}%</output></div><input id="width" type="range" min="35" max="100" step="1" value={settings.widthPercent} onChange={(event) => updateSettings({ widthPercent: Number(event.target.value) })} /></div>
          <div className="field"><div className="field-row"><label htmlFor="outline">Text outline</label><output>{settings.outlineWidth}px</output></div><input id="outline" type="range" min="0" max="8" step="1" value={settings.outlineWidth} onChange={(event) => updateSettings({ outlineWidth: Number(event.target.value) })} /></div>
          <div className="color-control-grid">
            <label className="color-field"><span>Normal text</span><div><input type="color" value={settings.textColor} onChange={(event) => updateSettings({ textColor: event.target.value })} /><code>{settings.textColor}</code></div></label>
            <label className="color-field"><span>Active word</span><div><input type="color" value={settings.highlightColor} onChange={(event) => updateSettings({ highlightColor: event.target.value })} /><code>{settings.highlightColor}</code></div></label>
            <label className="color-field"><span>Outline</span><div><input type="color" value={settings.outlineColor} onChange={(event) => updateSettings({ outlineColor: event.target.value })} /><code>{settings.outlineColor}</code></div></label>
          </div>
          <div className="field"><span>Alignment</span><div className="segmented-control"><button className={settings.alignment === 'left' ? 'selected' : ''} onClick={() => updateSettings({ alignment: 'left' })}>Left</button><button className={settings.alignment === 'center' ? 'selected' : ''} onClick={() => updateSettings({ alignment: 'center' })}>Center</button><button className={settings.alignment === 'right' ? 'selected' : ''} onClick={() => updateSettings({ alignment: 'right' })}>Right</button></div></div>
          <div className="field"><span>Vertical position</span><div className="segmented-control"><button className={settings.verticalPosition === 'top' ? 'selected' : ''} onClick={() => updateSettings({ verticalPosition: 'top' })}>Top</button><button className={settings.verticalPosition === 'middle' ? 'selected' : ''} onClick={() => updateSettings({ verticalPosition: 'middle' })}>Middle</button><button className={settings.verticalPosition === 'bottom' ? 'selected' : ''} onClick={() => updateSettings({ verticalPosition: 'bottom' })}>Bottom</button></div></div>
          <div className="editor-control-divider"><span>ANIMATION</span></div>
          <label className="field"><span>Entrance animation</span><select value={settings.entranceAnimation} onChange={(event) => updateSettings({ entranceAnimation: event.target.value as typeof settings.entranceAnimation })}><option value="none">None</option><option value="fade">Fade</option><option value="fade-up">Fade up</option><option value="fade-down">Fade down</option><option value="slide-up">Slide up</option><option value="slide-down">Slide down</option><option value="slide-left">Slide left</option><option value="slide-right">Slide right</option><option value="zoom">Zoom in</option><option value="pop">Pop</option><option value="flip">3D flip</option><option value="blur">Blur in</option><option value="bounce">Bounce in</option></select></label>
          <label className="field"><span>Exit animation</span><select value={settings.exitAnimation} onChange={(event) => updateSettings({ exitAnimation: event.target.value as typeof settings.exitAnimation })}><option value="none">None</option><option value="fade">Fade out</option><option value="fade-up">Fade up</option><option value="fade-down">Fade down</option><option value="slide-up">Slide up</option><option value="slide-down">Slide down</option><option value="slide-left">Slide left</option><option value="slide-right">Slide right</option><option value="zoom">Zoom out</option><option value="pop">Pop out</option><option value="flip">3D flip</option><option value="blur">Blur out</option></select></label>
          <label className="field"><span>Easing</span><select value={settings.animationEasing} onChange={(event) => updateSettings({ animationEasing: event.target.value as typeof settings.animationEasing })}><option value="linear">Linear</option><option value="ease">Ease</option><option value="ease-in">Ease in</option><option value="ease-out">Ease out</option><option value="ease-in-out">Ease in-out</option><option value="ease-out-in">Ease out-in</option></select></label>
          <div className="field"><div className="field-row"><label htmlFor="animation-duration">Animation duration</label><output>{settings.animationDurationMs}ms</output></div><input id="animation-duration" type="range" min="150" max="1200" step="25" value={settings.animationDurationMs} onChange={(event) => updateSettings({ animationDurationMs: Number(event.target.value) })} /></div>
          <div className="field"><div className="field-row"><label htmlFor="delay">Disappear delay</label><output>{(settings.disappearanceDelayMs / 1000).toFixed(1)}s</output></div><input id="delay" type="range" min="0" max="5000" step="100" value={settings.disappearanceDelayMs} onChange={(event) => updateSettings({ disappearanceDelayMs: Number(event.target.value) })} /></div>
          <div className="field"><div className="field-row"><label htmlFor="opacity">Background opacity</label><output>{Math.round(settings.backgroundOpacity * 100)}%</output></div><input id="opacity" type="range" min="0" max="0.8" step="0.05" value={settings.backgroundOpacity} onChange={(event) => updateSettings({ backgroundOpacity: Number(event.target.value) })} /></div>
          <label className="toggle-row"><span><strong>Text shadow</strong><small>Helps captions stand out on bright footage.</small></span><input type="checkbox" checked={settings.shadow} onChange={(event) => updateSettings({ shadow: event.target.checked })} /></label>
          <label className="field"><span>Maximum lines</span><select value={settings.maxLines} onChange={(event) => updateSettings({ maxLines: Number(event.target.value) })}><option value="1">1 line</option><option value="2">2 lines</option><option value="3">3 lines</option><option value="4">4 lines</option></select></label>
          <div className="saved-note"><Check size={14} /> Changes are saved automatically. Font size scales with the preview and OBS canvas width.</div>
        </section>
      </div>
    </div>
  );
}
