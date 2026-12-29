import React, { useState } from 'react';
import { AlertCircle, BarChart3, ChevronRight, Home, NotebookPen, Play } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { MeetingStart } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import { dayLabel } from '../utils/records';
import { LocationPicker } from './LocationPicker';
import { NotesView, RecordsView } from './laterScreens';

const localNow = () => {
  const now = new Date();
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
  return now.toISOString().slice(0, 16);
};

interface Props {
  title: string;
  desc: string;
  /** 이어서 할 수 있는 모임 */
  current?: { finished: number; waiting: number; date?: string; location?: string; warning?: string; onResume: () => void };
  /** 지난번에 온 선수 수 */
  rosterCount: number;
  places: string[];
  notice?: string | null;
  /** 새 모임을 시작하기 전에 확인받을 말 */
  confirmStart?: string | null;
  onStart: (start: MeetingStart) => void;
  children?: React.ReactNode;
}

/** "이 폰에 저장"과 "내 구글 시트에 저장"이 함께 쓰는 첫 화면 */
export const MeetingStartScreen: React.FC<Props> = ({ title, desc, current, rosterCount, places, notice, confirmStart, onStart, children }) => {
  const { exitMode } = useApp();
  const { showToast } = useToast();
  const [date, setDate] = useState(localNow);
  const [location, setLocation] = useState('');
  const [keepPlayers, setKeepPlayers] = useState(true);
  const [showRecords, setShowRecords] = useState(false);
  const [showNotes, setShowNotes] = useState(false);
  const [day, time] = date.split('T');

  const start = (e: React.FormEvent) => {
    e.preventDefault();
    if (confirmStart && !window.confirm(confirmStart)) return;
    try {
      onStart({ location: location.trim(), date, keepPlayers: keepPlayers && rosterCount > 0 });
    } catch (error) {
      console.error('Failed to start meeting:', error);
      showToast('이 폰의 저장 공간이 부족해 새 모임을 시작하지 못했습니다. 지금 기록은 그대로 있습니다.', 'error', 0);
    }
  };

  const card = 'w-full bg-surface border border-line rounded-xl p-4';
  const field = 'picker-field w-full h-12 bg-surface border border-line-strong rounded-lg px-1.5 text-ink text-base text-center';

  return (
    <main className="fixed inset-0 z-40 bg-paper overflow-y-auto">
      <div className="px-5 pt-12 pb-8 space-y-5 max-w-md mx-auto">
        <div>
          <h1 className="text-[1.75rem] leading-snug">{title}</h1>
          <p className="mt-2 text-ink-soft">{desc}</p>
        </div>

        {notice && (
          <p role="alert" className="flex gap-2 bg-warn-tint text-warn text-sm rounded-xl p-3">
            <AlertCircle size={18} className="shrink-0" /> {notice}
          </p>
        )}

        {current && (
          <section className={card} aria-label="하던 모임">
            <h2 className="text-lg">하던 모임이 있습니다</h2>
            <p className="mt-1 text-sm text-ink-soft">
              {[current.date && dayLabel(new Date(current.date).getTime()), current.location, `끝난 경기 ${current.finished}건`, current.waiting > 0 && `남은 경기 ${current.waiting}건`].filter(Boolean).join(', ')}
            </p>
            {current.warning && <p className="mt-1 text-sm font-bold text-warn">{current.warning}</p>}
            <button onClick={current.onResume} className="mt-3 w-full h-12 bg-court text-white font-bold rounded-xl hover:bg-court-deep transition-colors">
              이어서 하기
            </button>
          </section>
        )}

        <form onSubmit={start} className={`${card} space-y-4`}>
          <h2 className="text-lg">새 모임</h2>
          <div className="grid grid-cols-[3fr_2fr] gap-2">
            <label className="text-sm font-bold text-ink-soft space-y-1 min-w-0">
              <span className="block">날짜</span>
              <input type="date" required value={day} onChange={e => setDate(`${e.target.value}T${time}`)} className={field} />
            </label>
            <label className="text-sm font-bold text-ink-soft space-y-1 min-w-0">
              <span className="block">시간</span>
              <input type="time" required value={time} onChange={e => setDate(`${day}T${e.target.value}`)} className={field} />
            </label>
          </div>
          <LocationPicker value={location} onChange={setLocation} suggestions={places} />
          {rosterCount > 0 && (
            <label className="flex items-center gap-3 min-h-[44px] cursor-pointer">
              <input type="checkbox" checked={keepPlayers} onChange={e => setKeepPlayers(e.target.checked)} className="w-5 h-5 shrink-0 accent-court" />
              지난번 선수 {rosterCount}명 그대로 시작
            </label>
          )}
          <button
            type="submit"
            className={`w-full h-12 font-bold rounded-xl flex items-center justify-center gap-2 transition-colors ${current ? 'border border-line-strong hover:border-court hover:text-court' : 'bg-court text-white hover:bg-court-deep'}`}
          >
            <Play size={18} /> 새 모임 시작
          </button>
        </form>

        <button onClick={() => setShowRecords(true)} className={`${card} flex items-center gap-3 text-left hover:border-court transition-colors`}>
          <BarChart3 size={20} className="shrink-0 text-court" />
          <span className="flex-1">
            <span className="block font-bold">지난 기록 보기</span>
            <span className="block text-sm text-ink-mute mt-0.5">순위표, 선수별 분석, 날짜별 결과</span>
          </span>
          <ChevronRight size={18} className="shrink-0 text-ink-mute" />
        </button>

        <button onClick={() => setShowNotes(true)} className={`${card} flex items-center gap-3 text-left hover:border-court transition-colors`}>
          <NotebookPen size={20} className="shrink-0 text-court" />
          <span className="flex-1">
            <span className="block font-bold">내 노트</span>
            <span className="block text-sm text-ink-mute mt-0.5">경기를 돌아보며 적고 AI로 정리하기</span>
          </span>
          <ChevronRight size={18} className="shrink-0 text-ink-mute" />
        </button>

        {children}

        <button onClick={exitMode} className="flex items-center gap-2 h-11 text-ink-mute hover:text-ink transition-colors text-sm">
          <Home size={16} /> 저장 방식 다시 고르기
        </button>
      </div>
      {showNotes && <NotesView onClose={() => setShowNotes(false)} />}
      {showRecords && <RecordsView onClose={() => setShowRecords(false)} />}
    </main>
  );
};
