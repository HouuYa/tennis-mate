import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import { CheckCircle, Trash2, PlayCircle, Edit3, RotateCcw, TrendingUp, Loader2, Minus, Plus } from 'lucide-react';
import { PLAYERS_FOR_TWO_COURTS, playerIdsOf } from '../utils/courts';
import { Match, Tab } from '../types';
import { Dialog } from './Dialog';
import { getNameWithNumber, getRestingPlayerNames } from '../utils/playerUtils';
import { getSetsCount } from './PlayerList';

interface Props {
  setTab: (t: Tab) => void;
}

const MAX_SCORE = 99;
const toScore = (value: string) => Math.min(MAX_SCORE, Math.max(0, parseInt(value) || 0));

const CourtHalf: React.FC<{ score: number; leading: boolean; names: string[]; compact: boolean }> = ({ score, leading, names, compact }) => (
  <div className={`relative flex flex-col items-center justify-between gap-1 px-2 text-center ${compact ? 'py-2' : 'py-8'}`}>
    <span className="bg-court px-1 text-sm font-bold leading-tight max-w-full [word-break:normal] [overflow-wrap:anywhere]">{names[0]}</span>
    <span className={`bg-court px-2 ${compact ? 'text-5xl' : 'text-7xl'} leading-none font-bold tabular-nums ${leading ? 'text-ball' : 'text-white'}`}>{score}</span>
    <span className="bg-court px-1 text-sm font-bold leading-tight max-w-full [word-break:normal] [overflow-wrap:anywhere]">{names[1]}</span>
  </div>
);

