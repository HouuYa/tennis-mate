
import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import { getStoredApiKey } from '../services/geminiService';
import { sortPlayers } from '../utils/playerUtils';
import { dayLabel, rankPlayers, shortPlace } from '../utils/records';
import { isSheetMatch } from '../services/GoogleSheetsDataService';
import { BarChart3, Share2, Link as LinkIcon, Download, PieChart, Sparkles, BookOpen, ChevronRight } from 'lucide-react';
import { AnalyticsView } from './AnalyticsView';
import { Leaderboard } from './Leaderboard';
import { RecordsView } from './RecordsView';
import { ResultShare } from './ResultShare';
import { GeminiApiKeySettings } from './GeminiApiKeySettings';
import { StatsAnalysisModal } from './StatsAnalysisModal';
import { TennisRulesChatModal } from './TennisRulesChatModal';

export const StatsView: React.FC = () => {
  const { players, matches, exportData, importData, getShareableLink, mode, sessionLocation } = useApp();
  const { showToast } = useToast();
  const [importText, setImportText] = useState('');
  const [showImport, setShowImport] = useState(false);
  const [showAnalytics, setShowAnalytics] = useState(false);
  const [analysisPlayerId, setAnalysisPlayerId] = useState('');
  const [showRecords, setShowRecords] = useState(false);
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
  const firstDay = results.length > 0 ? dayLabel(Math.min(...results.map(m => m.timestamp))) : '';
  const lastDay = results.length > 0 ? dayLabel(Math.max(...results.map(m => m.timestamp))) : '';

  // Check if user has stored API key
  useEffect(() => {
    const apiKey = getStoredApiKey();
    setHasApiKey(!!apiKey);
  }, [mode]);

  // Determine if AI Coach should be shown
  const showAICoach = mode !== 'LOCAL'; // Hide in Guest mode

  const copyShareLink = () => {
    let link: string;
    try {
      link = getShareableLink();
    } catch (error) {
      console.error('Failed to build share link:', error);
      showToast("링크를 만들지 못했습니다. '백업 복사'를 이용해 주세요.", "error");
      return;
    }
    if (link.length > 2000) {
      showToast("기록이 많아 링크가 열리지 않을 수 있습니다. '백업 복사'를 이용해 주세요.", "warning");
    }
    navigator.clipboard.writeText(link).then(() => {
      showToast("링크를 복사했습니다.", "success");
    });
  };

  const copyExportJson = () => {
    const data = exportData();
    navigator.clipboard.writeText(data).then(() => {
      showToast("백업 데이터를 복사했습니다. 다른 기기의 '가져오기'에 붙여 넣으세요.", "success");
    });
  };

  const handleImport = () => {
    if (importData(importText)) {
      showToast("데이터를 가져왔습니다.", "success");
      setShowImport(false);
      setImportText('');
    } else {
      showToast("데이터 형식이 올바르지 않습니다.", "error");
    }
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
            when={firstDay === lastDay ? firstDay : `${firstDay} ~ ${lastDay}`}
            place={shortPlace(sessionLocation || results[0].location)}
            ranked={rankPlayers(players, results)}
            players={players}
            matches={results}
          />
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
      {showRecords && <RecordsView onClose={() => setShowRecords(false)} />}
      {showStatsAnalysis && (
        <StatsAnalysisModal
          onClose={() => setShowStatsAnalysis(false)}
          players={players}
          matches={matches}
        />
      )}
      {showTennisChat && <TennisRulesChatModal onClose={() => setShowTennisChat(false)} />}
      {/* Data Sharing */}
      <div className="bg-surface p-4 rounded-xl border border-line">
        <h3 className="font-bold text-ink mb-1">다른 기기에서 열기</h3>
        <p className="text-sm text-ink-soft mb-4">
          이 기록 전체를 다른 폰의 앱에서 엽니다. 보낸 뒤에 바뀐 내용은 반영되지 않습니다.
        </p>

        <div className="grid grid-cols-1 gap-3 mb-4">
          <button onClick={copyShareLink} className="flex items-center justify-center gap-2 bg-court text-white py-3 rounded-lg text-sm font-bold  hover:bg-court-deep transition-colors">
            <LinkIcon size={16} /> 공유 링크 복사
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button onClick={copyExportJson} className="flex items-center justify-center gap-1.5 whitespace-nowrap bg-sunken hover:bg-line h-12 rounded-lg text-sm font-bold text-ink-soft">
            <Share2 size={16} /> 백업 복사
          </button>
          <button onClick={() => setShowImport(!showImport)} className="flex items-center justify-center gap-1.5 whitespace-nowrap bg-sunken hover:bg-line h-12 rounded-lg text-sm font-bold text-ink-soft">
            <Download size={16} /> 가져오기
          </button>
        </div>

        {showImport && (
          <div className="mt-4 p-3 bg-surface rounded-lg animate-in fade-in slide-in-from-top-2">
            <textarea
              className="w-full bg-surface text-base placeholder:text-ink-mute p-2 rounded border border-line text-ink-soft h-24 mb-2"
              placeholder="복사한 백업 데이터를 붙여 넣으세요"
              aria-label="백업 데이터"
              value={importText}
              onChange={e => setImportText(e.target.value)}
            />
            <button onClick={handleImport} className="w-full bg-line text-ink h-11 rounded-lg font-bold text-sm hover:bg-line-strong">
              데이터 가져오기
            </button>
          </div>
        )}

      </div>
    </div>
  );
};