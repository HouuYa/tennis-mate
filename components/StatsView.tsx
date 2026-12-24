
import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import { getStoredApiKey } from '../services/geminiService';
import { sortPlayers, calculatePoints } from '../utils/playerUtils';
import { BarChart3, Share2, Link as LinkIcon, Download, FileText, Trash2, PieChart, Sparkles, BookOpen, Settings, X } from 'lucide-react';
import { AnalyticsView } from './AnalyticsView';
import { GeminiApiKeySettings } from './GeminiApiKeySettings';
import { StatsAnalysisModal } from './StatsAnalysisModal';
import { TennisRulesChatModal } from './TennisRulesChatModal';
import { AdminETLPage } from './AdminETLPage';

export const StatsView: React.FC = () => {
  const { players, matches, exportData, importData, getShareableLink, resetData, mode } = useApp();
  const { showToast } = useToast();
  const [importText, setImportText] = useState('');
  const [showImport, setShowImport] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [showAnalytics, setShowAnalytics] = useState(false);
  const [hasApiKey, setHasApiKey] = useState(false);
  const [showAICoachExpanded, setShowAICoachExpanded] = useState(false);
  const [showStatsAnalysis, setShowStatsAnalysis] = useState(false);
  const [showTennisChat, setShowTennisChat] = useState(false);
  const [showAdminETL, setShowAdminETL] = useState(false);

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

  const handleResetConfirm = () => {
    resetData();
    setShowResetConfirm(false);
  };

  return (
    <div className="pb-20 space-y-6">
      {/* Advanced Analytics Entry */}
      <button
        onClick={() => setShowAnalytics(true)}
        className="w-full bg-slate-800 hover:bg-slate-700 hover:border-purple-400 border border-slate-700 p-4 rounded-xl flex items-center justify-between group transition-all"
      >
        <div className="flex items-center gap-3">
          <div className="bg-purple-900/30 p-2 rounded-lg text-purple-400 group-hover:bg-purple-900/50 transition-colors">
            <PieChart size={24} />
          </div>
          <div className="text-left">
            <h3 className="font-bold text-slate-200 group-hover:text-purple-300">선수별 분석</h3>
            <p className="text-xs text-slate-400">승률, 잘 맞는 파트너, 상대 전적</p>
          </div>
        </div>
        <div className="text-slate-400 group-hover:translate-x-1 transition-transform">→</div>
      </button>

      {/* AI Coach Section - Collapsible like Advanced Analytics */}
      {showAICoach && (
        <div className="space-y-3">
          {/* AI Coach Collapsed Button */}
          {!showAICoachExpanded ? (
            <button
              onClick={() => setShowAICoachExpanded(true)}
              className="w-full bg-slate-800 hover:bg-slate-700 hover:border-indigo-400 border border-slate-700 p-4 rounded-xl flex items-center justify-between group transition-all"
            >
              <div className="flex items-center gap-3">
                <div className="bg-indigo-900/30 p-2 rounded-lg text-indigo-400 group-hover:bg-indigo-900/50 transition-colors">
                  <Sparkles size={24} />
                </div>
                <div className="text-left">
                  <h3 className="font-bold text-slate-200 group-hover:text-indigo-300">AI 코치</h3>
                  <p className="text-xs text-slate-400">기록 분석과 테니스 규칙 질문</p>
                </div>
              </div>
              <div className="text-slate-400 group-hover:translate-x-1 transition-transform">→</div>
            </button>
          ) : (
            <div className="bg-slate-800 p-4 rounded-xl border border-slate-700 space-y-4">
              {/* Header with collapse button */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Sparkles size={20} className="text-indigo-400" />
                  <h3 className="font-bold text-slate-200">AI 코치</h3>
                </div>
                <button
                  onClick={() => setShowAICoachExpanded(false)}
                  className="text-slate-300 hover:text-white text-sm px-4 py-2.5 rounded bg-slate-700 hover:bg-slate-600 transition-colors"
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
                    className="w-full bg-indigo-900/30 hover:bg-indigo-900/50 border border-indigo-700/50 p-3 rounded-lg flex items-center justify-between group transition-all"
                  >
                    <div className="flex items-center gap-3">
                      <BarChart3 size={18} className="text-indigo-400" />
                      <div className="text-left">
                        <div className="font-semibold text-slate-200 text-sm">기록 분석</div>
                        <div className="text-xs text-slate-400">AI가 경기 기록을 분석합니다</div>
                      </div>
                    </div>
                    <div className="text-slate-400 group-hover:translate-x-1 transition-transform">→</div>
                  </button>

                  {/* Ask Question Button */}
                  <button
                    onClick={() => setShowTennisChat(true)}
                    className="w-full bg-indigo-900/30 hover:bg-indigo-900/50 border border-indigo-700/50 p-3 rounded-lg flex items-center justify-between group transition-all"
                  >
                    <div className="flex items-center gap-3">
                      <BookOpen size={18} className="text-indigo-400" />
                      <div className="text-left">
                        <div className="font-semibold text-slate-200 text-sm">질문하기</div>
                        <div className="text-xs text-slate-400">테니스 규칙을 물어보세요</div>
                      </div>
                    </div>
                    <div className="text-slate-400 group-hover:translate-x-1 transition-transform">→</div>
                  </button>

                  {/* Manage Rules Button */}
                  <button
                    onClick={() => setShowAdminETL(true)}
                    className="w-full bg-slate-700/50 hover:bg-slate-700 border border-slate-600/50 p-3 rounded-lg flex items-center justify-between group transition-all"
                  >
                    <div className="flex items-center gap-3">
                      <Settings size={18} className="text-slate-400" />
                      <div className="text-left">
                        <div className="font-semibold text-slate-300 text-sm">규칙 자료 관리</div>
                        <div className="text-xs text-slate-400">테니스 규칙 자료를 올리고 고칩니다</div>
                      </div>
                    </div>
                    <div className="text-slate-400 group-hover:translate-x-1 transition-transform">→</div>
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
      {showAdminETL && (
        <div className="fixed inset-0 !mt-0 bg-black/80 backdrop-blur-sm flex items-start justify-center z-50 p-4 overflow-y-auto animate-in fade-in">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-lg w-full my-8 p-6 relative">
            <button
              onClick={() => setShowAdminETL(false)}
              aria-label="닫기"
              className="absolute top-2 right-2 p-2.5 text-slate-400 hover:text-white transition-colors z-10"
            >
              <X size={20} />
            </button>
            <AdminETLPage />
          </div>
        </div>
      )}

      {/* Leaderboard Table */}
      <div className="bg-slate-800 rounded-xl overflow-hidden shadow-lg border border-slate-700">
        <div className="p-4 bg-slate-900 border-b border-slate-700 flex items-center gap-2">
          <BarChart3 className="text-tennis-green" />
          <h3 className="font-bold text-white">순위표</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-900/50 text-slate-400 text-xs whitespace-nowrap">
              <tr>
                <th className="px-2 py-3">#</th>
                <th className="px-2 py-3">이름</th>
                <th className="px-2 py-3 text-center">경기</th>
                <th className="px-2 py-3 text-center text-tennis-green">승</th>
                <th className="px-2 py-3 text-center text-blue-400">무</th>
                <th className="px-2 py-3 text-center text-red-400">패</th>
                <th className="px-2 py-3 text-center text-yellow-400 font-bold">승점</th>
                <th className="px-2 py-3 text-center font-bold text-white">득실</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-700">
              {sortedPlayers.map((p, idx) => {
                const gameDiff = p.stats.gamesWon - p.stats.gamesLost;
                const gameDiffText = gameDiff > 0 ? `+${gameDiff}` : `${gameDiff}`;
                const draws = p.stats.draws || 0;
                const points = calculatePoints(p);

                return (
                  <tr key={p.id} className="hover:bg-slate-700/50">
                    <td className="px-2 py-3 font-mono text-slate-400">{idx + 1}</td>
                    <td className="px-2 py-3 font-bold text-white [overflow-wrap:anywhere]">{p.name}</td>
                    <td className="px-2 py-3 text-center text-slate-300">{p.stats.matchesPlayed}</td>
                    <td className="px-2 py-3 text-center text-tennis-green font-bold">{p.stats.wins}</td>
                    <td className="px-2 py-3 text-center text-blue-400">{draws}</td>
                    <td className="px-2 py-3 text-center text-red-400">{p.stats.losses}</td>
                    <td className="px-2 py-3 text-center text-yellow-400 font-bold font-mono">{points}</td>
                    <td className={`px-2 py-3 text-center font-bold font-mono whitespace-nowrap ${gameDiff > 0 ? 'text-tennis-green' : gameDiff < 0 ? 'text-red-400' : 'text-slate-400'}`}>
                      {gameDiffText}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Data Sharing */}
      <div className="bg-slate-800 p-4 rounded-xl border border-slate-700">
        <h3 className="font-bold text-white mb-4">기록 공유</h3>
        <p className="text-xs text-slate-400 mb-4">
          지금까지의 기록을 다른 사람에게 보냅니다. 보낸 뒤에 바뀐 내용은 반영되지 않습니다.
        </p>

        <div className="grid grid-cols-1 gap-3 mb-4">
          <button onClick={copyShareLink} className="flex items-center justify-center gap-2 bg-tennis-green text-slate-900 py-3 rounded-lg text-sm font-bold shadow-lg shadow-tennis-green/20 hover:scale-[1.02] transition-transform">
            <LinkIcon size={16} /> 공유 링크 복사
          </button>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <button onClick={copyStatsText} className="flex items-center justify-center gap-2 bg-slate-700 hover:bg-slate-600 py-3 rounded-lg text-xs font-bold text-slate-300">
            <FileText size={16} /> 순위 복사
          </button>
          <button onClick={copyExportJson} className="flex items-center justify-center gap-2 bg-slate-700 hover:bg-slate-600 py-3 rounded-lg text-xs font-bold text-slate-300">
            <Share2 size={16} /> 백업 복사
          </button>
          <button onClick={() => setShowImport(!showImport)} className="flex items-center justify-center gap-2 bg-slate-700 hover:bg-slate-600 py-3 rounded-lg text-xs font-bold text-slate-300">
            <Download size={16} /> 가져오기
          </button>
        </div>

        {showImport && (
          <div className="mt-4 p-3 bg-slate-900 rounded-lg animate-in fade-in slide-in-from-top-2">
            <textarea
              className="w-full bg-slate-800 text-base placeholder:text-slate-400 p-2 rounded border border-slate-700 text-slate-300 h-24 mb-2"
              placeholder="복사한 백업 데이터를 붙여 넣으세요"
              aria-label="백업 데이터"
              value={importText}
              onChange={e => setImportText(e.target.value)}
            />
            <button onClick={handleImport} className="w-full bg-slate-600 text-white py-2 rounded font-bold text-sm hover:bg-slate-500">
              데이터 가져오기
            </button>
          </div>
        )}

        {/* Reset Button */}
        <div className="mt-6">
          {!showResetConfirm ? (
            <button
              onClick={() => setShowResetConfirm(true)}
              className="w-full flex items-center justify-center gap-2 bg-red-900/30 text-red-400 py-3 rounded-lg text-sm font-bold border border-red-900/50 hover:bg-red-900/50 transition-all"
            >
              <Trash2 size={16} /> 모든 데이터 초기화
            </button>
          ) : (
            <div className="bg-red-900/20 border border-red-500/50 rounded-lg p-4 animate-in fade-in slide-in-from-top-2">
              <p className="text-red-300 text-sm text-center mb-4">
                선수, 경기, 기록을 모두 지웁니다. 되돌릴 수 없습니다.
              </p>
              <div className="flex gap-3">
                <button
                  onClick={() => setShowResetConfirm(false)}
                  className="flex-1 py-2 bg-slate-700 text-white font-bold rounded-lg hover:bg-slate-600 text-sm"
                >
                  취소
                </button>
                <button
                  onClick={handleResetConfirm}
                  className="flex-1 py-2 bg-red-600 text-white font-bold rounded-lg hover:bg-red-500 text-sm"
                >
                  초기화
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};