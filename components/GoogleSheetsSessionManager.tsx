import React, { useEffect, useState } from 'react';
import { AlertCircle, BookOpen, ChevronRight, Home, Loader2, Settings } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { MeetingStart } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import { GoogleSheetsGuide } from './GoogleSheetsGuide';
import { MeetingStartScreen } from './MeetingStartScreen';

interface Props {
    onSessionReady: () => void;
}

/** 자주 잘못 붙여 넣는 주소를 연결해 보기 전에 알려 준다 */
const urlProblem = (url: string): string | null => {
    if (/docs\.google\.com\/spreadsheets/.test(url)) return '시트 주소가 아니라 Apps Script를 배포하면 나오는 웹 앱 주소가 필요합니다. 연결 방법 5단계를 확인해 주세요.';
    if (/^https:\/\/script\.google\.com\/.+\/dev(\?.*)?$/.test(url)) return '테스트용 주소(/dev)입니다. 배포한 뒤 나오는, /exec로 끝나는 주소를 넣어 주세요.';
    if (!/^https:\/\/script\.google\.com\/.+\/exec(\?.*)?$/.test(url)) return '웹 앱 주소는 https://script.google.com으로 시작하고 /exec로 끝납니다. 주소가 잘리지 않았는지 확인해 주세요.';
    return null;
};

