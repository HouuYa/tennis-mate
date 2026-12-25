import React, { useState } from 'react';
import { X, BarChart3, Loader } from 'lucide-react';
import { generateAIAnalysis } from '../services/geminiService';
import { useToast } from '../context/ToastContext';
import { useEscapeKey } from '../hooks/useEscapeKey';
import type { Player, Match } from '../types';

interface StatsAnalysisModalProps {
  onClose: () => void;
  players: Player[];
  matches: Match[];
}

export const StatsAnalysisModal: React.FC<StatsAnalysisModalProps> = ({
  onClose,
  players,
  matches,
}) => {
  const { showToast } = useToast();
  const [statsAnalysis, setStatsAnalysis] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Handle ESC key to close modal
  useEscapeKey(onClose);

  const hasFinished = matches.some(m => m.isFinished);

  const handleAnalyzeStats = async () => {
    setLoading(true);
    try {
      const analysis = await generateAIAnalysis(players, matches);
      setStatsAnalysis(analysis);
    } catch (error: unknown) {
      showToast(error instanceof Error ? error.message : '분석하지 못했습니다. 다시 시도해 주세요.', 'error');
      console.error('Analysis error:', error instanceof Error ? error.message : error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div onClick={onClose} className="fixed inset-0 !mt-0 bg-ink/40 flex items-center justify-center z-50 p-4 animate-in fade-in">
      <div onClick={(e) => e.stopPropagation()} className="bg-surface border border-line rounded-2xl max-w-2xl w-full max-h-[90vh] flex flex-col animate-in slide-in-from-bottom-4">
        {/* Header */}
        <div className="p-6 border-b border-line flex items-center justify-between flex-shrink-0">
          <h2 className="text-xl flex items-center gap-2">
            <BarChart3 size={24} className="text-court" />
            AI 기록 분석
          </h2>
          <button
            onClick={onClose}
            aria-label="닫기"
            className="w-11 h-11 -mr-3 flex items-center justify-center text-ink-mute hover:text-ink transition-colors"
          >
            <X size={24} />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto flex-1">
          <div className="space-y-4">
            <button
              onClick={handleAnalyzeStats}
              disabled={loading || !hasFinished}
              className="w-full bg-court hover:bg-court/90 px-4 py-3 rounded-lg text-white font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {loading ? (
                <>
                  <Loader size={20} className="animate-spin" />
                  분석하는 중...
                </>
              ) : (
                <>
                  <BarChart3 size={20} />
                  분석 시작
                </>
              )}
            </button>

            {statsAnalysis ? (
              <div className="leading-relaxed whitespace-pre-wrap">
                {statsAnalysis}
              </div>
            ) : (
              <div className="text-center py-12">
                <BarChart3 size={48} className="mx-auto mb-4 text-court opacity-50" />
                <p className="text-sm text-ink-mute">
                  {hasFinished ? '오늘의 MVP, 잘 맞는 짝, 경기 흐름을 AI가 정리합니다.' : '이번 모임에 끝난 경기가 없습니다. 경기를 마친 뒤 이용하세요.'}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
