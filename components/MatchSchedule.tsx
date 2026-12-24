import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import { Trophy, CheckCircle, Trash2, Clock, CalendarDays, PlusCircle, PlayCircle, Edit3, RotateCcw, AlertTriangle, TrendingUp, Loader2, Minus, Plus } from 'lucide-react';
import { generateNextMatch } from '../utils/matchmaking';
import { Match, Tab } from '../types';
import { getNameWithNumber, getRestingPlayerNames } from '../utils/playerUtils';
import { getSetsCount } from './PlayerList';

interface Props {
  setTab: (t: Tab) => void;
}

export const MatchSchedule: React.FC<Props> = ({ setTab }) => {
  const { matches, activeMatch, players, finishMatch, undoFinishMatch, createNextMatch, generateSchedule, deleteMatch, updateMatchScore, saveAllToSheets, saveAllToCloud, unsavedCount, mode } = useApp();
  const { showToast } = useToast();
  const [planCount, setPlanCount] = useState(0);
  const [editingMatch, setEditingMatch] = useState<string | null>(null);
  const [editScoreA, setEditScoreA] = useState(0);
  const [editScoreB, setEditScoreB] = useState(0);
  const [showEndSessionDialog, setShowEndSessionDialog] = useState(false);
  const [isSavingSession, setIsSavingSession] = useState(false);
  const [isFinishing, setIsFinishing] = useState(false);

  // The live score is kept in the match itself, so it survives a tab change or a refresh
  const scoreA = activeMatch?.scoreA ?? 0;
  const scoreB = activeMatch?.scoreB ?? 0;
  const setScoreA = (score: number) => activeMatch && updateMatchScore(activeMatch.id, score, scoreB);
  const setScoreB = (score: number) => activeMatch && updateMatchScore(activeMatch.id, scoreA, score);

  const finishedMatches = matches.filter(m => m.isFinished).sort((a, b) => (a.endTime || a.timestamp) - (b.endTime || b.timestamp));
  const queuedMatches = matches.filter(m => !m.isFinished && m.id !== activeMatch?.id);

  // ... (useEffect lines)



  const activePlayers = players;
  const activeCount = activePlayers.length;

  useEffect(() => {
    setPlanCount(activeCount >= 4 ? getSetsCount(activeCount) : 1);
  }, [activeCount]);

  const startEditMatch = (match: Match) => {
    setEditingMatch(match.id);
    setEditScoreA(match.scoreA);
    setEditScoreB(match.scoreB);
  };

  const saveEditMatch = () => {
    if (editingMatch) {
      updateMatchScore(editingMatch, editScoreA, editScoreB);
      setEditingMatch(null);
    }
  };

  const handleFinish = async () => {
    if (activeMatch) {
      if (isFinishing) return;
      if (scoreA === 0 && scoreB === 0 && !window.confirm('점수가 0:0입니다. 이대로 세트를 종료할까요?')) return;
      setIsFinishing(true);
      try {
        await finishMatch(activeMatch.id, scoreA, scoreB);
      } catch (error) {
        showToast('경기 결과를 저장하지 못했습니다. 다시 시도해 주세요.', 'error');
        console.error('Failed to finish match:', error);
      } finally {
        setIsFinishing(false);
      }
    }
  };

  const handleGenerate = () => {
    if (planCount > 0) {
      generateSchedule(planCount);
    }
  };

  const handleDelete = async (matchId: string) => {
    const message = mode === 'CLOUD'
      ? '이 경기를 삭제할까요? 모두가 보는 공용 기록에서도 바로 지워집니다.'
      : '이 경기를 삭제할까요? 되돌릴 수 없습니다.';
    if (!window.confirm(message)) return;
    try {
      await deleteMatch(matchId);
    } catch (error) {
      showToast('경기를 삭제하지 못했습니다. 다시 시도해 주세요.', 'error');
    }
  };

  // Returns false when saving failed, so the caller can keep the user here to retry
  const saveSession = async (): Promise<boolean> => {
    const saveErrorMessage = '저장하지 못했습니다. 기록은 이 폰에 남아 있으니 다시 시도해 주세요.';

    if (mode === 'GOOGLE_SHEETS') {
      setIsSavingSession(true);
      try {
        await saveAllToSheets();
      } catch (e) {
        showToast(saveErrorMessage, 'error', 8000);
        return false;
      } finally {
        setIsSavingSession(false);
      }
    } else if (mode === 'CLOUD') {
      setIsSavingSession(true);
      try {
        await saveAllToCloud();
      } catch (e) {
        showToast(saveErrorMessage, 'error', 8000);
        return false;
      } finally {
        setIsSavingSession(false);
      }
    }
    return true;
  };

  const handleEndSession = async () => {
    setShowEndSessionDialog(false);
    if (!(await saveSession())) return;
    if (mode !== 'LOCAL') showToast('기록을 저장했습니다.', 'success');
    setTab(Tab.STATS);
  };

  const handleSaveNow = async () => {
    if (await saveSession()) showToast('기록을 저장했습니다.', 'success');
  };

  const allMatchesFinished = matches.length > 0 && !activeMatch && queuedMatches.length === 0;

  return (
    <div className="pb-24 space-y-6">

      {/* 1. Timeline Header */}
      <div className="flex items-center gap-2 text-tennis-green font-bold text-lg px-2">
        <CalendarDays size={20} />
        <h2>대진표</h2>
      </div>

      {unsavedCount > 0 && (
        <div className="flex items-center justify-between gap-3 bg-amber-900/30 border border-amber-700/50 rounded-xl py-2 pl-4 pr-2">
          <p className="text-sm text-amber-300">저장하지 않은 경기 {unsavedCount}건</p>
          <button
            onClick={handleSaveNow}
            disabled={isSavingSession}
            className="shrink-0 h-11 px-4 bg-slate-800 text-amber-300 text-sm font-bold rounded-lg border border-amber-700/50 disabled:opacity-50"
          >
            지금 저장
          </button>
        </div>
      )}

      {/* 2. Current Match (Active) */}
      {allMatchesFinished && (
        <div className="mb-6 bg-gradient-to-br from-tennis-green/10 to-tennis-green/5 p-6 rounded-xl border-2 border-tennis-green/30 space-y-4 animate-in fade-in slide-in-from-bottom-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 bg-tennis-green/20 rounded-full flex items-center justify-center">
              <Trophy size={24} className="text-tennis-green" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-white">모든 경기가 끝났습니다</h3>
              <p className="text-sm text-slate-400">{mode === 'LOCAL' ? '오늘의 기록을 확인해 보세요.' : '기록을 저장하고 결과를 확인하세요.'}</p>
            </div>
          </div>
          <button
            onClick={() => setShowEndSessionDialog(true)}
            className="w-full py-4 bg-tennis-green text-slate-900 font-black text-lg rounded-xl shadow-lg hover:bg-[#c0ce4e] active:scale-95 transition-all flex items-center justify-center gap-2"
          >
            <TrendingUp size={24} /> 모임 마치기
          </button>
        </div>
      )}
      <div className="flex gap-4 items-start">
        <div className="flex flex-col items-center min-w-[32px]">
          <div className="w-8 h-8 rounded-full bg-tennis-green flex items-center justify-center text-xs font-bold text-slate-900 shadow-[0_0_10px_rgba(212,225,87,0.5)]">
            {finishedMatches.length + 1}
          </div>
        </div>

        {activeMatch ? (
          <div className="flex-1 min-w-0">
            <div className="bg-tennis-court p-1 rounded-2xl shadow-xl">
              <div className="bg-slate-900/90 backdrop-blur-sm p-3 rounded-xl border border-white/10 text-center">
                <div className="mb-2 text-tennis-green text-xs font-bold">진행 중</div>

                <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start mb-4">
                  <div className="flex flex-col items-center h-full">
                    <div className="text-6xl leading-none font-bold text-tennis-green tabular-nums mb-2">{scoreA}</div>
                    <div className="text-sm font-bold text-white leading-tight w-full [word-break:normal] [overflow-wrap:anywhere]">
                      {getNameWithNumber(activeMatch.teamA.player1Id, players, activePlayers)}<br />
                      {getNameWithNumber(activeMatch.teamA.player2Id, players, activePlayers)}
                    </div>
                    <div className="flex gap-2 mt-auto pt-3">
                      <button disabled={isFinishing} onClick={() => setScoreA(Math.max(0, scoreA - 1))} aria-label="왼쪽 팀 점수 내리기" className="w-12 h-12 flex items-center justify-center rounded-full bg-slate-700 text-white disabled:opacity-50"><Minus size={22} /></button>
                      <button disabled={isFinishing} onClick={() => setScoreA(scoreA + 1)} aria-label="왼쪽 팀 점수 올리기" className="w-12 h-12 flex items-center justify-center rounded-full bg-slate-700 text-white disabled:opacity-50"><Plus size={22} /></button>
                    </div>
                  </div>

                  <div className="text-slate-400 font-bold text-xs pt-6">VS</div>

                  <div className="flex flex-col items-center h-full">
                    <div className="text-6xl leading-none font-bold text-tennis-clay tabular-nums mb-2">{scoreB}</div>
                    <div className="text-sm font-bold text-white leading-tight w-full [word-break:normal] [overflow-wrap:anywhere]">
                      {getNameWithNumber(activeMatch.teamB.player1Id, players, activePlayers)}<br />
                      {getNameWithNumber(activeMatch.teamB.player2Id, players, activePlayers)}
                    </div>
                    <div className="flex gap-2 mt-auto pt-3">
                      <button disabled={isFinishing} onClick={() => setScoreB(Math.max(0, scoreB - 1))} aria-label="오른쪽 팀 점수 내리기" className="w-12 h-12 flex items-center justify-center rounded-full bg-slate-700 text-white disabled:opacity-50"><Minus size={22} /></button>
                      <button disabled={isFinishing} onClick={() => setScoreB(scoreB + 1)} aria-label="오른쪽 팀 점수 올리기" className="w-12 h-12 flex items-center justify-center rounded-full bg-slate-700 text-white disabled:opacity-50"><Plus size={22} /></button>
                    </div>
                  </div>
                </div>

                <button
                  onClick={handleFinish}
                  disabled={isFinishing}
                  className="w-full bg-white text-slate-900 font-bold py-3 rounded-lg flex items-center justify-center gap-2 hover:bg-slate-200 active:scale-95 transition-transform disabled:opacity-70 disabled:scale-100"
                >
                  {isFinishing ? <Loader2 className="animate-spin" /> : <CheckCircle size={20} />} {isFinishing ? '저장 중...' : '세트 종료'}
                </button>
              </div>
            </div>

            <div className="mt-2 text-center">
              <span className="text-xs text-slate-400">쉬는 선수 </span>
              {getRestingPlayerNames(activeMatch, activePlayers).map((name) => (
                <span key={name} className="inline-block bg-slate-800 text-slate-300 text-xs px-2 py-0.5 rounded ml-1 mb-1 border border-slate-700">
                  {name}
                </span>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex-1 py-10 text-center border-2 border-dashed border-slate-700 rounded-xl">
            <Trophy className="mx-auto text-slate-600 mb-2" size={32} />
            <p className="text-slate-400 text-sm mb-4">진행 중인 경기가 없습니다.</p>
            <button
              onClick={() => createNextMatch()}
              className="bg-tennis-green text-slate-900 font-bold py-3 px-6 rounded-full shadow-lg hover:scale-105 transition-transform"
            >
              다음 경기 시작
            </button>
          </div>
        )}
      </div>

      {/* 3. Queued / Planned Matches */}
      {queuedMatches.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-xs font-bold text-slate-400 px-2 mt-4 flex items-center gap-2">
            <Clock size={12} /> 예정된 경기
          </h3>
          {queuedMatches.map((match, idx) => {
            const restingNames = getRestingPlayerNames(match, activePlayers);
            return (
              <div key={match.id} className="flex gap-4 items-start">
                <div className="flex flex-col items-center min-w-[32px]">
                  <div className="w-8 h-8 rounded-full bg-slate-800 flex items-center justify-center text-xs font-mono text-slate-400 border border-slate-700 border-dashed">
                    {finishedMatches.length + (activeMatch ? 2 : 1) + idx}
                  </div>
                </div>
                <div className="flex-1 min-w-0 bg-slate-900 rounded-lg p-3 pb-1 border border-slate-800 border-dashed">
                  <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] gap-2 items-center text-sm [word-break:normal] [overflow-wrap:anywhere]">
                    <div className="text-slate-300">
                      <div>{getNameWithNumber(match.teamA.player1Id, players, activePlayers)}</div>
                      <div>{getNameWithNumber(match.teamA.player2Id, players, activePlayers)}</div>
                    </div>
                    <span className="text-xs font-bold text-slate-400">VS</span>
                    <div className="text-slate-300 text-right">
                      <div>{getNameWithNumber(match.teamB.player1Id, players, activePlayers)}</div>
                      <div>{getNameWithNumber(match.teamB.player2Id, players, activePlayers)}</div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 text-xs text-slate-400 [overflow-wrap:anywhere]">
                      {restingNames.length > 0 && `쉬는 선수: ${restingNames.join(', ')}`}
                    </div>
                    <button onClick={() => handleDelete(match.id)} aria-label={`${finishedMatches.length + (activeMatch ? 2 : 1) + idx}번째 경기 삭제`} className="w-11 h-11 -mr-3 shrink-0 flex items-center justify-center text-slate-400 hover:text-red-400">
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 4. Session Planner */}
      {!allMatchesFinished && (
        <div className="mt-8 bg-slate-800 p-4 rounded-xl border border-slate-700">
          <h3 className="text-sm font-bold text-white mb-2 flex items-center gap-2">
            <PlusCircle size={16} className="text-tennis-green" /> 경기 추가하기
          </h3>
          <p className="text-xs text-slate-400 mb-4">
            모두 비슷한 횟수로 출전하도록 짭니다.
          </p>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 bg-slate-900 pl-3 pr-1 rounded-lg border border-slate-700">
              <span className="text-xs text-slate-400 font-bold whitespace-nowrap">경기 수</span>
              <input
                type="number"
                min={1}
                max={20}
                value={planCount}
                onChange={(e) => setPlanCount(parseInt(e.target.value) || 0)}
                aria-label="추가할 경기 수"
                className="w-12 h-11 text-base bg-transparent text-white font-bold text-center"
              />
            </div>
            <button
              onClick={handleGenerate}
              disabled={activeCount < 4}
              className="flex-1 bg-slate-700 hover:bg-tennis-green hover:text-slate-900 text-white font-bold py-3 rounded-lg transition-colors disabled:opacity-50 text-sm flex justify-center items-center gap-2"
            >
              <PlayCircle size={16} /> 대진표 만들기
            </button>
          </div>
        </div>
      )}

      {/* 5. Match History (Past), newest first */}
      {finishedMatches.length > 0 && (
        <h3 className="text-xs font-bold text-slate-400 px-2 !mt-8 flex items-center gap-2">
          <CheckCircle size={12} /> 끝난 경기
        </h3>
      )}
      <div className="space-y-3 !mt-3 relative">
        {finishedMatches.length > 0 && <div className="absolute left-4 top-0 bottom-0 w-0.5 bg-slate-800 -z-10" />}

        {finishedMatches.map((match, idx) => ({ match, idx })).reverse().map(({ match, idx }) => (
          <div key={match.id} className="flex gap-4 items-start animate-in fade-in slide-in-from-left-4">
            <div className="flex flex-col items-center min-w-[32px]">
              <div className="w-8 h-8 rounded-full bg-slate-700 flex items-center justify-center text-xs font-mono text-slate-300 border border-slate-600">
                {idx + 1}
              </div>
            </div>

            <div className="flex-1 min-w-0 bg-slate-800/80 rounded-lg p-3 border border-slate-700">
              {editingMatch === match.id ? (
                // Edit Mode
                <div className="flex flex-col gap-2">
                  <div className="flex justify-between items-center gap-2">
                    <span className="text-sm text-white min-w-0 [overflow-wrap:anywhere]">{getNameWithNumber(match.teamA.player1Id, players, activePlayers)} & {getNameWithNumber(match.teamA.player2Id, players, activePlayers)}</span>
                    <input type="number" value={editScoreA} onChange={e => setEditScoreA(parseInt(e.target.value) || 0)} aria-label="위쪽 팀 점수" className="w-14 h-11 shrink-0 text-base bg-slate-900 text-white text-center rounded border border-slate-600" />
                  </div>
                  <div className="flex justify-between items-center gap-2">
                    <span className="text-sm text-white min-w-0 [overflow-wrap:anywhere]">{getNameWithNumber(match.teamB.player1Id, players, activePlayers)} & {getNameWithNumber(match.teamB.player2Id, players, activePlayers)}</span>
                    <input type="number" value={editScoreB} onChange={e => setEditScoreB(parseInt(e.target.value) || 0)} aria-label="아래쪽 팀 점수" className="w-14 h-11 shrink-0 text-base bg-slate-900 text-white text-center rounded border border-slate-600" />
                  </div>
                  <div className="flex gap-2 mt-1">
                    <button onClick={saveEditMatch} className="flex-1 h-11 text-sm bg-tennis-green text-slate-900 rounded font-bold">저장</button>
                    <button onClick={() => setEditingMatch(null)} className="flex-1 h-11 text-sm bg-slate-700 text-white rounded">취소</button>
                  </div>
                </div>
              ) : (
                // View Mode
                <div>
                  <div className="flex flex-col gap-1">
                    <div className={`flex justify-between items-center gap-2 ${match.scoreA > match.scoreB ? 'text-white font-bold' : 'text-slate-300'}`}>
                      <span className="text-sm min-w-0 [overflow-wrap:anywhere]">{getNameWithNumber(match.teamA.player1Id, players, activePlayers)} & {getNameWithNumber(match.teamA.player2Id, players, activePlayers)}</span>
                      <span className="text-lg tabular-nums">{match.scoreA}</span>
                    </div>
                    <div className={`flex justify-between items-center gap-2 ${match.scoreB > match.scoreA ? 'text-white font-bold' : 'text-slate-300'}`}>
                      <span className="text-sm min-w-0 [overflow-wrap:anywhere]">{getNameWithNumber(match.teamB.player1Id, players, activePlayers)} & {getNameWithNumber(match.teamB.player2Id, players, activePlayers)}</span>
                      <span className="text-lg tabular-nums">{match.scoreB}</span>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 mt-2 -mb-2 border-t border-slate-700">
                    <button onClick={() => startEditMatch(match)} aria-label={`${idx + 1}번째 경기 점수 수정`} className="h-11 flex items-center justify-center gap-1 text-xs text-slate-300 hover:text-tennis-green">
                      <Edit3 size={14} /> 수정
                    </button>
                    <button onClick={() => undoFinishMatch(match.id)} aria-label={`${idx + 1}번째 경기 종료 취소`} className="h-11 flex items-center justify-center gap-1 text-xs text-slate-300 hover:text-blue-400">
                      <RotateCcw size={14} /> 종료 취소
                    </button>
                    <button onClick={() => handleDelete(match.id)} aria-label={`${idx + 1}번째 경기 삭제`} className="h-11 flex items-center justify-center gap-1 text-xs text-slate-300 hover:text-red-400">
                      <Trash2 size={14} /> 삭제
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* End Session Confirmation Dialog */}
      {showEndSessionDialog && (
        <div className="fixed inset-0 !mt-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-slate-800 border border-tennis-green rounded-2xl w-full max-w-md p-6 shadow-2xl animate-in fade-in zoom-in-95">
            <div className="flex flex-col items-center text-center space-y-4">
              <div className="w-12 h-12 bg-tennis-green/20 rounded-full flex items-center justify-center text-tennis-green mb-2">
                <Trophy size={32} />
              </div>
              <h3 className="text-xl font-bold text-white">오늘 모임을 마칠까요?</h3>
              <div className="w-full bg-slate-900 rounded-lg p-4 space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-slate-400">끝난 경기</span>
                  <span className="text-white font-bold">{finishedMatches.length}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-400">선수</span>
                  <span className="text-white font-bold">{players.length}</span>
                </div>
              </div>
              <p className="text-sm text-slate-300">
                {mode === 'LOCAL' ? '기록은 이 폰에 남아 있습니다.' : '경기 결과를 저장하고 기록 화면으로 이동합니다.'}
              </p>

              <div className="flex gap-3 w-full mt-4">
                <button
                  onClick={() => setShowEndSessionDialog(false)}
                  className="px-5 py-3 bg-slate-700 text-white font-bold rounded-xl hover:bg-slate-600"
                >
                  취소
                </button>
                <button
                  onClick={handleEndSession}
                  className="flex-1 py-3 bg-tennis-green text-slate-900 font-bold rounded-xl hover:bg-[#c0ce4e]"
                >
                  {mode === 'LOCAL' ? '기록 보기' : '저장하고 기록 보기'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Saving Overlay */}
      {isSavingSession && (
        <div className="fixed inset-0 !mt-0 z-[100] flex flex-col items-center justify-center bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-300">
          <div className="bg-slate-900 border border-slate-800 p-8 rounded-3xl shadow-2xl flex flex-col items-center gap-4 text-center max-w-[280px]">
            <div className="relative">
              <div className="w-16 h-16 rounded-full border-4 border-slate-800 border-t-tennis-green animate-spin" />
              <Loader2 className="absolute inset-0 m-auto text-tennis-green animate-pulse" size={24} />
            </div>
            <div>
              <h3 className="text-xl font-bold text-white mb-1">
                {mode === 'CLOUD' ? '공용 기록에 저장 중' : '구글 시트에 저장 중'}
              </h3>
              <p className="text-sm text-slate-400">잠시만 기다려 주세요.</p>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};