import React, { useState, useEffect } from 'react';
import { AppProvider } from './context/AppContext';
import { ToastProvider } from './context/ToastContext';
import { BottomNav } from './components/BottomNav';
import { PlayerList } from './components/PlayerList';
import { MatchSchedule } from './components/MatchSchedule';
import { StatsView } from './components/StatsView';
import { LiveFeed } from './components/LiveFeed';
import { ToastContainer } from './components/Toast';
import { Tab } from './types';
import { ChevronDown, Shield } from 'lucide-react';
import { useApp } from './context/AppContext';
import { Wordmark } from './components/Wordmark';
import { ModeSelection } from './components/ModeSelection';
import { CloudSessionManager } from './components/CloudSessionManager';
import { GoogleSheetsSessionManager } from './components/GoogleSheetsSessionManager';
import { GuestSessionManager } from './components/GuestSessionManager';
import { AdminPage, prefetchScreens } from './components/laterScreens';
import { ErrorScreen } from './components/ErrorScreen';

const GUEST_SESSION_READY_KEY = 'tennis-mate-guest-session-ready';
const CLOUD_SESSION_READY_KEY = 'tennis-mate-cloud-session-ready';
const SHEETS_SESSION_READY_KEY = 'tennis-mate-sheets-session-ready';

const MainLayout = () => {
  const { mode, matches, exitMode, leaveSession, sessionActive, unsavedCount } = useApp();
  // Reopening the app during play goes straight to the match in progress
  const [activeTab, setActiveTab] = useState<Tab>(() => matches.some(m => !m.isFinished) ? Tab.MATCHES : Tab.PLAYERS);
  const [guestSessionReady, setGuestSessionReady] = useState<boolean>(() => {
    return localStorage.getItem(GUEST_SESSION_READY_KEY) === 'true';
  });
  const [cloudSessionReady, setCloudSessionReady] = useState<boolean>(() => {
    return localStorage.getItem(CLOUD_SESSION_READY_KEY) === 'true';
  });
  const [sheetsSessionReady, setSheetsSessionReady] = useState<boolean>(() => {
    return localStorage.getItem(SHEETS_SESSION_READY_KEY) === 'true';
  });
  // Track whether Admin was opened from the CloudSessionManager (before a session was started)
  const [adminFromSessionManager, setAdminFromSessionManager] = useState(false);

  // Show Session Manager modals based on mode and session ready state
  const isAdminWithoutSession = adminFromSessionManager && activeTab === Tab.ADMIN;
  const showCloudSessionManager = mode === 'CLOUD' && !(cloudSessionReady && sessionActive) && !isAdminWithoutSession;
  const showGoogleSheetsSessionManager = mode === 'GOOGLE_SHEETS' && !(sheetsSessionReady && sessionActive);
  const showGuestSessionManager = mode === 'LOCAL' && !guestSessionReady;

  // Check if there are unfinished matches (warn before leaving)
  const hasUnfinishedMatches = matches.some(m => !m.isFinished);

  // Add beforeunload warning for unsaved data
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      // Only warn if there are unfinished or unsaved matches in Google Sheets or Cloud mode
      if ((mode === 'GOOGLE_SHEETS' || mode === 'CLOUD') && (hasUnfinishedMatches || unsavedCount > 0)) {
        e.preventDefault();
        e.returnValue = '저장되지 않은 경기 기록이 있습니다. 페이지를 떠나시겠습니까?';
        return e.returnValue;
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [mode, hasUnfinishedMatches, unsavedCount]);

  useEffect(() => {
    const timer = setTimeout(prefetchScreens, 2000);
    return () => clearTimeout(timer);
  }, []);

  if (!mode) {
    return <ModeSelection />;
  }

  const handleCloudSessionReady = () => {
    localStorage.setItem(CLOUD_SESSION_READY_KEY, 'true');
    setCloudSessionReady(true);
    setActiveTab(Tab.PLAYERS);
  };

  const handleSheetsSessionReady = () => {
    localStorage.setItem(SHEETS_SESSION_READY_KEY, 'true');
    setSheetsSessionReady(true);
    setActiveTab(Tab.PLAYERS);
  };

  const handleGuestSessionReady = () => {
    localStorage.setItem(GUEST_SESSION_READY_KEY, 'true');
    setGuestSessionReady(true);
    setActiveTab(Tab.PLAYERS);
  };

  // Called when user exits AdminPage via the back button
  const handleExitAdmin = () => {
    if (adminFromSessionManager) {
      // User entered Admin from the CloudSessionManager without starting a session.
      // Reset ready flag so the SESSION MANAGER appears again for a proper session start.
      setAdminFromSessionManager(false);
      localStorage.removeItem(CLOUD_SESSION_READY_KEY);
      setCloudSessionReady(false);
    }
  };

  // Back to the start screen of the same mode
  const handleNewMeeting = () => {
    if (unsavedCount > 0 && !window.confirm(`아직 저장하지 않은 경기가 ${unsavedCount}건 있습니다. 먼저 경기 탭에서 저장하는 편이 안전합니다. 그래도 나갈까요?`)) return;
    if (mode === 'LOCAL') {
      localStorage.removeItem(GUEST_SESSION_READY_KEY);
      setGuestSessionReady(false);
    } else if (mode === 'GOOGLE_SHEETS') {
      localStorage.removeItem(SHEETS_SESSION_READY_KEY);
      setSheetsSessionReady(false);
    } else {
      localStorage.removeItem(CLOUD_SESSION_READY_KEY);
      setCloudSessionReady(false);
    }
    leaveSession();
  };

  const handleSwitchMode = () => {
    if (unsavedCount > 0 && !window.confirm(`아직 저장하지 않은 경기가 ${unsavedCount}건 있습니다. 이 폰에는 남아 있지만 아직 공유되지 않았습니다. 저장 방식을 바꿀까요?`)) return;

    // Clear all session ready flags when switching modes
    localStorage.removeItem(GUEST_SESSION_READY_KEY);
    localStorage.removeItem(CLOUD_SESSION_READY_KEY);
    localStorage.removeItem(SHEETS_SESSION_READY_KEY);
    setGuestSessionReady(false);
    setCloudSessionReady(false);
    setSheetsSessionReady(false);
    exitMode();
  };

  return (
    <div className="min-h-screen bg-paper text-ink font-sans selection:bg-court selection:text-white">
      {/* The tabs start afresh with each meeting, and nothing stays reachable behind a start screen */}
      {!(showCloudSessionManager || showGoogleSheetsSessionManager || showGuestSessionManager) && (<>
      <header className="bg-surface border-b border-line sticky top-0 z-30">
        <div className="max-w-md mx-auto h-14 px-4 flex items-center justify-between gap-2">
          <Wordmark />
          <div className="flex items-center gap-1 -mr-2">
            {mode === 'CLOUD' && (
              <button
                onClick={() => setActiveTab(Tab.ADMIN)}
                className={`h-11 px-2.5 flex items-center gap-1 text-sm rounded-lg transition-colors hover:bg-sunken ${activeTab === Tab.ADMIN ? 'text-court font-bold' : 'text-ink-soft'}`}
              >
                <Shield size={15} /> 관리자
              </button>
            )}
            <button
              onClick={handleSwitchMode}
              aria-label="저장 방식 바꾸기"
              className="h-11 px-2.5 flex items-center gap-1 text-sm text-ink-soft rounded-lg transition-colors hover:bg-sunken"
            >
              {mode === 'LOCAL' ? '이 폰에 저장' : mode === 'GOOGLE_SHEETS' ? '내 시트' : '모임 기록'}
              <ChevronDown size={15} />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-md mx-auto p-4 h-full">
        {activeTab === Tab.PLAYERS && <PlayerList setTab={setActiveTab} onNewMeeting={handleNewMeeting} />}
        {activeTab === Tab.MATCHES && <MatchSchedule setTab={setActiveTab} />}
        {activeTab === Tab.FEED && <LiveFeed />}
        {activeTab === Tab.STATS && <StatsView />}
        {activeTab === Tab.ADMIN && <AdminPage setTab={setActiveTab} onExitAdmin={handleExitAdmin} />}
      </main>

      <BottomNav activeTab={activeTab} setTab={setActiveTab} />
      </>)}

      {/* Cloud Session Manager (full page) */}
      {showCloudSessionManager && (
        <div className="fixed inset-0 z-40 bg-paper overflow-y-auto">
            <CloudSessionManager
              onSessionReady={handleCloudSessionReady}
              onAdminClick={() => {
                // Temporarily mark ready so the modal doesn't overlay the Admin page,
                // but remember that no real session was started yet.
                setAdminFromSessionManager(true);
                localStorage.setItem(CLOUD_SESSION_READY_KEY, 'true');
                setCloudSessionReady(true);
                setActiveTab(Tab.ADMIN);
              }}
            />
        </div>
      )}

      {/* Google Sheets Session Manager (full page) */}
      {showGoogleSheetsSessionManager && <GoogleSheetsSessionManager onSessionReady={handleSheetsSessionReady} />}

      {/* Guest Session Manager (full page) */}
      {showGuestSessionManager && <GuestSessionManager onSessionReady={handleGuestSessionReady} />}
    </div>
  );
};

const App = () => {
  return (
    <ErrorScreen>
      <ToastProvider>
        <AppProvider>
          <MainLayout />
          <ToastContainer />
        </AppProvider>
      </ToastProvider>
    </ErrorScreen>
  );
};

export default App;