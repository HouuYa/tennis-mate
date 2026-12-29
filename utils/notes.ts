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

export const NOTE_FIELDS = [['good', '잘된 점'], ['bad', '아쉬운 점'], ['next', '다음에 해 볼 것']] as const;

const latestFirst = (notes: Note[]) => [...notes].sort((a, b) => b.day.localeCompare(a.day));

const isNote = (n: Partial<Note> | null): n is Note =>
    !!n && [n.id, n.good, n.bad, n.next].every(v => typeof v === 'string') && /^\d{4}-\d\d-\d\d$/.test(n.day ?? '');

/** 사람이 읽을 수 있고 앱이 다시 가져올 수 있는 txt. 적은 글은 두 칸 들여 써서 제목 줄과 구분한다 */
export const toNoteText = (book: Notebook): string => [
    '테니스 내 노트',
    ...(book.name.trim() ? [`이름: ${book.name.trim()}`] : []),
    ...book.notes.flatMap(note => [
        '', `[${note.day}]`,
        ...NOTE_FIELDS.filter(([key]) => note[key].trim()).flatMap(([key, label]) => [label, ...note[key].trim().split(/\r?\n/).map(line => `  ${line}`)])
    ])
].join('\n') + '\n';

/** toNoteText로 만든 글을 읽는다. 노트가 하나도 없으면 null */
const parseNoteText = (text: string): Notebook | null => {
    const book: Notebook = { name: '', notes: [] };
    let note: Note | undefined;
    let key: typeof NOTE_FIELDS[number][0] | undefined;
    text.replace(/^\uFEFF/, '').split(/\r?\n/).forEach(line => {
        const day = line.match(/^\[(\d{4}-\d\d-\d\d)\]\s*$/)?.[1];
        const field = NOTE_FIELDS.find(([, label]) => label === line.trimEnd());
        if (day) {
            note = { id: crypto.randomUUID(), day, good: '', bad: '', next: '' };
            key = undefined;
            book.notes.push(note);
        } else if (!note) {
            book.name = line.match(/^이름: (.*)$/)?.[1].trim() ?? book.name;
        } else if (field) {
            key = field[0];
        } else if (key) {
            note[key] += `${line.replace(/^ {2}/, '')}\n`;
        }
    });
    book.notes.forEach(n => NOTE_FIELDS.forEach(([k]) => { n[k] = n[k].trim(); }));
    const notes = book.notes.filter(n => NOTE_FIELDS.some(([k]) => n[k]));
    return notes.length ? { ...book, notes: latestFirst(notes) } : null;
};

/** 가져올 파일: 지금의 txt와 처음에 쓰던 JSON */
export const parseNoteFile = (text: string): Notebook | null => parseNotebook(text) ?? parseNoteText(text);

/** 이 폰에 저장된 JSON. 형식이 다르면 null */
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

/** 가져온 노트를 더한다. 이미 있는 노트는 건너뛴다. txt에는 id가 없어서 날짜와 내용으로도 비교한다 */
export const mergeNotebooks = (mine: Notebook, other: Notebook): Notebook => {
    const content = (n: Note) => JSON.stringify([n.day, ...NOTE_FIELDS.map(([key]) => n[key].trim().replace(/\r\n/g, '\n'))]);
    const known = new Set(mine.notes.flatMap(n => [n.id, content(n)]));
    return { name: mine.name || other.name, notes: latestFirst([...mine.notes, ...other.notes.filter(n => !known.has(n.id) && !known.has(content(n)))]) };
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
