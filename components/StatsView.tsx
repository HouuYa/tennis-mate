
import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import { getStoredApiKey } from '../services/geminiService';
import { sortPlayers } from '../utils/playerUtils';
import { dayLabel, rankPlayers, shortPlace } from '../utils/records';
import { isSheetMatch } from '../services/GoogleSheetsDataService';
import { parseBackup } from '../utils/guestRecords';
import { downloadJson } from '../utils/download';
import { BarChart3, Send, Share2, Link as LinkIcon, Download, Upload, PieChart, Sparkles, BookOpen, ChevronRight, NotebookPen } from 'lucide-react';
import { Leaderboard } from './Leaderboard';
import { ResultShare } from './ResultShare';
import { InstallApp } from './InstallApp';
import { GeminiApiKeySettings } from './GeminiApiKeySettings';
import { AnalyticsView, NotesView, RecordsView, StatsAnalysisModal, TennisRulesChatModal } from './laterScreens';

export const StatsView: React.FC = () => {
  const { players, matches, exportData, importData, getShareableLink, mode, sessionLocation, sessionDate } = useApp();
  const { showToast } = useToast();
  const [importText, setImportText] = useState('');
  const [showImport, setShowImport] = useState(false);
  const [showAnalytics, setShowAnalytics] = useState(false);
  const [analysisPlayerId, setAnalysisPlayerId] = useState('');
  const [showRecords, setShowRecords] = useState(false);
  const [showNotes, setShowNotes] = useState(false);
  const [hasApiKey, setHasApiKey] = useState(false);
  const [showAICoachExpanded, setShowAICoachExpanded] = useState(false);
  const [showStatsAnalysis, setShowStatsAnalysis] = useState(false);
  const [showTennisChat, setShowTennisChat] = useState(false);

  const sortedPlayers = sortPlayers(players);

  const openAnalysis = (playerId: string) => {
    setAnalysisPlayerId(playerId);
    setShowAnalytics(true);
  };

  // Results to send: today's matches, not the past ones loaded from a sheet
  const finished = matches.filter(m => m.isFinished).sort((a, b) => (a.endTime || a.timestamp) - (b.endTime || b.timestamp));
  const todays = finished.filter(m => !isSheetMatch(m));
  const results = todays.length > 0 ? todays : finished;
  // The date chosen for the meeting, not the moment a result was typed in (Cloud keeps its date on the server)
  const chosenDay = mode !== 'CLOUD' && todays.length > 0 && sessionDate ? dayLabel(new Date(sessionDate).getTime()) : '';
  const firstDay = results.length > 0 ? dayLabel(Math.min(...results.map(m => m.timestamp))) : '';
  const lastDay = results.length > 0 ? dayLabel(Math.max(...results.map(m => m.timestamp))) : '';

  // Check if user has stored API key
  useEffect(() => {
    const apiKey = getStoredApiKey();
    setHasApiKey(!!apiKey);
  }, [mode]);

  // Determine if AI Coach should be shown
  const showAICoach = mode !== 'LOCAL'; // Hide in Guest mode

  const makeShareLink = (): string | null => {
    let link: string;
    try {
      link = getShareableLink();
    } catch (error) {
      console.error('Failed to build share link:', error);
      showToast("링크를 만들지 못했습니다. '백업 파일 저장'을 이용해 주세요.", "error");
      return null;
    }
    if (link.length > 4000) {
      showToast("경기가 많아 링크가 깁니다. 받은 폰에서 열리지 않으면 '백업 파일 저장'을 이용해 주세요.", "warning");
    }
    return link;
  };

  const copyShareLink = () => {
    const link = makeShareLink();
    if (!link) return;
    navigator.clipboard.writeText(link).then(
      () => showToast("링크를 복사했습니다. 이어서 기록할 폰으로 보내세요.", "success"),
      () => showToast("복사하지 못했습니다. 다시 시도해 주세요.", "error")
    );
  };

  const sendShareLink = () => {
    const url = makeShareLink();
    if (!url) return;
    navigator.share({ title: '테니스 모임 이어서 하기', url }).catch((error: Error) => {
      if (error.name !== 'AbortError') showToast("보내지 못했습니다. '링크 복사'를 이용해 주세요.", "error");
    });
  };

  const copyBackup = () => {
    navigator.clipboard.writeText(exportData()).then(
      () => showToast("백업을 복사했습니다. 메모나 메일에 붙여 넣어 보관하세요.", "success"),
      () => showToast("복사하지 못했습니다. '백업 파일 저장'을 이용해 주세요.", "error")
    );
  };

  const saveBackupFile = () => {
    downloadJson(exportData(), `tennis-mate-${new Date().toLocaleDateString('sv')}.json`);
  };

  const handleImport = (text: string) => {
    const backup = parseBackup(text);
    if (!backup) {
      showToast("백업 형식이 아닙니다. 파일이나 붙여 넣은 내용이 잘리지 않았는지 확인해 주세요.", "error");
      return;
    }
    const past = backup.past?.matches.length ?? 0;
    const dropped = mode !== 'LOCAL' && past > 0 ? ` 지난 모임의 경기 ${past}건은 '이 폰에 저장' 방식에서만 가져올 수 있어 빠집니다.` : '';
    const target = mode === 'LOCAL' ? '이 폰에 있는 기록 전체가' : '지금 모임의 선수와 경기가';
    if (!window.confirm(`${target} 백업(선수 ${backup.players.length}명, 경기 ${backup.matches.length + (mode === 'LOCAL' ? past : 0)}건)으로 바뀝니다.${dropped} 계속할까요?`)) return;
    try {
      importData(backup);
    } catch (error) {
      console.error('Failed to import backup:', error);
      showToast("이 폰의 저장 공간이 부족해 가져오지 못했습니다. 지금 기록은 그대로 있습니다.", "error");
      return;
    }
    showToast("백업을 가져왔습니다.", "success");
    setShowImport(false);
    setImportText('');
  };

  return (
    <div className="pb-20 space-y-6">
      <h2 className="text-2xl">기록</h2>

      {/* Leaderboard Table */}
      <div className="bg-surface rounded-xl overflow-hidden border border-line">
        <h3 className="px-4 pt-4 pb-2 font-bold">순위표</h3>
        <Leaderboard players={sortedPlayers} onSelect={openAnalysis} />
        <button
          onClick={() => setShowRecords(true)}
          className="w-full h-12 px-4 border-t border-line flex items-center justify-between text-sm font-bold text-court hover:bg-sunken"
        >
          전체 기간·월별 순위 보기 <ChevronRight size={18} />
        </button>
      </div>

      {results.length > 0 && (
        <section className="bg-surface p-4 rounded-xl border border-line space-y-3">
          <h3 className="font-bold">결과 보내기</h3>
          <ResultShare
            when={chosenDay || firstDay === lastDay ? chosenDay || firstDay : `${firstDay} ~ ${lastDay}`}
            place={shortPlace(sessionLocation || results[0].location)}
            ranked={rankPlayers(players, results)}
            players={players}
            matches={results}
          />
        </section>
      )}

      {players.length > 0 && (
        <section className="bg-surface p-4 rounded-xl border border-line space-y-3">
          <div>
            <h3 className="font-bold">다른 폰에서 이어서 하기</h3>
            <p className="mt-1 text-sm text-ink-soft">
              링크를 열면 그 폰에서 지금 모임을 이어서 기록합니다. 두 폰의 기록은 자동으로 합쳐지지 않습니다. 보낸 뒤에는 받은 폰에서만 입력하세요.
              {mode !== 'LOCAL' && " 받은 폰의 기록은 '이 폰에만 저장' 방식으로 남습니다."}
            </p>
          </div>
          <div className="flex gap-2">
            {'share' in navigator && (
              <button onClick={sendShareLink} className="flex-1 h-12 flex items-center justify-center gap-2 bg-court text-white rounded-xl font-bold hover:bg-court-deep transition-colors">
                <Send size={16} /> 링크 보내기
              </button>
            )}
            <button onClick={copyShareLink} className="flex-1 h-12 flex items-center justify-center gap-2 border border-line-strong rounded-xl font-bold hover:border-court hover:text-court transition-colors">
              <LinkIcon size={16} /> 링크 복사
            </button>
          </div>
        </section>
      )}

      {/* Advanced Analytics Entry */}
      <button
        onClick={() => openAnalysis('')}
        className="w-full bg-surface hover:bg-sunken hover:border-court border border-line p-4 rounded-xl flex items-center justify-between group transition-all"
      >
        <div className="flex items-center gap-3">
          <div className="bg-court-tint p-2 rounded-lg text-court group-hover:bg-court-tint transition-colors">
            <PieChart size={24} />
          </div>
          <div className="text-left">
            <h3 className="font-bold text-ink group-hover:text-court">선수별 분석</h3>
            <p className="text-xs text-ink-mute">승률, 잘 맞는 파트너, 상대 전적</p>
          </div>
        </div>
        <ChevronRight size={18} className="shrink-0 text-ink-mute" />
      </button>

      <button
        onClick={() => setShowNotes(true)}
        className="w-full bg-surface hover:bg-sunken hover:border-court border border-line p-4 rounded-xl flex items-center justify-between group transition-all"
      >
        <div className="flex items-center gap-3">
          <div className="bg-court-tint p-2 rounded-lg text-court">
            <NotebookPen size={24} />
          </div>
          <div className="text-left">
            <h3 className="font-bold text-ink group-hover:text-court">내 노트</h3>
            <p className="text-xs text-ink-mute">오늘 경기를 적고 AI로 돌아보기</p>
          </div>
        </div>
        <ChevronRight size={18} className="shrink-0 text-ink-mute" />
      </button>

      {/* AI Coach Section - Collapsible like Advanced Analytics */}
      {showAICoach && (
        <div className="space-y-3">
          {/* AI Coach Collapsed Button */}
          {!showAICoachExpanded ? (
            <button
              onClick={() => setShowAICoachExpanded(true)}
              className="w-full bg-surface hover:bg-sunken hover:border-court border border-line p-4 rounded-xl flex items-center justify-between group transition-all"
            >
              <div className="flex items-center gap-3">
                <div className="bg-court-tint p-2 rounded-lg text-court group-hover:bg-court-tint transition-colors">
                  <Sparkles size={24} />
                </div>
                <div className="text-left">
                  <h3 className="font-bold text-ink group-hover:text-court">AI 코치</h3>
                  <p className="text-xs text-ink-mute">기록 분석과 테니스 규칙 질문</p>
                </div>
              </div>
              <ChevronRight size={18} className="shrink-0 text-ink-mute" />
            </button>
          ) : (
            <div className="bg-surface p-4 rounded-xl border border-line space-y-4">
              {/* Header with collapse button */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Sparkles size={20} className="text-court" />
                  <h3 className="font-bold text-ink">AI 코치</h3>
                </div>
                <button
                  onClick={() => setShowAICoachExpanded(false)}
                  className="text-ink-soft hover:text-ink text-sm px-4 h-11 rounded-lg bg-sunken hover:bg-line transition-colors"
                >
                  접기
                </button>
              </div>

              {/* If no API key, show settings only */}
              {!hasApiKey ? (
                <div>
                  <GeminiApiKeySettings
                    compact={true}
                    onKeyUpdate={(hasKey) => {
                      setHasApiKey(hasKey);
                      if (hasKey) {
                        showToast('API 키를 저장했습니다. 이제 AI 기능을 쓸 수 있습니다.', 'success');
                      }
                    }}
                  />
                </div>
              ) : (
                <div className="space-y-3">
                  {/* Analyze Stats Button */}
                  <button
                    onClick={() => setShowStatsAnalysis(true)}
                    className="w-full bg-court-tint hover:bg-court-tint border border-court/30 p-3 rounded-lg flex items-center justify-between group transition-all"
                  >
                    <div className="flex items-center gap-3">
                      <BarChart3 size={18} className="text-court" />
                      <div className="text-left">
                        <div className="font-semibold text-ink text-sm">기록 분석</div>
                        <div className="text-xs text-ink-mute">AI가 경기 기록을 분석합니다</div>
                      </div>
                    </div>
                    <ChevronRight size={18} className="shrink-0 text-ink-mute" />
                  </button>

                  {/* Ask Question Button */}
                  <button
                    onClick={() => setShowTennisChat(true)}
                    className="w-full bg-court-tint hover:bg-court-tint border border-court/30 p-3 rounded-lg flex items-center justify-between group transition-all"
                  >
                    <div className="flex items-center gap-3">
                      <BookOpen size={18} className="text-court" />
                      <div className="text-left">
                        <div className="font-semibold text-ink text-sm">질문하기</div>
                        <div className="text-xs text-ink-mute">테니스 규칙을 물어보세요</div>
                      </div>
                    </div>
                    <ChevronRight size={18} className="shrink-0 text-ink-mute" />
                  </button>

                </div>
              )}
            </div>
          )}
        </div>
      )}

      {showAnalytics && <AnalyticsView initialPlayerId={analysisPlayerId} onClose={() => setShowAnalytics(false)} />}
      {showNotes && <NotesView onClose={() => setShowNotes(false)} />}
      {showRecords && <RecordsView onClose={() => setShowRecords(false)} />}
      {showStatsAnalysis && (
        <StatsAnalysisModal
          onClose={() => setShowStatsAnalysis(false)}
          players={players}
          matches={matches}
        />
      )}
      {showTennisChat && <TennisRulesChatModal onClose={() => setShowTennisChat(false)} />}
      <section className="bg-surface p-4 rounded-xl border border-line space-y-3">
        <div>
          <h3 className="font-bold">백업</h3>
          <p className="mt-1 text-sm text-ink-soft">
            {mode === 'LOCAL'
              ? '지난 모임까지 모든 기록을 파일로 남깁니다. 폰을 바꿀 때도 이 파일을 쓰세요. 내 노트는 노트 화면에서 따로 저장합니다.'
              : mode === 'CLOUD'
                ? '지금 모임의 선수와 경기를 파일로 남깁니다. 이 파일은 공용 기록으로 가져올 수 없습니다.'
                : '지금 모임의 선수와 경기를 파일로 남깁니다.'}
          </p>
        </div>
        <button onClick={saveBackupFile} className="w-full h-12 flex items-center justify-center gap-2 bg-court text-white rounded-xl font-bold hover:bg-court-deep transition-colors">
          <Download size={16} /> 백업 파일 저장
        </button>
        <div className={mode === 'CLOUD' ? 'grid' : 'grid grid-cols-2 gap-2'}>
          <button onClick={copyBackup} className="flex items-center justify-center gap-1.5 whitespace-nowrap bg-sunken hover:bg-line h-12 rounded-xl text-sm font-bold text-ink-soft">
            <Share2 size={16} /> 백업 복사
          </button>
          {mode !== 'CLOUD' && (
            <button onClick={() => setShowImport(!showImport)} aria-expanded={showImport} className="flex items-center justify-center gap-1.5 whitespace-nowrap bg-sunken hover:bg-line h-12 rounded-xl text-sm font-bold text-ink-soft">
              <Upload size={16} /> 가져오기
            </button>
          )}
        </div>

        {showImport && (
          <div className="space-y-3 pt-1">
            <label className="block text-sm font-bold text-ink-soft space-y-1">
              <span className="block">백업 파일 고르기</span>
              <input
                type="file"
                accept=".json,application/json,text/plain"
                onChange={async e => {
                  const input = e.currentTarget;
                  const file = input.files?.[0];
                  if (file) handleImport(await file.text());
                  input.value = '';
                }}
                className="block w-full min-h-[44px] text-sm font-normal file:mr-3 file:h-11 file:px-4 file:rounded-lg file:border-0 file:bg-court-tint file:text-court file:font-bold"
              />
            </label>
            <label className="block text-sm font-bold text-ink-soft space-y-1">
              <span className="block">또는 복사한 백업 붙여 넣기</span>
              <textarea
                className="w-full bg-surface text-base font-normal p-2 rounded-lg border border-line-strong text-ink h-24"
                value={importText}
                onChange={e => setImportText(e.target.value)}
              />
            </label>
            <button onClick={() => handleImport(importText)} disabled={!importText.trim()} className="w-full bg-line text-ink h-11 rounded-lg font-bold text-sm hover:bg-line-strong disabled:opacity-50">
              붙여 넣은 백업 가져오기
            </button>
          </div>
        )}
      </section>

      <InstallApp />
    </div>
  );
};