import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, ChevronUp, Loader2, NotebookPen, Pencil } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import { SheetEdit } from '../services/GoogleSheetsDataService';
import { Match, Player } from '../types';
import { dayLabel, groupByDay, MIN_MATCHES_FOR_RATE, monthKey, monthLabel, RankBy, rankPlayers } from '../utils/records';
import { matchLine } from '../utils/shareText';
import { AnalyticsView } from './AnalyticsView';
import { Dialog } from './Dialog';
import { GoogleSheetsGuide } from './GoogleSheetsGuide';
import { Leaderboard } from './Leaderboard';
import { NotesView } from './NotesView';
import { ResultShare } from './ResultShare';
import { SheetMatchEditor } from './SheetMatchEditor';

/** 모임을 시작하지 않고 지난 기록을 보는 화면 */
export const RecordsView: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { getAllRecords, updateSheetMatch } = useApp();
  const { showToast } = useToast();
  const getAllRecordsRef = useRef(getAllRecords);
  getAllRecordsRef.current = getAllRecords;

  const [records, setRecords] = useState<{ players: Player[]; matches: Match[]; truncated?: boolean; oldScript?: boolean } | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [month, setMonth] = useState(''); // '' = 전체 기간
  const [rankBy, setRankBy] = useState<RankBy>('POINTS');
  const [openDay, setOpenDay] = useState<string | null>(null);
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Match | null>(null);
  const [showNewCode, setShowNewCode] = useState(false);
  const [showNotes, setShowNotes] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    getAllRecordsRef.current(attempt > 0)
      .then(r => { if (!cancelled) setRecords(r); })
      .catch(error => {
        console.error('Failed to load records:', error);
        if (!cancelled) setFailed(true);
      });
    return () => { cancelled = true; };
  }, [attempt]);

  const saveEdit = async (match: Match, edit: SheetEdit) => {
    try {
      await updateSheetMatch(match, edit);
      showToast('시트에 저장했습니다.', 'success');
    } catch (error) {
      if ((error as Error).message !== 'ROW_CHANGED') throw error;
      showToast('그사이 시트 내용이 바뀌어 고치지 않았습니다. 새로 불러온 기록을 보고 다시 고쳐 주세요.', 'warning', 8000);
    }
    // 고친 내용이 보일 때까지 예전 기록을 다시 고칠 수 없게 한다
    try {
      setRecords(await getAllRecords(true));
    } catch (error) {
      console.error('Failed to reload records:', error);
      setFailed(true);
    }
    setEditing(null);
  };

  const months = useMemo(
    () => [...new Set((records?.matches ?? []).map(m => monthKey(m.timestamp)))].sort().reverse(),
    [records]
  );
  const matches = useMemo(
    () => (records?.matches ?? []).filter(m => !month || monthKey(m.timestamp) === month),
    [records, month]
  );
  const players = records?.players ?? [];
  const ranked = useMemo(() => rankPlayers(players, matches, rankBy), [records, matches, rankBy]);
  const days = useMemo(() => groupByDay(matches), [matches]);

  return (
    <Dialog label="지난 기록" onClose={onClose} className="bg-paper overflow-y-auto">
      <div className="max-w-md mx-auto px-4 pb-10">
        <div className="sticky top-0 z-10 -mx-4 px-4 h-14 bg-paper border-b border-line flex items-center justify-between">
          <h2 className="text-xl">지난 기록</h2>
          <button onClick={onClose} className="h-11 px-4 -mr-4 rounded-lg text-ink-soft hover:bg-sunken">닫기</button>
        </div>

        <button onClick={() => setShowNotes(true)} className="mt-5 w-full bg-surface border border-line rounded-xl p-4 flex items-center gap-3 text-left hover:border-court transition-colors">
          <NotebookPen size={20} className="shrink-0 text-court" />
          <span className="flex-1">
            <span className="block font-bold">내 노트</span>
            <span className="block text-sm text-ink-mute mt-0.5">경기를 돌아보며 적고 AI로 정리하기</span>
          </span>
          <ChevronRight size={18} className="shrink-0 text-ink-mute" />
        </button>

        {failed ? (
          <div role="alert" className="text-center py-16 space-y-4">
            <p className="text-danger font-medium">기록을 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.</p>
            <button onClick={() => setAttempt(a => a + 1)} className="h-11 px-5 rounded-lg bg-court text-white font-bold">다시 불러오기</button>
          </div>
        ) : !records ? (
          <p role="status" className="flex justify-center items-center gap-2 py-16 text-ink-soft"><Loader2 className="animate-spin text-court" /> 기록을 불러오는 중</p>
        ) : records.matches.length === 0 ? (
          <p className="text-center text-ink-mute py-16">아직 끝난 경기가 없습니다.</p>
        ) : (
          <div className="pt-5 space-y-6">
            {records.oldScript && (
              <div className="bg-warn-tint text-warn text-sm rounded-xl p-3 space-y-2">
                <p>
                  {records.truncated && '시트에서 최근 100경기만 불러왔습니다. '}
                  시트에 넣은 코드를 새 코드로 바꾸면 {records.truncated && '모든 경기를 보고 '}저장한 경기를 여기서 고칠 수 있습니다.
                </p>
                <button onClick={() => setShowNewCode(true)} className="h-11 px-4 rounded-lg bg-surface border border-line-strong text-ink font-bold">바꾸는 방법 보기</button>
              </div>
            )}
            <select
              value={month}
              aria-label="기간"
              onChange={e => { setMonth(e.target.value); setOpenDay(null); }}
              className="w-full h-12 px-3 rounded-xl bg-surface border border-line-strong text-ink text-base font-bold"
            >
              <option value="">전체 기간</option>
              {months.map(m => <option key={m} value={m}>{monthLabel(m)}</option>)}
            </select>

            <section className="bg-surface rounded-xl border border-line overflow-hidden">
              <div className="px-4 pt-3 flex items-center justify-between gap-2">
                <h3 className="font-bold">순위표</h3>
                <div className="flex" role="group" aria-label="순위 기준">
                  {([['POINTS', '승점순'], ['WIN_RATE', '승률순']] as const).map(([key, label]) => (
                    <button
                      key={key}
                      onClick={() => setRankBy(key)}
                      aria-pressed={rankBy === key}
                      className={`h-11 px-3 text-sm rounded-lg ${rankBy === key ? 'font-bold text-court bg-court-tint' : 'text-ink-mute hover:text-ink'}`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              {ranked.length > 0
                ? <Leaderboard players={ranked} by={rankBy} onSelect={setPlayerId} />
                : <p className="px-4 py-6 text-sm text-ink-mute text-center">{MIN_MATCHES_FOR_RATE}경기 이상 뛴 선수가 없습니다.</p>}
              <p className="px-4 py-3 text-xs text-ink-mute border-t border-line">
                이름을 누르면 전체 기간 분석이 열립니다.
                {rankBy === 'WIN_RATE' && ` ${MIN_MATCHES_FOR_RATE}경기 이상 뛴 선수만 표시하며, 승률은 무승부를 빼고 계산합니다.`}
              </p>
            </section>

            <section className="space-y-2">
              <h3 className="font-bold">날짜별 결과</h3>
              {days.map(day => {
                const open = openDay === day.key;
                const place = day.locations.join(', ');
                return (
                  <div key={day.key} className="bg-surface rounded-xl border border-line">
                    <button
                      onClick={() => setOpenDay(open ? null : day.key)}
                      aria-expanded={open}
                      className="w-full min-h-[56px] px-4 py-3 flex items-center gap-3 text-left"
                    >
                      <span className="flex-1 min-w-0">
                        <span className="block font-bold">{dayLabel(day.timestamp)}</span>
                        <span className="block text-sm text-ink-mute truncate">{[place, `${day.matches.length}경기`].filter(Boolean).join(', ')}</span>
                      </span>
                      {open ? <ChevronUp size={18} className="text-ink-mute" /> : <ChevronDown size={18} className="text-ink-mute" />}
                    </button>
                    {open && (
                      <div className="px-4 pb-4">
                        <ResultShare
                          when={dayLabel(day.timestamp)}
                          place={place}
                          ranked={rankPlayers(players, day.matches)}
                          players={players}
                          matches={day.matches}
                        />
                        {day.matches.some(m => m.sheet) && (
                          <div className="mt-5">
                            <h4 className="font-bold">경기 고치기</h4>
                            <p className="text-sm text-ink-mute">고칠 경기를 누르세요.</p>
                            <ul className="mt-1 divide-y divide-line">
                              {day.matches.filter(m => m.sheet).map(m => (
                                <li key={m.id}>
                                  <button onClick={() => setEditing(m)} className="w-full min-h-[48px] py-2 flex items-center gap-3 text-left text-sm hover:text-court">
                                    <span className="flex-1 min-w-0 [overflow-wrap:anywhere]">{matchLine(players, m)}</span>
                                    <Pencil size={16} aria-hidden="true" className="shrink-0 text-ink-mute" />
                                  </button>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </section>

            <section className="bg-surface rounded-xl border border-line p-4 space-y-3">
              <h3 className="font-bold">{month ? monthLabel(month) : '전체 기간'} 기록 보내기</h3>
              <ResultShare
                initialContent="RANKING"
                when={month ? monthLabel(month) : '전체 기간'}
                ranked={ranked}
                players={players}
                matches={days.slice().reverse().flatMap(d => d.matches)}
              />
            </section>
          </div>
        )}
      </div>

      {playerId && <AnalyticsView initialPlayerId={playerId} allTime onClose={() => setPlayerId(null)} />}
      {showNotes && <NotesView onClose={() => setShowNotes(false)} />}
      {editing && <SheetMatchEditor match={editing} players={players} onSave={edit => saveEdit(editing, edit)} onClose={() => setEditing(null)} />}
      {showNewCode && <GoogleSheetsGuide newCode onClose={() => { setShowNewCode(false); setRecords(null); setAttempt(a => a + 1); }} />}
    </Dialog>
  );
};
