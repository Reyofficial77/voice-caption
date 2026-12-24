import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { SettingsProvider } from './hooks/useSettings';
import { LandingPage } from './pages/LandingPage';
import { OverlayEditorPage } from './pages/OverlayEditorPage';
import { OverlayPage } from './pages/OverlayPage';
import { PrivacyPage } from './pages/PrivacyPage';
import { SettingsPage } from './pages/SettingsPage';
import { StudioPage } from './pages/StudioPage';

export function App() {
  return (
    <SettingsProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/overlay/:token" element={<OverlayPage />} />
          <Route element={<AppShell />}>
            <Route path="/studio" element={<StudioPage />} />
            <Route path="/overlay-editor" element={<OverlayEditorPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/privacy" element={<PrivacyPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </SettingsProvider>
  );
}