/** A match in play: the court, the score buttons and the button to end the set */
const LiveCourt: React.FC<{ match: Match; order: number }> = ({ match, order }) => {
  const { players, courts, updateMatchScore, finishMatch } = useApp();
  const { showToast } = useToast();
  const [isFinishing, setIsFinishing] = useState(false);
  // Two courts must fit on one phone screen
  const compact = courts > 1;

  // The live score is kept in the match itself, so it survives a tab change or a refresh
  const { scoreA, scoreB } = match;
  const setScoreA = (score: number) => updateMatchScore(match.id, score, scoreB);
  const setScoreB = (score: number) => updateMatchScore(match.id, scoreA, score);

  const activePlayers = players.filter(p => p.active);
  const nameOf = (id: string) => players.find(p => p.id === id)?.name ?? '알 수 없음';
  const namesA = [match.teamA.player1Id, match.teamA.player2Id].map(nameOf);
  const namesB = [match.teamB.player1Id, match.teamB.player2Id].map(nameOf);

  const handleFinish = async () => {
    if (isFinishing) return;
    if (scoreA === 0 && scoreB === 0 && !window.confirm('점수가 0:0입니다. 이대로 세트를 종료할까요?')) return;
    setIsFinishing(true);
    try {
      await finishMatch(match.id, scoreA, scoreB);
    } catch (error) {
      showToast('경기 결과를 저장하지 못했습니다. 다시 시도해 주세요.', 'error');
      console.error('Failed to finish match:', error);
    } finally {
      setIsFinishing(false);
    }
  };

  return (
    <section aria-label={courts > 1 ? `${match.courtNumber}번 코트` : '진행 중인 경기'}>
      <div className={`bg-court-deep text-white rounded-3xl p-3 ${compact ? 'space-y-2' : 'space-y-3'}`}>
        <div className="flex items-center justify-between px-1.5 pt-1 text-sm">
          <span className="flex items-center gap-2 font-bold"><span className="w-2.5 h-2.5 rounded-full bg-ball" />{courts > 1 ? `${match.courtNumber}번 코트` : '진행 중'}</span>
          {compact ? (
            <button
              onClick={handleFinish}
              disabled={isFinishing}
              aria-label={`${match.courtNumber}번 코트 세트 종료`}
              className="h-11 px-4 -mr-1.5 bg-white text-ink font-bold rounded-xl flex items-center gap-1.5 hover:bg-sunken focus-visible:outline-white transition-colors disabled:opacity-70"
            >
              {isFinishing ? <Loader2 size={18} className="animate-spin" /> : <CheckCircle size={18} />} 세트 종료
            </button>
          ) : <span>{order}번째 경기</span>}
        </div>

        {/* The court from above: each team on its own side of the net */}
        <div className={`relative bg-court border-2 border-white/60 grid grid-cols-2 ${compact ? '' : 'min-h-[13.5rem]'}`}>
          <div aria-hidden="true" className="absolute inset-0">
            <div className="absolute inset-x-0 top-[12.5%] h-0.5 bg-white/40" />
            <div className="absolute inset-x-0 bottom-[12.5%] h-0.5 bg-white/40" />
            <div className="absolute inset-y-[12.5%] left-[23%] w-0.5 bg-white/40" />
            <div className="absolute inset-y-[12.5%] right-[23%] w-0.5 bg-white/40" />
            <div className="absolute inset-x-[23%] top-1/2 h-0.5 -translate-y-1/2 bg-white/40" />
            <div className="absolute -inset-y-2 left-1/2 w-1 -translate-x-1/2 rounded-full bg-white" />
          </div>
          <CourtHalf
            score={scoreA}
            compact={compact}
            leading={scoreA > scoreB}
            names={[match.teamA.player1Id, match.teamA.player2Id].map(id => getNameWithNumber(id, players, activePlayers))}
          />
          <CourtHalf
            score={scoreB}
            compact={compact}
            leading={scoreB > scoreA}
            names={[match.teamB.player1Id, match.teamB.player2Id].map(id => getNameWithNumber(id, players, activePlayers))}
          />
        </div>

        <p className="sr-only" role="status">{namesA.join(', ')} {scoreA} 대 {scoreB} {namesB.join(', ')}</p>

        <div className="grid grid-cols-2 gap-4">
          <div className="flex gap-2">
            <button disabled={isFinishing} onClick={() => setScoreA(Math.max(0, scoreA - 1))} aria-label={`${namesA.join(', ')} 점수 내리기`} className="w-12 h-14 shrink-0 flex items-center justify-center rounded-xl border border-white/40 hover:bg-white/10 focus-visible:outline-white disabled:opacity-50"><Minus size={20} /></button>
            <button disabled={isFinishing} onClick={() => setScoreA(scoreA + 1)} aria-label={`${namesA.join(', ')} 점수 올리기`} className="flex-1 h-14 flex items-center justify-center rounded-xl bg-ball text-ink hover:bg-white active:bg-white focus-visible:outline-white transition-colors disabled:opacity-50"><Plus size={24} strokeWidth={2.6} /></button>
          </div>
          <div className="flex gap-2">
            <button disabled={isFinishing} onClick={() => setScoreB(Math.max(0, scoreB - 1))} aria-label={`${namesB.join(', ')} 점수 내리기`} className="w-12 h-14 shrink-0 flex items-center justify-center rounded-xl border border-white/40 hover:bg-white/10 focus-visible:outline-white disabled:opacity-50"><Minus size={20} /></button>
            <button disabled={isFinishing} onClick={() => setScoreB(scoreB + 1)} aria-label={`${namesB.join(', ')} 점수 올리기`} className="flex-1 h-14 flex items-center justify-center rounded-xl bg-ball text-ink hover:bg-white active:bg-white focus-visible:outline-white transition-colors disabled:opacity-50"><Plus size={24} strokeWidth={2.6} /></button>
          </div>
        </div>

        {!compact && (
          <button
            onClick={handleFinish}
            disabled={isFinishing}
            className="w-full h-14 bg-white text-ink font-bold rounded-xl flex items-center justify-center gap-2 hover:bg-sunken focus-visible:outline-white transition-colors disabled:opacity-70"
          >
            {isFinishing ? <Loader2 className="animate-spin" /> : <CheckCircle size={20} />} {isFinishing ? '저장 중...' : '세트 종료'}
          </button>
        )}
      </div>
    </section>
  );
};

