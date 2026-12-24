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
import { Shield } from 'lucide-react';
import { useApp } from './context/AppContext';
import { ModeSelection } from './components/ModeSelection';
import { CloudSessionManager } from './components/CloudSessionManager';
import { GoogleSheetsSessionManager } from './components/GoogleSheetsSessionManager';
import { GuestSessionManager } from './components/GuestSessionManager';
import { AdminPage } from './components/AdminPage';

const GUEST_SESSION_READY_KEY = 'tennis-mate-guest-session-ready';
const CLOUD_SESSION_READY_KEY = 'tennis-mate-cloud-session-ready';
const SHEETS_SESSION_READY_KEY = 'tennis-mate-sheets-session-ready';

const MainLayout = () => {
  const { mode, players, matches, exitMode, sessionActive, unsavedCount } = useApp();
  const [activeTab, setActiveTab] = useState<Tab>(Tab.PLAYERS);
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

  // Check if there's existing data in Guest mode
  const hasExistingGuestData = mode === 'LOCAL' && (matches.length > 0 || players.some(p => p.stats.matchesPlayed > 0));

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

  const handleSwitchMode = () => {
    if (unsavedCount > 0 && !window.confirm(`아직 저장하지 않은 경기가 ${unsavedCount}건 있습니다. 이 폰에는 남아 있지만 아직 공유되지 않았습니다. 모드를 바꿀까요?`)) return;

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
    <div className="min-h-screen bg-slate-950 text-slate-100 font-sans selection:bg-tennis-green selection:text-slate-900">
      <header className="p-4 flex items-center justify-center bg-slate-900 shadow-md border-b border-slate-800 sticky top-0 z-10">
        {mode === 'CLOUD' && (
          <button
            onClick={() => setActiveTab(Tab.ADMIN)}
            className={`absolute left-3 min-h-[40px] flex items-center gap-1 text-xs font-bold px-2 rounded border transition-colors ${
              activeTab === Tab.ADMIN
                ? 'text-tennis-green border-tennis-green'
                : 'text-slate-400 border-slate-700 hover:text-white hover:border-slate-500'
            }`}
            title="관리자"
          >
            <Shield size={14} /> 관리
          </button>
        )}
        <h1 className="text-xl font-black italic tracking-tighter text-tennis-green flex items-center gap-2">
          <span className="w-3 h-3 bg-tennis-green rounded-full animate-pulse"></span>
          TENNIS MATE
        </h1>
        {mode && (
          <button
            onClick={handleSwitchMode}
            aria-label="저장 방식 바꾸기"
            className="absolute right-3 min-h-[40px] text-xs font-bold text-slate-400 hover:text-white border border-slate-700 rounded px-2"
          >
            {mode === 'LOCAL' ? '이 폰' : mode === 'GOOGLE_SHEETS' ? '내 시트' : '모임'} 모드
          </button>
        )}
      </header>

      <main className="max-w-md mx-auto p-4 h-full">
        {activeTab === Tab.PLAYERS && <PlayerList setTab={setActiveTab} />}
        {activeTab === Tab.MATCHES && <MatchSchedule setTab={setActiveTab} />}
        {activeTab === Tab.FEED && <LiveFeed />}
        {activeTab === Tab.STATS && <StatsView />}
        {activeTab === Tab.ADMIN && <AdminPage setTab={setActiveTab} onExitAdmin={handleExitAdmin} />}
      </main>

      <BottomNav activeTab={activeTab} setTab={setActiveTab} />

      {/* Cloud Session Manager Modal */}
      {showCloudSessionManager && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-slate-900 rounded-2xl shadow-2xl max-w-md w-full max-h-[90vh] overflow-y-auto border border-slate-800 animate-in zoom-in-95 duration-200">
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
        </div>
      )}

      {/* Google Sheets Session Manager Modal */}
      {showGoogleSheetsSessionManager && <GoogleSheetsSessionManager onSessionReady={handleSheetsSessionReady} />}

      {/* Guest Session Manager Modal */}
      {showGuestSessionManager && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-slate-900 rounded-2xl shadow-2xl max-w-md w-full max-h-[90vh] overflow-y-auto border border-slate-800 animate-in zoom-in-95 duration-200">
            <GuestSessionManager
              onSessionReady={handleGuestSessionReady}
              isExistingSession={hasExistingGuestData}
            />
          </div>
        </div>
      )}
    </div>
  );
};

const App = () => {
  return (
    <ToastProvider>
      <AppProvider>
        <MainLayout />
        <ToastContainer />
      </AppProvider>
    </ToastProvider>
  );
};

export default App;