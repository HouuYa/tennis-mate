import { Match, Player } from '../types';
import { dayKey, shortPlace } from './records';

/** 개인 노트를 두는 곳. 저장 방식과 상관없이 이 폰에만 있고 시트나 공용 기록으로 보내지 않는다 */
export const NOTES_KEY = 'tennis-mate-notes-v1';

/** AI에 한 번에 보내는 노트 수 */
export const MAX_REVIEW_NOTES = 30;

export interface Note {
    id: string;
    day: string; // YYYY-MM-DD
    good: string;
    bad: string;
    next: string;
}

export interface Notebook {
    name: string; // 경기 기록에서 내 경기를 찾을 때 쓰는 이름
    notes: Note[];
}

const latestFirst = (notes: Note[]) => [...notes].sort((a, b) => b.day.localeCompare(a.day));

const isNote = (n: Partial<Note> | null): n is Note =>
    !!n && [n.id, n.good, n.bad, n.next].every(v => typeof v === 'string') && /^\d{4}-\d\d-\d\d$/.test(n.day ?? '');

/** 노트 파일의 내용. 형식이 다르면 null */
export const parseNotebook = (text: string): Notebook | null => {
    try {
        const data = JSON.parse(text);
        if (!Array.isArray(data?.notes) || !data.notes.every(isNote)) return null;
        return { name: typeof data.name === 'string' ? data.name : '', notes: latestFirst(data.notes) };
    } catch {
        return null;
    }
};

export const readNotebook = (): Notebook => parseNotebook(localStorage.getItem(NOTES_KEY) ?? '') ?? { name: '', notes: [] };

export const writeNotebook = (book: Notebook) => localStorage.setItem(NOTES_KEY, JSON.stringify(book));

export const putNote = (book: Notebook, note: Note): Notebook =>
    ({ ...book, notes: latestFirst([note, ...book.notes.filter(n => n.id !== note.id)]) });

/** 가져온 노트를 더한다. 같은 노트가 양쪽에 있으면 이 폰의 것을 남긴다 */
export const mergeNotebooks = (mine: Notebook, other: Notebook): Notebook => {
    const ids = new Set(mine.notes.map(n => n.id));
    return { name: mine.name || other.name, notes: latestFirst([...mine.notes, ...other.notes.filter(n => !ids.has(n.id))]) };
};

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** AI에 보낼 내용: 최근 노트와 그날 내 경기. 승패는 AI가 세지 않도록 여기서 센다 */
export const reviewData = (book: Notebook, players: Player[], matches: Match[]) => {
    const nameOf = (id: string) => players.find(p => p.id === id)?.name ?? '알 수 없음';
    const mine = new Set(book.name.trim() ? players.filter(p => sameName(p.name, book.name)).map(p => p.id) : []);
    const played = matches.filter(m => m.isFinished).flatMap(m => {
        const inTeam = (t: Match['teamA']) => mine.has(t.player1Id) || mine.has(t.player2Id);
        if (!inTeam(m.teamA) && !inTeam(m.teamB)) return [];
        const [us, them, my, their] = inTeam(m.teamA) ? [m.teamA, m.teamB, m.scoreA, m.scoreB] : [m.teamB, m.teamA, m.scoreB, m.scoreA];
        return [{
            day: dayKey(m.timestamp),
            partner: nameOf(mine.has(us.player1Id) ? us.player2Id : us.player1Id),
            opponents: [nameOf(them.player1Id), nameOf(them.player2Id)],
            score: `${my}:${their}`,
            result: my > their ? 'win' : my < their ? 'loss' : 'draw',
            place: shortPlace(m.location)
        }];
    });
    const tally = (list: typeof played) => ({
        wins: list.filter(m => m.result === 'win').length,
        losses: list.filter(m => m.result === 'loss').length,
        draws: list.filter(m => m.result === 'draw').length
    });
    return {
        allMyMatches: played.length ? tally(played) : null,
        notes: book.notes.slice(0, MAX_REVIEW_NOTES).map(({ day, good, bad, next }) => {
            const today = played.filter(m => m.day === day);
            return {
                day, good, bad, next,
                record: today.length ? tally(today) : null,
                matches: today.map(({ day: _day, ...m }) => m)
            };
        })
    };
};
