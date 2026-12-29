import React, { useEffect, useRef, useState } from 'react';
import { Download, Loader2, Pencil, Send, Sparkles, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import { generateNoteReview, getStoredApiKey } from '../services/geminiService';
import { Match, Player } from '../types';
import { downloadFile } from '../utils/download';
import { MAX_REVIEW_NOTES, mergeNotebooks, Note, NOTE_FIELDS, Notebook, parseNoteFile, putNote, readNotebook, reviewData, toNoteText, writeNotebook } from '../utils/notes';
import { dayLabel } from '../utils/records';
import { Dialog } from './Dialog';
import { GeminiApiKeySettings } from './GeminiApiKeySettings';

const field = 'w-full px-3 rounded-xl bg-surface border border-line-strong text-ink text-base';
const card = 'bg-surface rounded-xl border border-line p-4 space-y-3';

const emptyNote = (): Note => ({ id: crypto.randomUUID(), day: new Date().toLocaleDateString('sv'), good: '', bad: '', next: '' });
// BOM이 없으면 한글이 깨져 보이는 앱이 있다
const noteFile = (book: Notebook, day = new Date().toLocaleDateString('sv')) =>
  new File(['\uFEFF', toNoteText(book)], `tennis-notes-${day}.txt`, { type: 'text/plain' });
const canShareFiles = () => !!navigator.canShare?.({ files: [new File([''], 'a.txt', { type: 'text/plain' })] });
const hasText = (note: Note) => NOTE_FIELDS.some(([key]) => note[key].trim());

/** 내 노트: 쓰기, 다시 보기, AI로 돌아보기. 세 저장 방식에서 똑같이 쓰며 노트는 이 폰에만 남는다 */
export const NotesView: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { getAllRecords } = useApp();
  const { showToast } = useToast();
  const getAllRecordsRef = useRef(getAllRecords);
  const formRef = useRef<HTMLFormElement>(null);

  const [book, setBook] = useState<Notebook>(readNotebook);
  const [draft, setDraft] = useState<Note>(emptyNote);
  const [changed, setChanged] = useState(false);
  const [records, setRecords] = useState<{ players: Player[]; matches: Match[] } | 'LOADING' | 'FAILED'>('LOADING');
  const [hasKey, setHasKey] = useState(() => !!getStoredApiKey());
  const [askKey, setAskKey] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [review, setReview] = useState<{ text: string; about: string } | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    getAllRecordsRef.current()
      .then(r => { if (!cancelled) setRecords(r); })
      .catch(e => {
        console.error('Failed to load records for notes:', e);
        if (!cancelled) setRecords('FAILED');
      });
    return () => { cancelled = true; };
  }, []);

  const save = (next: Notebook): boolean => {
    try {
      writeNotebook(next);
    } catch (e) {
      console.error('Failed to save notes:', e);
      showToast('이 폰의 저장 공간이 부족해 저장하지 못했습니다.', 'error');
      return false;
    }
    setBook(next);
    return true;
  };

  const okToLeave = () => !changed || window.confirm('저장하지 않은 내용이 있습니다. 지우고 계속할까요?');
  const close = () => { if (okToLeave()) onClose(); };
  const startWith = (note: Note) => { setDraft(note); setChanged(false); };
  const edit = (change: Partial<Note>) => { setDraft({ ...draft, ...change }); setChanged(true); };
  const editing = book.notes.some(n => n.id === draft.id);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!save(putNote(book, draft))) return;
    startWith(emptyNote());
    showToast('노트를 저장했습니다.', 'success');
  };

  const openNote = (note: Note) => {
    if (!okToLeave()) return;
    startWith(note);
    formRef.current?.scrollIntoView({ block: 'center' });
    formRef.current?.querySelector('textarea')?.focus({ preventScroll: true });
  };

  const remove = (note: Note) => {
    if (!window.confirm(`${dayLabel(new Date(`${note.day}T12:00`).getTime())} 노트를 지울까요? 되돌릴 수 없습니다.`)) return;
    if (save({ ...book, notes: book.notes.filter(n => n.id !== note.id) }) && draft.id === note.id) startWith(emptyNote());
  };

  const send = (file: File) => {
    navigator.share({ files: [file] }).catch((e: Error) => {
      if (e.name !== 'AbortError') showToast("보내지 못했습니다. '폰에 저장'을 이용해 주세요.", 'error');
    });
  };

  const importFiles = async (files: File[]) => {
    const others = (await Promise.all(files.map(file => file.text()))).map(parseNoteFile);
    if (!others.every(other => other !== null)) return showToast('노트 파일이 아닌 것이 있어 가져오지 않았습니다. 이 앱에서 저장하거나 보낸 파일을 골라 주세요.', 'error');
    const merged = others.reduce(mergeNotebooks, book);
    const added = merged.notes.length - book.notes.length;
    if (save(merged)) showToast(added > 0 ? `노트 ${added}개를 가져왔습니다.` : '파일의 노트가 모두 이미 있습니다.', 'success');
  };

  const startReview = async () => {
    if (!hasKey) return setAskKey(true);
    const loaded = typeof records === 'object' ? records : null;
    const data = reviewData(book, loaded?.players ?? [], loaded?.matches ?? []);
    const { allMyMatches } = data;
    const count = allMyMatches ? allMyMatches.wins + allMyMatches.losses + allMyMatches.draws : 0;
    const about = count > 0 ? `노트 ${data.notes.length}개와 내 경기 ${count}건을 보고 정리했습니다.`
      : !loaded ? '경기 기록을 불러오지 못해 노트만 보고 정리했습니다.'
        : !book.name.trim() ? '내 이름이 비어 있어 노트만 보고 정리했습니다.'
          : `경기 기록에 '${book.name.trim()}' 선수가 없어 노트만 보고 정리했습니다.`;
    setError('');
    setReviewing(true);
    try {
      setReview({ text: await generateNoteReview(data), about });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setReviewing(false);
    }
  };

  return (
    <Dialog label="내 노트" onClose={close} className="bg-paper overflow-y-auto">
      <div className="max-w-md mx-auto px-4 pb-10">
        <div className="sticky top-0 z-10 -mx-4 px-4 h-14 bg-paper border-b border-line flex items-center justify-between">
          <h2 className="text-xl">내 노트</h2>
          <button onClick={close} className="h-11 px-4 -mr-4 rounded-lg text-ink-soft hover:bg-sunken">닫기</button>
        </div>

        <div className="pt-5 space-y-6">
          <p className="text-sm text-ink-soft">노트는 이 폰에만 저장됩니다. 구글 시트나 모임 기록에는 올라가지 않습니다.</p>

          <form ref={formRef} onSubmit={submit} className={card}>
            <h3 className="font-bold">{editing ? '노트 고치기' : '노트 쓰기'}</h3>
            <label className="block space-y-1">
              <span className="text-sm font-bold">날짜</span>
              <input type="date" required value={draft.day} onChange={e => edit({ day: e.target.value })} className={`${field} h-12`} />
            </label>
            {NOTE_FIELDS.map(([key, label]) => (
              <label key={key} className="block space-y-1">
                <span className="text-sm font-bold">{label}</span>
                <textarea rows={2} maxLength={1000} value={draft[key]} onChange={e => edit({ [key]: e.target.value })} className={`${field} py-2 block`} />
              </label>
            ))}
            <div className="flex gap-2">
              {editing && (
                <button type="button" onClick={() => { if (okToLeave()) startWith(emptyNote()); }} className="flex-1 h-12 rounded-xl border border-line-strong font-bold">취소</button>
              )}
              <button type="submit" disabled={!hasText(draft)} className="flex-1 h-12 rounded-xl bg-court text-white font-bold hover:bg-court-deep disabled:opacity-50">저장</button>
            </div>
          </form>

          {book.notes.length > 0 && (
            <section className={card}>
              <h3 className="font-bold">AI로 돌아보기</h3>
              <label className="block space-y-1">
                <span className="text-sm font-bold">내 이름</span>
                <input
                  value={book.name}
                  onChange={e => save({ ...book, name: e.target.value })}
                  list="note-player-names"
                  autoComplete="off"
                  className={`${field} h-12`}
                />
                <span className="block text-sm text-ink-mute">경기 기록에 있는 이름을 적으면 그날 승패와 함께 봅니다.</span>
              </label>
              <datalist id="note-player-names">
                {typeof records === 'object' && records.players.map(p => <option key={p.id} value={p.name} />)}
              </datalist>
              {askKey && !hasKey ? (
                <GeminiApiKeySettings compact onKeyUpdate={has => { setHasKey(has); if (has) setAskKey(false); }} />
              ) : (
                <button
                  onClick={startReview}
                  disabled={reviewing || records === 'LOADING'}
                  className="w-full h-12 rounded-xl bg-court text-white font-bold flex items-center justify-center gap-2 hover:bg-court-deep disabled:opacity-50"
                >
                  {reviewing || records === 'LOADING' ? <Loader2 size={18} className="animate-spin" /> : <Sparkles size={18} />}
                  {reviewing ? '정리하는 중' : records === 'LOADING' ? '경기 기록을 불러오는 중' : 'AI로 돌아보기'}
                </button>
              )}
              <p className="text-sm text-ink-mute">누르면 최근 노트 {MAX_REVIEW_NOTES}개까지와 내 경기 기록을 Google AI로 보냅니다.</p>
              {error && <p role="alert" className="text-danger font-medium">{error}</p>}
              {review && (
                <div role="status" className="border-t border-line pt-3 space-y-2">
                  <p className="text-sm text-ink-mute">{review.about}</p>
                  <p className="leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">{review.text}</p>
                </div>
              )}
            </section>
          )}

          {book.notes.length > 0 && (
            <section className="space-y-2">
              <h3 className="font-bold">지난 노트</h3>
              {book.notes.map(note => {
                const day = dayLabel(new Date(`${note.day}T12:00`).getTime());
                return (
                  <article key={note.id} className="bg-surface rounded-xl border border-line pl-4 pb-4">
                    <div className="flex items-center">
                      <h4 className="flex-1 font-bold">{day}</h4>
                      {canShareFiles() && (
                        <button onClick={() => send(noteFile({ ...book, notes: [note] }, note.day))} aria-label={`${day} 노트 보내기`} className="w-11 h-12 flex items-center justify-center text-ink-mute hover:text-ink"><Send size={16} /></button>
                      )}
                      <button onClick={() => openNote(note)} aria-label={`${day} 노트 고치기`} className="w-11 h-12 flex items-center justify-center text-ink-mute hover:text-ink"><Pencil size={16} /></button>
                      <button onClick={() => remove(note)} aria-label={`${day} 노트 지우기`} className="w-11 h-12 flex items-center justify-center text-ink-mute hover:text-danger"><Trash2 size={16} /></button>
                    </div>
                    <dl className="pr-4 space-y-2">
                      {NOTE_FIELDS.filter(([key]) => note[key].trim()).map(([key, label]) => (
                        <div key={key}>
                          <dt className="text-sm text-ink-mute">{label}</dt>
                          <dd className="whitespace-pre-wrap [overflow-wrap:anywhere]">{note[key]}</dd>
                        </div>
                      ))}
                    </dl>
                  </article>
                );
              })}
            </section>
          )}

          <section className={card}>
            <h3 className="font-bold">파일로 보관하기</h3>
            <p className="text-sm text-ink-soft">노트를 txt 파일로 저장합니다. 파일을 열어 읽을 수 있고, 폰을 바꾸거나 브라우저 데이터를 지웠을 때 여기로 다시 가져올 수 있습니다. 가져온 노트도 AI로 돌아보기에 함께 들어갑니다.</p>
            {book.notes.length > 0 && (
              <div className="flex gap-2">
                <button onClick={() => downloadFile(noteFile(book))} className="flex-1 h-12 rounded-xl border border-line-strong font-bold flex items-center justify-center gap-2 hover:border-court hover:text-court">
                  <Download size={16} /> 폰에 저장
                </button>
                {canShareFiles() && (
                  <button onClick={() => send(noteFile(book))} className="flex-1 h-12 rounded-xl border border-line-strong font-bold flex items-center justify-center gap-2 hover:border-court hover:text-court">
                    <Send size={16} /> 보내기
                  </button>
                )}
              </div>
            )}
            <label className="block text-sm font-bold text-ink-soft space-y-1">
              <span className="block">노트 파일 가져오기</span>
              <input
                type="file"
                multiple
                accept=".txt,.json,text/plain,application/json"
                onChange={async e => {
                  const input = e.currentTarget;
                  if (input.files?.length) await importFiles([...input.files]);
                  input.value = '';
                }}
                className="block w-full min-h-[44px] text-sm font-normal file:mr-3 file:h-11 file:px-4 file:rounded-lg file:border-0 file:bg-court-tint file:text-court file:font-bold"
              />
            </label>
          </section>
        </div>
      </div>
    </Dialog>
  );
};
