import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import { Play, BookOpen, AlertCircle, Settings, Loader2, Home, AlertTriangle, RefreshCw } from 'lucide-react';
import { GoogleSheetsGuide } from './GoogleSheetsGuide';
import { LocationPicker } from './LocationPicker';

interface Props {
    onSessionReady: () => void;
}

export const GoogleSheetsSessionManager = ({ onSessionReady }: Props) => {
    // 1. AppContext
    const {
        setGoogleSheetsUrl,
        testGoogleSheetsConnection,
        loadGoogleSheetsData,
        getGoogleSheetsUrl,
        addPlayer,
        getAllPlayers,
        resetData,
        sessionLocation,
        setSessionLocation,
        getRecentLocations,
        sessionDate,
        setSessionDate,
        exitMode,
        hasSheetsDraft,
        resumeSheetsDraft
    } = useApp();
    const { showToast } = useToast();

    // 2. State
    const [url, setUrl] = useState('');
    const [savedUrl, setSavedUrl] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [showGuide, setShowGuide] = useState(false);
    const [mode, setMode] = useState<'LANDING' | 'SETUP'>('LANDING'); // Internal mode
    const [suggestions, setSuggestions] = useState<string[]>([]);

    useEffect(() => {
        const saved = getGoogleSheetsUrl();
        if (saved) {
            setSavedUrl(saved);
            setMode('LANDING');
            // Fetch recent locations for suggestions, removing duplicates
            getRecentLocations().then(locs => {
                const uniqueLocs = Array.from(new Set(locs));
                setSuggestions(uniqueLocs);
            });
            // Initialize Date if empty
            if (!sessionDate) {
                // Correct local time for datetime-local
                const now = new Date();
                now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
                setSessionDate(now.toISOString().slice(0, 16));
            }
        } else {
            setMode('SETUP');
        }
    }, [getGoogleSheetsUrl, getRecentLocations, sessionDate, setSessionDate]);

    // 3. Handlers

    // Starting over drops the unsaved record, so ask first
    const confirmDiscardDraft = () =>
        !hasSheetsDraft || window.confirm('저장하지 않은 기록이 있습니다. 계속하면 그 기록은 지워집니다. 계속할까요?');

    const handleResumeDraft = () => {
        resumeSheetsDraft();
        onSessionReady();
    };

    const handleConnect = async () => {
        if (!url.trim()) return;
        if (!url.includes('script.google.com')) {
            setError('주소가 올바르지 않습니다. script.google.com으로 시작하는 웹 앱 주소를 입력해 주세요.');
            return;
        }
        if (!confirmDiscardDraft()) return;
        setIsLoading(true);
        setError(null);
        try {
            // Save URL first
            await setGoogleSheetsUrl(url.trim());

            // Test connection
            await testGoogleSheetsConnection(); // This usually verifies Get request

            // If success
            showToast('구글 시트에 연결했습니다.', 'success');

            // Auto-load data and setup defaults
            await loadGoogleSheetsData();
            await ensurePlayersExist();

            // Setup complete
            onSessionReady();
        } catch (e) {
            console.error(e);
            setError('시트에 연결하지 못했습니다. 주소와 인터넷 연결, 웹 앱 배포 설정을 확인해 주세요.');
        } finally {
            setIsLoading(false);
        }
    };

    const handleUseCurrent = async () => {
        if (!confirmDiscardDraft()) return;
        setIsLoading(true);
        try {
            // User requested: Start FRESH session but keep connection.
            // Do NOT load past matches into active session.
            // resetData() will clear matches and restore default players.
            // BUG FIX: resetData() clears sessionLocation and sessionDate, so we preserve them.
            const savedLocation = sessionLocation;
            const savedDate = sessionDate;

            resetData();

            // Restore session metadata
            if (savedLocation) setSessionLocation(savedLocation);
            if (savedDate) setSessionDate(savedDate);

            showToast('모임을 시작했습니다.', 'success');
            onSessionReady();
        } catch (e) {
            showToast('모임을 시작하지 못했습니다. 다시 시도해 주세요.', 'error', 8000);
        } finally {
            setIsLoading(false);
        }
    };

    const handleBackToModeSelection = () => {
        if (confirm("저장 방식 선택 화면으로 돌아갈까요?")) {
            exitMode();
        }
    };

    // Helper to ensure we have players (Deadlock prevention)
    const ensurePlayersExist = async () => {
        const currentPlayers = await getAllPlayers();
        if (currentPlayers.length === 0) {
            showToast('시트가 비어 있어 기본 선수를 추가합니다.', 'info');
            const defaultNames = ['Nadal', 'Federer', 'Djokovic', 'Murray', 'Alcaraz'];
            for (const name of defaultNames) {
                await addPlayer(name);
            }
        }
    };

    const navToSetup = () => {
        setMode('SETUP');
        setUrl('');
    };

    if (showGuide) return <GoogleSheetsGuide onClose={() => setShowGuide(false)} />;

    return (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-in fade-in">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl shadow-xl max-w-md w-full max-h-[90vh] overflow-x-hidden overflow-y-auto">

                {/* Mode: LANDING (Choice) */}
                {mode === 'LANDING' && (
                    <div className="p-6 space-y-6 animate-in slide-in-from-bottom-4 fade-in duration-300">
                        <div className="flex items-center justify-between">
                            <h2 className="text-xl font-bold text-slate-100">구글 시트에 연결됨</h2>
                        </div>
                        <p className="text-sm text-slate-400 -mt-4">경기가 끝나면 내 시트에 기록을 저장합니다.</p>

                        {hasSheetsDraft && (
                            <div className="bg-amber-900/30 border border-amber-700/50 rounded-xl p-4">
                                <p className="text-amber-300 font-medium text-sm">저장하지 않은 기록이 있습니다</p>
                                <button
                                    onClick={handleResumeDraft}
                                    disabled={isLoading}
                                    className="mt-3 w-full py-3 bg-amber-400 text-slate-900 font-bold rounded-lg hover:bg-amber-300 transition-colors disabled:opacity-50"
                                >
                                    이어서 하기
                                </button>
                            </div>
                        )}

                        <div className="bg-slate-800/50 p-4 rounded-xl border border-slate-700/50 space-y-4">
                            <LocationPicker
                                value={sessionLocation}
                                onChange={setSessionLocation}
                                suggestions={suggestions}
                                className="w-full"
                            />
                            <div className="space-y-1">
                                <div className="grid grid-cols-[3fr_2fr] gap-2">
                                    <div className="space-y-1">
                                        <label className="text-xs font-bold text-slate-400">날짜</label>
                                        <input
                                            type="date"
                                            aria-label="날짜"
                                            value={sessionDate.split('T')[0] || ''}
                                            onChange={(e) => setSessionDate(e.target.value + 'T' + (sessionDate.split('T')[1] || '00:00'))}
                                            className="picker-field w-full bg-slate-900 border border-slate-700 rounded-lg px-1.5 py-2 text-white text-base text-center focus:border-tennis-green outline-none"
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <label className="text-xs font-bold text-slate-400">시간</label>
                                        <input
                                            type="time"
                                            aria-label="시간"
                                            value={sessionDate.split('T')[1] || '00:00'}
                                            onChange={(e) => setSessionDate((sessionDate.split('T')[0] || '') + 'T' + e.target.value)}
                                            className="picker-field w-full bg-slate-900 border border-slate-700 rounded-lg px-1.5 py-2 text-white text-base text-center focus:border-tennis-green outline-none"
                                        />
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="space-y-3">
                            <button
                                onClick={handleUseCurrent}
                                disabled={isLoading}
                                className="w-full bg-tennis-green hover:bg-[#d4e157] text-slate-900 font-bold p-4 rounded-xl text-left transition-all group relative overflow-hidden"
                            >
                                <div className="flex items-center justify-between z-10 relative">
                                    <span className="flex items-center gap-2">
                                        {isLoading ? <Loader2 className="animate-spin" /> : <Play size={20} />}
                                        새 모임 시작
                                    </span>
                                </div>
                                <p className="text-xs text-slate-800 font-mono mt-1 font-medium truncate z-10 relative">
                                    시트 주소: {savedUrl}
                                </p>
                            </button>

                            <button
                                onClick={navToSetup}
                                disabled={isLoading}
                                className="w-full bg-slate-800 hover:bg-slate-700 border border-slate-700 hover:border-blue-400 p-4 rounded-xl text-left transition-all group"
                            >
                                <div className="flex items-center justify-between mb-1">
                                    <span className="font-bold text-slate-200 group-hover:text-blue-400 transition-colors">다른 시트 연결</span>
                                    <Settings size={16} className="text-blue-400" />
                                </div>
                                <p className="text-xs text-slate-400">다른 웹 앱 주소를 입력합니다</p>
                            </button>
                        </div>
                    </div>
                )}

                {/* Mode: SETUP */}
                {mode === 'SETUP' && (
                    <div className="p-6 space-y-6 animate-in slide-in-from-right-4 fade-in duration-300">
                        <div className="flex items-center justify-between">
                            <h2 className="text-xl font-bold text-slate-100">구글 시트 연결</h2>
                            {savedUrl && (
                                <button onClick={() => setMode('LANDING')} className="text-sm text-slate-400 hover:text-white px-3 py-2.5 -mr-3">
                                    취소
                                </button>
                            )}
                        </div>

                        <div className="space-y-3">
                            <label className="text-xs font-bold text-slate-400">웹 앱 주소(URL)</label>
                            <input
                                value={url}
                                onChange={e => setUrl(e.target.value)}
                                placeholder="https://script.google.com/..."
                                aria-label="웹 앱 주소"
                                className="w-full bg-slate-800 border border-slate-700 rounded-xl p-3 text-white text-base placeholder:text-slate-400 focus:border-tennis-green outline-none font-mono"
                            />
                            <button onClick={() => setShowGuide(true)} className="py-3 text-sm text-blue-400 font-medium flex items-center gap-1 hover:underline">
                                <BookOpen size={14} /> 연결 방법 보기
                            </button>
                        </div>

                        {error && (
                            <div className="flex bg-red-500/10 p-3 rounded-lg gap-2 text-red-400 text-xs items-start">
                                <AlertCircle size={16} className="shrink-0 mt-0.5" />
                                <span>{error}</span>
                            </div>
                        )}

                        <button
                            onClick={handleConnect}
                            disabled={isLoading || !url}
                            className="w-full bg-tennis-green text-slate-900 font-bold py-3 rounded-xl disabled:opacity-50 hover:bg-[#d4e157] transition-colors flex justify-center"
                        >
                            {isLoading ? <Loader2 className="animate-spin" /> : '연결하고 불러오기'}
                        </button>
                    </div>
                )}

                {/* Back to Mode Selection */}
                <button
                    onClick={handleBackToModeSelection}
                    className="w-full py-4 flex items-center justify-center gap-2 text-slate-400 hover:text-white transition-colors text-sm border-t border-slate-800"
                >
                    <Home size={16} />
                    <span>저장 방식 다시 고르기</span>
                </button>
            </div>
        </div>
    );
};
