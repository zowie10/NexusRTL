import { NexusProvider, useNexus } from './context/NexusContext';
import { SettingsModal } from './components/WorkspaceSettings';
import { storageRequest } from './data/sessionStorage';
import DegradeDialog from './components/DegradeDialog';
import PipelineStepper from './components/PipelineStepper';
import LeftPanel from './components/LeftPanel';
import RightPanel from './components/RightPanel';
import ThemeToggle from './components/ThemeToggle';
import SplashScreen from './components/SplashScreen';
import ResizeHandle from './components/ResizeHandle';
import AIChatPanel from './components/AIChatPanel';
import LandingPage from './components/LandingPage';
import ContactPage from './components/ContactPage';
import DocsPage from './components/DocsPage';
import ModelStatus from './components/ModelStatus';
import Workspace from './components/Workspace';
import { Sparkles, ArrowLeft, CheckCircle2 } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { providerConfig } from './data/providers';

export default function App() {
  return (
    <NexusProvider>
      <AppContent />
    </NexusProvider>
  );
}

function AppContent() {
  const { state, sessionReady } = useNexus();
  const [isBooting, setIsBooting] = useState(false);
  const [workspaceReady, setWorkspaceReady] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [leftWidth, setLeftWidth] = useState(40);
  const [page, setPage] = useState('landing');
  const [settingsTab, setSettingsTab] = useState(null);
  const [lang, setLang] = useState(() => localStorage.getItem('nexus_lang') === 'en' ? 'en' : 'zh');
  const [theme, setTheme] = useState(() => localStorage.getItem('theme') || 'system');
  const [storageConfig, setStorageConfig] = useState(null);
  const [storageError, setStorageError] = useState('');
  const openModels = () => setSettingsTab('models');

  useEffect(() => {
    localStorage.setItem('nexus_lang', lang);
    document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
  }, [lang]);

  useEffect(() => {
    localStorage.setItem('theme', theme);
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => document.documentElement.classList.toggle('dark', theme === 'dark' || (theme === 'system' && media.matches));
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [theme]);

  useEffect(() => {
    const shortcut = event => {
      if (event.defaultPrevented || event.isComposing || event.repeat || event.altKey || !(event.ctrlKey || event.metaKey) || event.key !== ',') return;
      if (!settingsTab && document.querySelector('dialog:modal')) return;
      event.preventDefault();
      setSettingsTab(current => current ? null : 'general');
    };
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, [settingsTab]);

  const apiUrl = state.apiUrl;
  const needsStorage = page === 'workspace' || Boolean(settingsTab);
  useEffect(() => {
    if (!needsStorage) return;
    let cancelled = false;
    storageRequest(apiUrl).then(config => {
      if (!cancelled) { setStorageConfig(config); setStorageError(''); }
    }).catch(error => { if (!cancelled) setStorageError(error.message); });
    return () => { cancelled = true; };
  }, [apiUrl, needsStorage]);

  const settings = settingsTab && <SettingsModal key={settingsTab} initialTab={settingsTab} modelsOnly={page !== 'workspace'} lang={lang} onLanguage={setLang} theme={theme} onTheme={setTheme} onClose={() => setSettingsTab(null)} apiUrl={apiUrl} storageConfig={storageConfig} storageError={storageError} onStorageChange={config => { setStorageConfig(config); setStorageError(''); }} />;
  const hasProviderConfig = providerConfig(state).isAuthenticated;

  useLayoutEffect(() => {
    if (!isBooting) return;
    const blockShortcuts = event => {
      if (!(event.ctrlKey || event.metaKey) || ![',', 'k', 'n'].includes(event.key)) return;
      event.stopImmediatePropagation();
    };
    window.addEventListener('keydown', blockShortcuts, true);
    return () => window.removeEventListener('keydown', blockShortcuts, true);
  }, [isBooting]);

  const [skeletonDelay, setSkeletonDelay] = useState(false);
  const hasBootPlayed = useRef(false);
  const enterWorkspace = () => {
    setWorkspaceReady(false);
    setSkeletonDelay(false);
    if (!hasBootPlayed.current) {
      hasBootPlayed.current = true;
      setIsBooting(true);
    } else {
      setIsBooting(false);
    }
    setPage('workspace');
  };
  const markWorkspaceReady = useCallback(() => setWorkspaceReady(true), []);
  const finishBoot = useCallback(() => {
    setIsBooting(false);
    setSkeletonDelay(true);
    setTimeout(() => setSkeletonDelay(false), 260);
  }, []);

  let pageContent;
  if (page === 'contact') {
    pageContent = <ContactPage onBack={() => setPage('landing')} />;
  } else if (page === 'docs') {
    pageContent = (
      <DocsPage
        onBack={() => setPage('landing')}
        onEnterWorkspace={enterWorkspace}
        onConfigAPI={openModels}
        onContact={() => setPage('contact')}
        lang={lang}
        onLanguage={setLang}
      />
    );
  } else if (page === 'workspace') {
    pageContent = (
      <div className={`nexus-workspace-page ${isBooting ? 'is-loading' : skeletonDelay ? 'is-skeleton' : 'is-revealed'}`}>
        {isBooting || skeletonDelay ? (
          <div className="nexus-workspace-skeleton" aria-hidden="true">
            <div className="nexus-workspace-skeleton-bg" />
            <aside className="sk-sidebar">
              <div className="sk-sidebar-header"><div className="sk-logo-dot" /><div className="sk-logo-text" /></div>
              <div className="sk-sidebar-actions">
                <div className="sk-btn" /><div className="sk-btn" /><div className="sk-btn" />
              </div>
              <div className="sk-label" /><div className="sk-row" />
              <div className="sk-label" /><div className="sk-row" /><div className="sk-row" />
              <div className="sk-sidebar-footer"><div className="sk-icon-btn" /></div>
            </aside>
            <main className="sk-main">
              <div className="sk-steps">
                <div className="sk-dot" /><div className="sk-step" />
                <div className="sk-arrow" /><div className="sk-dot muted" /><div className="sk-step" />
                <div className="sk-arrow" /><div className="sk-dot muted" /><div className="sk-step" />
                <div className="sk-arrow" /><div className="sk-dot muted" /><div className="sk-step" />
              </div>
              <div className="sk-center">
                <div className="sk-icon" />
                <div className="sk-title" />
                <div className="sk-subtitle" />
                <div className="sk-input" />
                <div className="sk-toolbar">
                  <div className="sk-chip" /><div className="sk-chip wide" /><div className="sk-chip" /><div className="sk-chip sm" />
                </div>
                <div className="sk-example" /><div className="sk-example" /><div className="sk-example" />
              </div>
            </main>
          </div>
        ) : null}
        <div className="nexus-workspace-content" inert={isBooting || skeletonDelay}>
          <Workspace lang={lang} theme={theme} onThemeChange={setTheme} storageConfig={storageConfig} storageError={storageError} onOpenSettings={(tab = 'general') => setSettingsTab(typeof tab === 'string' ? tab : 'general')} onConfigAPI={openModels} onHome={() => setPage('landing')} onReady={markWorkspaceReady} />
          <DegradeDialog />
        </div>
        {isBooting ? <div className="nexus-page-loader" aria-hidden="true" /> : settings}
      </div>
    );
  } else {
    pageContent = (
      <>
        <LandingPage
          onEnterApp={() => {
            if (hasProviderConfig) {
              enterWorkspace();
            } else {
              openModels();
            }
          }}
          onConfigAPI={openModels}
          lang={lang}
          onLanguage={setLang}
          theme={theme}
          onThemeChange={setTheme}
          onContact={() => setPage('contact')}
          onDocs={() => setPage('docs')}
          isAuthenticated={hasProviderConfig}
          modelName={state.llmModelName}
        />

        {settings}
        <DegradeDialog />
      </>
    );
  }

  return (
    <>
      {pageContent}
      {page === 'workspace' && isBooting && <SplashScreen ready={sessionReady && workspaceReady} onDone={finishBoot} />}
    </>
  );
}