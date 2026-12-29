import React, { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { SheetEdit, sheetPlayerId, toSheetEdit } from '../services/GoogleSheetsDataService';
import { Match, Player } from '../types';
import { Dialog } from './Dialog';

interface Props {
  match: Match;
  players: Player[];
  onSave: (edit: SheetEdit) => Promise<void>;
  onClose: () => void;
}

const field = 'w-full h-12 px-3 rounded-xl bg-surface border border-line-strong text-ink text-base';
const toScore = (value: string) => Math.min(99, Math.max(0, parseInt(value) || 0));

/** 구글 시트에 저장한 한 경기를 고치는 창 */
export const SheetMatchEditor: React.FC<Props> = ({ match, players, onSave, onClose }) => {
  const [edit, setEdit] = useState<SheetEdit>(() => toSheetEdit(match));
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const setName = (index: number, name: string) =>
    setEdit(prev => ({ ...prev, names: prev.names.map((n, i) => i === index ? name : n) }));

  const close = () => { if (!saving) onClose(); };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (edit.names.some(n => !n.trim())) return setError('선수 이름 네 개를 모두 적어 주세요.');
    if (new Set(edit.names.map(sheetPlayerId)).size < 4) return setError('같은 이름이 두 번 들어 있습니다.');
    setError('');
    setSaving(true);
    try {
      await onSave(edit);
    } catch (e) {
      console.error('Failed to update the sheet:', e);
      setError('고치지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요.');
      setSaving(false);
    }
  };

  const team = (label: string, first: number, score: 'scoreA' | 'scoreB') => (
    <fieldset className="bg-surface rounded-xl border border-line p-4">
      <legend className="sr-only">{label}</legend>
      <div className="flex items-center gap-3">
        <div className="flex-1 min-w-0 space-y-2">
          {[first, first + 1].map(i => (
            <input
              key={i}
              value={edit.names[i]}
              onChange={e => setName(i, e.target.value)}
              aria-label={`${label} 선수 ${i - first + 1}`}
              list="sheet-player-names"
              autoComplete="off"
              className={field}
            />
          ))}
        </div>
        <input
          type="number"
          inputMode="numeric"
          min={0}
          max={99}
          value={edit[score]}
          onFocus={e => e.target.select()}
          onChange={e => setEdit({ ...edit, [score]: toScore(e.target.value) })}
          aria-label={`${label} 점수`}
          className="w-16 h-14 shrink-0 text-2xl font-bold text-center rounded-xl bg-surface border border-line-strong text-ink"
        />
      </div>
    </fieldset>
  );

  return (
    <Dialog label="경기 고치기" onClose={close} className="bg-paper overflow-y-auto">
      <form onSubmit={submit} className="max-w-md mx-auto px-4 pb-10">
        <div className="sticky top-0 z-10 -mx-4 px-4 h-14 bg-paper border-b border-line flex items-center justify-between">
          <h2 className="text-xl">경기 고치기</h2>
          <button type="button" onClick={close} disabled={saving} className="h-11 px-4 -mr-4 rounded-lg text-ink-soft hover:bg-sunken">닫기</button>
        </div>
        <div className="pt-5 space-y-4">
          {team('첫째 팀', 0, 'scoreA')}
          {team('둘째 팀', 2, 'scoreB')}
          <datalist id="sheet-player-names">
            {players.map(p => <option key={p.id} value={p.name} />)}
          </datalist>
          <label className="block space-y-1">
            <span className="text-sm font-bold">날짜</span>
            <input type="date" required value={edit.day} onChange={e => setEdit({ ...edit, day: e.target.value })} className={field} />
          </label>
          <label className="block space-y-1">
            <span className="text-sm font-bold">장소</span>
            <input value={edit.location} onChange={e => setEdit({ ...edit, location: e.target.value })} className={field} />
          </label>
          <p className="text-sm text-ink-mute">구글 시트에서 이 경기만 바뀝니다. 이름을 바꿔도 다른 경기의 이름은 그대로입니다.</p>
          {error && <p role="alert" className="text-danger font-medium">{error}</p>}
          <button type="submit" disabled={saving} className="w-full h-12 rounded-xl bg-court text-white font-bold flex items-center justify-center gap-2 hover:bg-court-deep">
            {saving && <Loader2 size={18} className="animate-spin" />}
            {saving ? '시트에 저장하는 중' : '저장'}
          </button>
        </div>
      </form>
    </Dialog>
  );
};