export const MatchSchedule: React.FC<Props> = ({ setTab }) => {
  const { matches, activeMatches, courts, changeCourts, startWithResting, players, undoFinishMatch, createNextMatch, generateSchedule, deleteMatch, isInSharedRecords, updateMatchScore, saveAllToSheets, saveAllToCloud, unsavedCount, mode } = useApp();
  const { showToast } = useToast();
  const [planCount, setPlanCount] = useState(0);
  const [editingMatch, setEditingMatch] = useState<string | null>(null);
  const [editScoreA, setEditScoreA] = useState(0);
  const [editScoreB, setEditScoreB] = useState(0);
  const [showEndSessionDialog, setShowEndSessionDialog] = useState(false);
  const [isSavingSession, setIsSavingSession] = useState(false);

  const finishedMatches = matches.filter(m => m.isFinished).sort((a, b) => (a.endTime || a.timestamp) - (b.endTime || b.timestamp));
  const queuedMatches = matches.filter(m => !m.isFinished && !activeMatches.includes(m));

  // ... (useEffect lines)



  const activePlayers = players.filter(p => p.active);
  const activeCount = activePlayers.length;
  const playingIds = activeMatches.flatMap(playerIdsOf);
  const resting = activePlayers.map((p, i) => ({ id: p.id, label: `P${i + 1}. ${p.name}` })).filter(p => !playingIds.includes(p.id)).map(p => p.label);
  const freeCourt = Array.from({ length: courts }, (_, i) => i + 1).find(court => activeMatches.every(m => m.courtNumber !== court));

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

  const handleChangeCourts = (count: number) => {
    if (count !== courts && !changeCourts(count)) showToast('2번 코트 경기를 끝낸 뒤에 바꿔 주세요.', 'warning');
  };

  const handleGenerate = () => {
    if (planCount > 0) {
      generateSchedule(planCount);
    }
  };

  const handleDelete = (matchId: string) => {
    if (isInSharedRecords(matchId)) {
      showToast('공용 기록에 저장한 경기입니다. 화면 위 관리자에서 지워 주세요.', 'warning', 8000);
      return;
    }
    if (window.confirm('이 경기를 삭제할까요? 되돌릴 수 없습니다.')) deleteMatch(matchId);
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

  const allMatchesFinished = matches.length > 0 && activeMatches.length === 0 && queuedMatches.length === 0;

  return (
    <div className="pb-24 space-y-6">

      <div className="flex items-center justify-between gap-3 min-h-[44px]">
        <h2 className="text-2xl">대진표</h2>
        {(activeCount >= PLAYERS_FOR_TWO_COURTS || courts > 1) && (
          <div role="group" aria-label="함께 쓰는 코트 수" className="flex rounded-lg border border-line-strong overflow-hidden">
            {[1, 2].map(count => (
              <button
                key={count}
                onClick={() => handleChangeCourts(count)}
                aria-pressed={courts === count}
                className={`h-11 px-3.5 text-sm font-bold focus-visible:-outline-offset-2 transition-colors ${courts === count ? 'bg-court text-white' : 'bg-surface text-ink-soft hover:bg-sunken'}`}
              >
                코트 {count}개
              </button>
            ))}
          </div>
        )}
      </div>

      {unsavedCount > 0 && (
        <div className="flex items-center justify-between gap-3 bg-warn-tint border border-warn/30 rounded-xl py-2 pl-4 pr-2">
          <p className="text-sm text-warn">저장하지 않은 경기 {unsavedCount}건</p>
          <button
            onClick={handleSaveNow}
            disabled={isSavingSession}
            className="shrink-0 h-11 px-4 bg-surface text-warn text-sm font-bold rounded-lg border border-warn/30 disabled:opacity-50"
          >
            지금 저장
          </button>
        </div>
      )}

      {/* 2. Current Match (Active) */}
      {allMatchesFinished && (
        <div className="bg-surface border border-line p-5 rounded-2xl space-y-4">
          <div>
            <h3 className="text-lg font-bold">모든 경기가 끝났습니다</h3>
            <p className="text-sm text-ink-soft">{mode === 'LOCAL' ? '오늘의 기록을 확인해 보세요.' : '기록을 저장하고 결과를 확인하세요.'}</p>
          </div>
          <button
            onClick={() => setShowEndSessionDialog(true)}
            className="w-full py-4 bg-court text-white font-bold text-lg rounded-xl hover:bg-court-deep transition-all flex items-center justify-center gap-2"
          >
            <TrendingUp size={24} /> 모임 마치기
          </button>
          {activeCount >= 4 && (
            <button
              onClick={() => createNextMatch()}
              className="w-full h-12 bg-surface border border-line-strong text-ink font-bold rounded-xl hover:border-court hover:text-court transition-colors"
            >
              한 경기 더 하기
            </button>
          )}
        </div>
      )}
      {activeMatches.map((match, i) => (
        <LiveCourt key={match.id} match={match} order={finishedMatches.length + i + 1} />
      ))}
      {activeMatches.length > 0 ? (
        <>
          {freeCourt && queuedMatches.length > 0 && (
            <div className="p-4 space-y-3 bg-sunken rounded-2xl">
              <p className="text-sm text-ink-soft">
                <span className="font-bold text-ink">{freeCourt}번 코트</span>는 비어 있습니다. 다음 경기에 나갈 선수가 아직 뛰고 있어 옆 코트가 끝나면 시작합니다.
              </p>
              {resting.length >= 4 && (
                <button
                  onClick={startWithResting}
                  className="w-full h-12 px-4 bg-surface border border-line-strong text-ink font-bold rounded-xl hover:border-court hover:text-court transition-colors"
                >
                  쉬는 선수끼리 먼저 시작
                </button>
              )}
            </div>
          )}
          {freeCourt && queuedMatches.length === 0 && resting.length >= 4 && (
            <button
              onClick={() => createNextMatch()}
              className="w-full h-12 px-6 bg-surface border border-line-strong text-ink font-bold rounded-xl hover:border-court hover:text-court transition-colors"
            >
              {freeCourt}번 코트에서 다음 경기 시작
            </button>
          )}
          <p className="px-1 text-sm text-ink-soft">
            쉬는 선수 <span className="font-bold text-ink">{resting.join(', ') || '없음'}</span>
          </p>
        </>
      ) : !allMatchesFinished && (
        <div className="py-10 px-6 text-center bg-surface border border-line rounded-2xl">
          <p className="mb-4 text-ink-soft">진행 중인 경기가 없습니다.</p>
          <button
            onClick={() => createNextMatch()}
            className="h-12 px-6 bg-court text-white font-bold rounded-xl hover:bg-court-deep transition-colors"
          >
            다음 경기 시작
          </button>
        </div>
      )}

      {/* 3. Queued / Planned Matches */}
      {queuedMatches.length > 0 && (
        <div className="space-y-3">
          <h3 className="font-bold">예정된 경기</h3>
          {queuedMatches.map((match, idx) => {
            const restingNames = getRestingPlayerNames(match, activePlayers);
            return (
              <div key={match.id} className="flex gap-3 items-start">
                <div className="w-6 pt-3 shrink-0 text-right text-sm font-bold tabular-nums text-ink-mute">
                  {finishedMatches.length + activeMatches.length + 1 + idx}
                </div>
                <div className="flex-1 min-w-0 bg-surface rounded-xl p-3 pb-1 border border-line">
                  <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] gap-2 items-center text-sm [word-break:normal] [overflow-wrap:anywhere]">
                    <div className="text-ink">
                      <div>{getNameWithNumber(match.teamA.player1Id, players, activePlayers)}</div>
                      <div>{getNameWithNumber(match.teamA.player2Id, players, activePlayers)}</div>
                    </div>
                    <span aria-label="대" className="w-px self-stretch bg-line-strong" />
                    <div className="text-ink text-right">
                      <div>{getNameWithNumber(match.teamB.player1Id, players, activePlayers)}</div>
                      <div>{getNameWithNumber(match.teamB.player2Id, players, activePlayers)}</div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 text-xs text-ink-mute [overflow-wrap:anywhere]">
                      {match.scoreA + match.scoreB > 0 && <span className="mr-2 font-bold text-ink">하던 점수 {match.scoreA}:{match.scoreB}</span>}
                      {courts === 1 && restingNames.length > 0 && `쉬는 선수: ${restingNames.join(', ')}`}
                    </div>
                    <button onClick={() => handleDelete(match.id)} aria-label={`${finishedMatches.length + activeMatches.length + 1 + idx}번째 경기 삭제`} className="w-11 h-11 -mr-3 shrink-0 flex items-center justify-center text-ink-mute hover:text-danger">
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
        <div className="mt-8 bg-sunken p-4 rounded-2xl">
          <h3 className="font-bold mb-1">
            경기 추가하기
          </h3>
          <p className="text-sm text-ink-soft mb-3">
            모두 비슷한 횟수로 출전하도록 짭니다.
          </p>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 bg-surface pl-3 pr-1 rounded-lg border border-line">
              <span className="text-xs text-ink-mute font-bold whitespace-nowrap">경기 수</span>
              <input
                type="number"
                min={1}
                max={20}
                value={planCount}
                onChange={(e) => setPlanCount(Math.min(20, Math.max(0, parseInt(e.target.value) || 0)))}
                aria-label="추가할 경기 수"
                className="w-12 h-11 text-base bg-transparent text-ink font-bold text-center"
              />
            </div>
            <button
              onClick={handleGenerate}
              disabled={activeCount < 4}
              className="flex-1 bg-surface border border-line-strong hover:border-court hover:text-court text-ink font-bold py-3 rounded-lg transition-colors disabled:opacity-50 text-sm flex justify-center items-center gap-2"
            >
              <PlayCircle size={16} /> 대진표 만들기
            </button>
          </div>
        </div>
      )}

      {/* 5. Match History (Past), newest first */}
      {finishedMatches.length > 0 && (
        <h3 className="font-bold !mt-8">끝난 경기</h3>
      )}
      <div className="space-y-3 !mt-3 relative">
        {finishedMatches.map((match, idx) => ({ match, idx })).reverse().map(({ match, idx }) => (
          <div key={match.id} className="flex gap-3 items-start">
            <div className="w-6 pt-3 shrink-0 text-right text-sm font-bold tabular-nums text-ink-mute">{idx + 1}</div>

            <div className="flex-1 min-w-0 bg-surface rounded-xl p-3 border border-line">
              {editingMatch === match.id ? (
                // Edit Mode
                <div className="flex flex-col gap-2">
                  <div className="flex justify-between items-center gap-2">
                    <span className="text-sm text-ink min-w-0 [overflow-wrap:anywhere]">{getNameWithNumber(match.teamA.player1Id, players, activePlayers)} & {getNameWithNumber(match.teamA.player2Id, players, activePlayers)}</span>
                    <input type="number" value={editScoreA} min={0} max={MAX_SCORE} onChange={e => setEditScoreA(toScore(e.target.value))} aria-label="위쪽 팀 점수" className="w-14 h-11 shrink-0 text-base bg-surface text-ink text-center rounded border border-line-strong" />
                  </div>
                  <div className="flex justify-between items-center gap-2">
                    <span className="text-sm text-ink min-w-0 [overflow-wrap:anywhere]">{getNameWithNumber(match.teamB.player1Id, players, activePlayers)} & {getNameWithNumber(match.teamB.player2Id, players, activePlayers)}</span>
                    <input type="number" value={editScoreB} min={0} max={MAX_SCORE} onChange={e => setEditScoreB(toScore(e.target.value))} aria-label="아래쪽 팀 점수" className="w-14 h-11 shrink-0 text-base bg-surface text-ink text-center rounded border border-line-strong" />
                  </div>
                  <div className="flex gap-2 mt-1">
                    <button onClick={saveEditMatch} className="flex-1 h-11 text-sm bg-court text-white rounded font-bold">저장</button>
                    <button onClick={() => setEditingMatch(null)} className="flex-1 h-11 text-sm bg-sunken text-ink rounded">취소</button>
                  </div>
                </div>
              ) : (
                // View Mode
                <div>
                  <div className="flex flex-col gap-1">
                    <div className={`flex justify-between items-center gap-2 ${match.scoreA > match.scoreB ? 'text-ink font-bold' : 'text-ink-soft'}`}>
                      <span className="text-sm min-w-0 [overflow-wrap:anywhere]">{getNameWithNumber(match.teamA.player1Id, players, activePlayers)} & {getNameWithNumber(match.teamA.player2Id, players, activePlayers)}</span>
                      <span className="text-lg tabular-nums">{match.scoreA}</span>
                    </div>
                    <div className={`flex justify-between items-center gap-2 ${match.scoreB > match.scoreA ? 'text-ink font-bold' : 'text-ink-soft'}`}>
                      <span className="text-sm min-w-0 [overflow-wrap:anywhere]">{getNameWithNumber(match.teamB.player1Id, players, activePlayers)} & {getNameWithNumber(match.teamB.player2Id, players, activePlayers)}</span>
                      <span className="text-lg tabular-nums">{match.scoreB}</span>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 mt-2 -mb-2 border-t border-line">
                    <button onClick={() => startEditMatch(match)} aria-label={`${idx + 1}번째 경기 점수 수정`} className="h-11 flex items-center justify-center gap-1 text-xs text-ink-soft hover:text-court">
                      <Edit3 size={14} /> 수정
                    </button>
                    <button onClick={() => undoFinishMatch(match.id)} aria-label={`${idx + 1}번째 경기 종료 취소`} className="h-11 flex items-center justify-center gap-1 text-xs text-ink-soft hover:text-info">
                      <RotateCcw size={14} /> 종료 취소
                    </button>
                    <button onClick={() => handleDelete(match.id)} aria-label={`${idx + 1}번째 경기 삭제`} className="h-11 flex items-center justify-center gap-1 text-xs text-ink-soft hover:text-danger">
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
        <Dialog label="오늘 모임을 마칠까요?" onClose={() => setShowEndSessionDialog(false)} className="flex items-center justify-center bg-ink/40 p-4">
          <div className="bg-surface rounded-2xl w-full max-w-md p-6 shadow-2xl animate-in fade-in zoom-in-95">
            <div className="flex flex-col items-center text-center space-y-4">
              <h3 className="text-xl font-bold text-ink">오늘 모임을 마칠까요?</h3>
              <div className="w-full bg-sunken rounded-lg p-4 space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-ink-mute">끝난 경기</span>
                  <span className="text-ink font-bold">{finishedMatches.length}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-ink-mute">선수</span>
                  <span className="text-ink font-bold">{players.length}</span>
                </div>
              </div>
              <p className="text-sm text-ink-soft">
                {mode === 'LOCAL' ? '기록은 이 폰에 남아 있습니다.' : '경기 결과를 저장하고 기록 화면으로 이동합니다.'}
              </p>

              <div className="flex gap-3 w-full mt-4">
                <button
                  onClick={() => setShowEndSessionDialog(false)}
                  className="px-5 py-3 bg-sunken text-ink font-bold rounded-xl hover:bg-line"
                >
                  취소
                </button>
                <button
                  onClick={handleEndSession}
                  className="flex-1 py-3 bg-court text-white font-bold rounded-xl hover:bg-court-deep"
                >
                  {mode === 'LOCAL' ? '기록 보기' : '저장하고 기록 보기'}
                </button>
              </div>
            </div>
          </div>
        </Dialog>
      )}

      {/* Saving Overlay */}
      {isSavingSession && (
        <div role="status" className="fixed inset-0 !mt-0 z-[100] flex flex-col items-center justify-center bg-paper animate-in fade-in duration-300">
          <div className="bg-surface border border-line p-8 rounded-3xl shadow-2xl flex flex-col items-center gap-4 text-center max-w-[280px]">
            <Loader2 className="text-court animate-spin" size={36} />
            <div>
              <h3 className="text-xl font-bold text-ink mb-1">
                {mode === 'CLOUD' ? '공용 기록에 저장 중' : '구글 시트에 저장 중'}
              </h3>
              <p className="text-sm text-ink-mute">잠시만 기다려 주세요.</p>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};