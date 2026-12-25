
import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import { getStoredApiKey } from '../services/geminiService';
import { sortPlayers, calculatePoints } from '../utils/playerUtils';
import { BarChart3, Share2, Link as LinkIcon, Download, FileText, PieChart, Sparkles, BookOpen, ChevronRight } from 'lucide-react';
import { AnalyticsView } from './AnalyticsView';
import { GeminiApiKeySettings } from './GeminiApiKeySettings';
import { StatsAnalysisModal } from './StatsAnalysisModal';
import { TennisRulesChatModal } from './TennisRulesChatModal';

export const StatsView: React.FC = () => {
  const { players, matches, exportData, importData, getShareableLink, mode } = useApp();
  const { showToast } = useToast();
  const [importText, setImportText] = useState('');
  const [showImport, setShowImport] = useState(false);
  const [showAnalytics, setShowAnalytics] = useState(false);
  const [hasApiKey, setHasApiKey] = useState(false);
  const [showAICoachExpanded, setShowAICoachExpanded] = useState(false);
  const [showStatsAnalysis, setShowStatsAnalysis] = useState(false);
  const [showTennisChat, setShowTennisChat] = useState(false);

  const sortedPlayers = sortPlayers(players);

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

  const copyStatsText = () => {
    let text = "[순위표]\n";
    text += "이름 | 경기 | 승 | 무 | 패 | 득실\n";
    text += "--------------------------------\n";
    sortedPlayers.forEach(p => {
      const gameDiff = p.stats.gamesWon - p.stats.gamesLost;
      const gameDiffStr = gameDiff > 0 ? `+${gameDiff}` : `${gameDiff}`;
      const name = p.name.length > 6 ? p.name.substring(0, 5) + '.' : p.name;
      const draws = p.stats.draws || 0;

      text += `${name.padEnd(6)} | ${p.stats.matchesPlayed} | ${p.stats.wins} | ${draws} | ${p.stats.losses} | ${gameDiffStr}\n`;
    });
    navigator.clipboard.writeText(text).then(() => {
      showToast("순위표를 복사했습니다.", "success");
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
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm tabular-nums">
            <thead className="bg-surface text-ink-mute text-xs whitespace-nowrap">
              <tr>
                <th className="px-2 py-3">#</th>
                <th className="px-2 py-3">이름</th>
                <th className="px-2 py-3 text-center">경기</th>
                <th className="px-2 py-3 text-center">승</th>
                <th className="px-2 py-3 text-center">무</th>
                <th className="px-2 py-3 text-center">패</th>
                <th className="px-2 py-3 text-center">승점</th>
                <th className="px-2 py-3 text-center">득실</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {sortedPlayers.map((p, idx) => {
                const gameDiff = p.stats.gamesWon - p.stats.gamesLost;
                const gameDiffText = gameDiff > 0 ? `+${gameDiff}` : `${gameDiff}`;
                const draws = p.stats.draws || 0;
                const points = calculatePoints(p);

                return (
                  <tr key={p.id} className="hover:bg-sunken">
                    <td className="px-2 py-3 text-ink-mute">{idx + 1}</td>
                    <td className="px-2 py-3 font-bold text-ink [overflow-wrap:anywhere]">{p.name}</td>
                    <td className="px-2 py-3 text-center text-ink-soft">{p.stats.matchesPlayed}</td>
                    <td className="px-2 py-3 text-center text-ink-soft">{p.stats.wins}</td>
                    <td className="px-2 py-3 text-center text-ink-soft">{draws}</td>
                    <td className="px-2 py-3 text-center text-ink-soft">{p.stats.losses}</td>
                    <td className="px-2 py-3 text-center font-bold text-court">{points}</td>
                    <td className={`px-2 py-3 text-center whitespace-nowrap ${gameDiff > 0 ? 'text-court' : gameDiff < 0 ? 'text-danger' : 'text-ink-mute'}`}>
                      {gameDiffText}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Advanced Analytics Entry */}
      <button
        onClick={() => setShowAnalytics(true)}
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

      {showAnalytics && <AnalyticsView onClose={() => setShowAnalytics(false)} />}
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
        <h3 className="font-bold text-ink mb-1">기록 공유</h3>
        <p className="text-sm text-ink-soft mb-4">
          지금까지의 기록을 다른 사람에게 보냅니다. 보낸 뒤에 바뀐 내용은 반영되지 않습니다.
        </p>

        <div className="grid grid-cols-1 gap-3 mb-4">
          <button onClick={copyShareLink} className="flex items-center justify-center gap-2 bg-court text-white py-3 rounded-lg text-sm font-bold  hover:bg-court-deep transition-colors">
            <LinkIcon size={16} /> 공유 링크 복사
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <button onClick={copyStatsText} className="flex items-center justify-center gap-1.5 whitespace-nowrap bg-sunken hover:bg-line h-12 rounded-lg text-sm font-bold text-ink-soft">
            <FileText size={16} /> 순위 복사
          </button>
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