export const GoogleSheetsSessionManager = ({ onSessionReady }: Props) => {
    const { connectGoogleSheets, getGoogleSheetsUrl, getRecentLocations, startSheetsSession, sheetsDraft, resumeSheetsDraft, exitMode } = useApp();
    const { showToast } = useToast();
    const [connected, setConnected] = useState(() => !!getGoogleSheetsUrl());
    const [changing, setChanging] = useState(false);
    const [url, setUrl] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [showGuide, setShowGuide] = useState(false);
    const [places, setPlaces] = useState<string[]>([]);
    const [unreachable, setUnreachable] = useState(false);
    const [connections, setConnections] = useState(0);

    useEffect(() => {
        if (!connected) return;
        let cancelled = false;
        setUnreachable(false);
        getRecentLocations()
            .then(found => { if (!cancelled) setPlaces(found); })
            .catch(e => {
                console.error('Failed to read the sheet:', e);
                if (!cancelled) setUnreachable(true);
            });
        return () => { cancelled = true; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [connected, connections]);

    const handleConnect = async (e: React.FormEvent) => {
        e.preventDefault();
        const address = url.trim();
        const problem = urlProblem(address);
        setError(problem);
        if (problem) return;
        setIsLoading(true);
        try {
            await connectGoogleSheets(address);
            showToast('구글 시트에 연결했습니다.', 'success');
            setConnected(true);
            setChanging(false);
            setConnections(c => c + 1);
        } catch (err) {
            console.error(err);
            setError("시트에 연결하지 못했습니다. 인터넷 연결을 확인하고, 웹 앱을 배포할 때 액세스 권한을 '모든 사용자'로 골랐는지 확인해 주세요.");
        } finally {
            setIsLoading(false);
        }
    };

    if (showGuide) return <GoogleSheetsGuide onClose={() => setShowGuide(false)} />;

    if (connected && !changing) {
        const waiting = sheetsDraft?.matches.filter(m => !m.isFinished).length ?? 0;
        const unsaved = sheetsDraft?.unsaved ?? 0;
        return (
            <MeetingStartScreen
                title="내 구글 시트에 저장"
                desc="모임을 마칠 때 경기 결과를 시트에 저장합니다. 그 전까지는 이 폰에 보관합니다."
                notice={unreachable ? '지금은 시트를 열 수 없습니다. 모임은 그대로 기록할 수 있고, 저장은 인터넷이 연결된 뒤에 하면 됩니다.' : null}
                current={sheetsDraft && sheetsDraft.matches.length > 0 ? {
                    finished: sheetsDraft.matches.length - waiting, waiting, date: sheetsDraft.date, location: sheetsDraft.location,
                    warning: unsaved > 0 ? `시트에 저장하지 않은 경기 ${unsaved}건` : undefined,
                    onResume: () => { resumeSheetsDraft(); onSessionReady(); }
                } : undefined}
                rosterCount={sheetsDraft?.players.filter(p => p.active).length ?? 0}
                places={places}
                confirmStart={
                    unsaved > 0 ? `시트에 저장하지 않은 경기 ${unsaved}건이 지워집니다. 저장하려면 '취소'를 누르고 '이어서 하기'로 들어가세요. 그래도 새 모임을 시작할까요?`
                        : waiting > 0 ? `남은 경기 ${waiting}건이 지워집니다. 새 모임을 시작할까요?` : null
                }
                onStart={(start: MeetingStart) => { startSheetsSession(start); onSessionReady(); }}
            >
                <button
                    onClick={() => { setChanging(true); setUrl(''); setError(null); }}
                    className="w-full bg-surface border border-line rounded-xl p-4 flex items-center gap-3 text-left hover:border-court transition-colors"
                >
                    <Settings size={20} className="shrink-0 text-court" />
                    <span className="flex-1 font-bold">다른 시트에 연결</span>
                    <ChevronRight size={18} className="shrink-0 text-ink-mute" />
                </button>
            </MeetingStartScreen>
        );
    }

    return (
        <main className="fixed inset-0 z-40 bg-paper overflow-y-auto">
            <div className="max-w-md mx-auto px-5 pt-12 pb-8 space-y-5">
                <div>
                    <h1 className="text-[1.75rem] leading-snug">구글 시트 연결</h1>
                    <p className="mt-2 text-ink-soft">처음 한 번만 연결하면 됩니다. 준비는 PC에서 하세요.</p>
                </div>

                <button
                    onClick={() => setShowGuide(true)}
                    className="w-full bg-surface border border-line rounded-xl p-4 flex items-center gap-3 text-left hover:border-court transition-colors"
                >
                    <BookOpen size={20} className="shrink-0 text-court" />
                    <span className="flex-1">
                        <span className="block font-bold">연결 방법 보기</span>
                        <span className="block text-sm text-ink-mute mt-0.5">웹 앱 주소를 만드는 6단계 안내</span>
                    </span>
                    <ChevronRight size={18} className="shrink-0 text-ink-mute" />
                </button>

                <form onSubmit={handleConnect} noValidate className="space-y-3">
                    <label className="block text-sm font-bold text-ink-soft space-y-1">
                        <span className="block">웹 앱 주소(URL)</span>
                        <input
                            type="url"
                            value={url}
                            onChange={e => setUrl(e.target.value)}
                            placeholder="https://script.google.com/.../exec"
                            autoComplete="off"
                            aria-invalid={!!error}
                            aria-describedby={error ? 'sheets-url-error' : undefined}
                            className="w-full h-12 bg-surface border border-line-strong rounded-xl px-3 text-ink text-base placeholder:text-ink-mute"
                        />
                    </label>
                    {error && (
                        <p id="sheets-url-error" role="alert" className="flex gap-2 bg-danger-tint p-3 rounded-xl text-danger text-sm">
                            <AlertCircle size={18} className="shrink-0" /> {error}
                        </p>
                    )}
                    <button
                        type="submit"
                        disabled={isLoading || !url.trim()}
                        className="w-full h-12 bg-court text-white font-bold rounded-xl disabled:opacity-50 hover:bg-court-deep transition-colors flex items-center justify-center gap-2"
                    >
                        {isLoading && <Loader2 size={18} className="animate-spin" />}
                        {isLoading ? '연결 확인 중' : '연결하기'}
                    </button>
                </form>

                <button
                    onClick={connected ? () => setChanging(false) : exitMode}
                    className="flex items-center gap-2 h-11 text-ink-mute hover:text-ink transition-colors text-sm"
                >
                    {connected ? '취소하고 지금 시트 계속 쓰기' : <><Home size={16} /> 저장 방식 다시 고르기</>}
                </button>
            </div>
        </main>
    );
};
