import { NavLink, Outlet } from 'react-router-dom';
import { Captions, CircleHelp, LayoutDashboard, Settings2, ShieldCheck, Sparkles } from 'lucide-react';

const links = [
  { to: '/studio', label: 'Studio', icon: LayoutDashboard },
  { to: '/overlay-editor', label: 'Overlay editor', icon: Captions },
  { to: '/settings', label: 'Settings', icon: Settings2 },
];

const mobileLinks = [...links, { to: '/privacy', label: 'Help', icon: CircleHelp }];

export function AppShell() {
  return (
    <div className="app-frame">
      <aside className="sidebar">
        <NavLink to="/studio" className="brand-lockup" aria-label="VoiceCaption home">
          <span className="brand-mark"><img src="/icons/feather-mic.svg" alt="" /></span>
          <span className="brand-name">voicecaption<span className="brand-period">.</span></span>
        </NavLink>
        <div className="sidebar-label">WORKSPACE</div>
        <nav className="side-nav" aria-label="Main navigation">
          {links.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
              <Icon size={17} strokeWidth={1.9} /><span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-spacer" />
        <div className="local-card">
          <div className="local-card-icon"><ShieldCheck size={17} /></div>
          <div><strong>Local-first by default</strong><p>Audio is not stored by VoiceCaption.</p></div>
        </div>
        <NavLink to="/privacy" className="nav-link quiet-link"><CircleHelp size={16} /><span>Privacy & help</span></NavLink>
        <div className="sidebar-footer"><span className="status-dot" /> Free & open source <span className="footer-version">v0.1</span></div><a className="sidebar-github-link" href="https://github.com/Reyofficial77/voice-caption" target="_blank" rel="noreferrer"><i className="feather-icon feather-github" aria-hidden="true" /> View official GitHub repository</a>
      </aside>
      <div className="main-column">
        <header className="topbar">
          <div className="breadcrumb"><span>VoiceCaption</span><span className="crumb-slash">/</span><strong>Creator workspace</strong></div>
          <div className="topbar-right"><a className="topbar-chip topbar-github" href="https://github.com/Reyofficial77/voice-caption" target="_blank" rel="noreferrer"><i className="feather-icon feather-github" aria-hidden="true" /> GitHub</a><span className="topbar-chip"><Sparkles size={13} /> Built for creators</span><span className="avatar-mark">VC</span></div>
        </header>
        <main className="page-content"><Outlet /></main>
      </div>
      <nav className="mobile-nav" aria-label="Mobile navigation">
        {mobileLinks.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} className={({ isActive }) => `mobile-nav-link ${isActive ? 'active' : ''}`}>
            <Icon size={18} strokeWidth={1.9} /><span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
