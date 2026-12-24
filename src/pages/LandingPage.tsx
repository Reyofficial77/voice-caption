import { Link } from 'react-router-dom';
import { ArrowRight, Captions, Check, CirclePlay, Mic2, MonitorPlay, ShieldCheck, Waves } from 'lucide-react';

export function LandingPage() {
  return (
    <div className="landing-page">
      <nav className="landing-nav wrap-wide">
        <Link to="/" className="brand-lockup"><span className="brand-mark"><img src="/icons/feather-mic.svg" alt="" /></span><span className="brand-name">voicecaption<span className="brand-period">.</span></span></Link>
        <div className="landing-nav-links"><a href="#how-it-works">How it works</a><a href="#privacy">Privacy</a><a className="github-nav-link" href="https://github.com/Reyofficial77/voice-caption" target="_blank" rel="noreferrer"><i className="feather-icon feather-github" aria-hidden="true" /> GitHub</a><span className="landing-open-source"><Check size={15} /> Open source</span></div>
        <Link to="/studio" className="button button-small button-primary">Open studio <ArrowRight size={15} /></Link>
      </nav>
      <section className="landing-hero wrap-wide">
        <div className="hero-copy">
          <div className="eyebrow"><span className="eyebrow-dot" /> LIVE CAPTIONS, WITHOUT THE FUSS</div>
          <h1>Your voice.<br /><span>On screen.</span></h1>
          <p className="hero-lede">Live subtitles for streamers and creators. Configure your mic, shape your captions, and bring them straight into OBS.</p>
          <div className="hero-actions"><Link to="/studio" className="button button-primary button-large">Launch VoiceCaption <ArrowRight size={17} /></Link><a href="#how-it-works" className="text-link">See how it works <ArrowRight size={15} /></a></div>
          <div className="hero-proof"><span><Check size={14} /> No account</span><span><Check size={14} /> Free & open source</span><span><Check size={14} /> OBS ready</span></div>
        </div>
        <div className="hero-visual" aria-label="Live subtitle preview">
          <div className="visual-topbar"><div className="window-dots"><i /><i /><i /></div><span>LIVE PREVIEW / 1920 × 1080</span><span className="live-pill"><i /> LIVE</span></div>
          <div className="visual-screen">
            <div className="screen-grid" />
            <div className="screen-corner screen-corner-tl">REC 00:14:28</div>
            <div className="screen-corner screen-corner-br">VOICECAPTION · STUDIO</div>
            <div className="visual-subtitle"><span>Thanks for </span><strong>watching</strong><span> the stream!</span></div>
            <div className="visual-caption-label"><span className="visual-wave"><i /><i /><i /><i /><i /><i /><i /></span> LIVE CAPTIONS</div>
          </div>
          <div className="visual-bottom"><span><span className="status-dot" /> Recognition active</span><span>Word timing · Estimated</span></div>
        </div>
      </section>
      <section className="feature-strip wrap-wide" id="how-it-works">
        <div className="feature-item"><span className="feature-icon"><Mic2 size={19} /></span><div><strong>Speak naturally</strong><p>Use your microphone in the browser.</p></div></div>
        <div className="feature-item"><span className="feature-icon"><Waves size={19} /></span><div><strong>See it live</strong><p>Words appear as recognition updates.</p></div></div>
        <div className="feature-item"><span className="feature-icon"><MonitorPlay size={19} /></span><div><strong>Stream with captions</strong><p>Send a transparent overlay to OBS.</p></div></div>
      </section>
      <section className="how-section wrap-wide" id="privacy">
        <div className="section-heading"><div className="eyebrow">MADE TO STAY OUT OF YOUR WAY</div><h2>Everything you need.<br /><span>Nothing you don't.</span></h2></div>
        <div className="principles-grid">
          <article><ShieldCheck size={21} /><h3>Private by design</h3><p>VoiceCaption does not record or save your raw microphone audio. Browser speech services may process audio externally; check your browser's behavior.</p></article>
          <article><Captions size={21} /><h3>Built for OBS</h3><p>A dedicated transparent overlay keeps the viewer experience clean. No dashboard controls appear in your stream.</p></article>
          <article><CirclePlay size={21} /><h3>Start without an account</h3><p>Open the studio and get started. Personal preferences stay in your browser.</p></article>
        </div>
      </section>
      <footer className="landing-footer wrap-wide"><Link to="/" className="brand-lockup"><span className="brand-mark"><img src="/icons/feather-mic.svg" alt="" /></span><span className="brand-name">voicecaption<span className="brand-period">.</span></span></Link><span>Free, open-source live captions for creators.</span><span>© 2026 VoiceCaption · Icons by <a href="https://feathericons.com/" target="_blank" rel="noreferrer">Feather</a></span></footer>
    </div>
  );
}
