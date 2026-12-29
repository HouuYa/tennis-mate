import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Match, Player } from '../types';
import { mergeNotebooks, Note, NOTES_KEY, parseNotebook, parseNoteFile, putNote, readNotebook, reviewData, toNoteText, writeNotebook } from './notes';

const note = (id: string, day: string, bad = ''): Note => ({ id, day, good: '', bad, next: '' });
const player = (id: string, name: string): Player => ({
    id, name, active: true, stats: { matchesPlayed: 0, wins: 0, losses: 0, draws: 0, gamesWon: 0, gamesLost: 0, restCount: 0 }
});
const players = [player('a', '김민수'), player('b', '이영희'), player('c', '박지성'), player('d', '최동원'), player('e', '한선수')];
const match = (id: string, day: string, a: string, b: string, scoreA: number, scoreB: number, over: Partial<Match> = {}): Match => ({
    id, timestamp: new Date(`${day}T10:00`).getTime(), courtNumber: 1, scoreA, scoreB, isFinished: true,
    teamA: { player1Id: a[0], player2Id: a[1] }, teamB: { player1Id: b[0], player2Id: b[1] }, ...over
});
let store: Record<string, string>;

beforeEach(() => {
    store = {};
    vi.stubGlobal('localStorage', { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v; } });
});

describe('personal notes', () => {
    it('starts empty and reads back what was saved, newest day first', () => {
        expect(readNotebook()).toEqual({ name: '', notes: [] });
        writeNotebook(putNote(putNote({ name: '김민수', notes: [] }, note('1', '2026-12-20')), note('2', '2026-12-10')));
        expect(readNotebook().notes.map(n => n.id)).toEqual(['1', '2']);
        expect(Object.keys(store)).toEqual([NOTES_KEY]);
    });

    it('replaces an edited note instead of adding a second one', () => {
        const book = { name: '', notes: [note('1', '2026-12-20', '서브')] };
        expect(putNote(book, note('1', '2026-12-21', '리턴')).notes).toEqual([note('1', '2026-12-21', '리턴')]);
    });

    it('refuses files that are not notes', () => {
        ['', '{', 'null', '{"players":[]}', '{"notes":[{"id":"1"}]}', '{"notes":[null]}'].forEach(text => expect(parseNotebook(text)).toBeNull());
    });

    it('adds imported notes and keeps the version on this phone', () => {
        const merged = mergeNotebooks({ name: '', notes: [note('1', '2026-12-20', '여기')] }, { name: '김민수', notes: [note('1', '2026-12-20', '파일'), note('2', '2026-12-25')] });
        expect(merged).toEqual({ name: '김민수', notes: [note('2', '2026-12-25'), note('1', '2026-12-20', '여기')] });
    });
});

describe('note files', () => {
    const book = {
        name: '김민수',
        notes: [
            { id: '1', day: '2026-12-20', good: '첫 서브\n\n아쉬운 점\n[2026-01-01]', bad: '리턴', next: '' },
            { id: '2', day: '2026-12-13', good: '', bad: '', next: '이름: 발리\n  깊게' }
        ]
    };
    const withoutIds = (b: ReturnType<typeof parseNoteFile>) => b && { ...b, notes: b.notes.map(({ id, ...n }) => n) };

    it('is plain text people can read', () => {
        expect(toNoteText({ name: '김민수', notes: [note('1', '2026-12-20', '리턴')] })).toBe('테니스 내 노트\n이름: 김민수\n\n[2026-12-20]\n아쉬운 점\n  리턴\n');
    });

    it('reads its own file back, even when a note looks like a heading or the file went through Windows', () => {
        [toNoteText(book), '\uFEFF' + toNoteText(book).replace(/\n/g, '\r\n')].forEach(text => expect(withoutIds(parseNoteFile(text))).toEqual(withoutIds(book)));
    });

    it('adds nothing when the same file is brought in again', () => {
        expect(mergeNotebooks(book, parseNoteFile(toNoteText(book))!).notes).toEqual(book.notes);
    });

    it('still reads the first JSON files and refuses other text', () => {
        expect(parseNoteFile(JSON.stringify(book))).toEqual(book);
        ['', '아무 글', '{"players":[]}', '[2026-12-20]\n'].forEach(text => expect(parseNoteFile(text)).toBeNull());
    });
});

describe('what the AI gets', () => {
    const matches = [
        match('1', '2026-12-20', 'ab', 'cd', 6, 2),
        match('2', '2026-12-20', 'cd', 'ba', 6, 4), // 내가 둘째 팀
        match('3', '2026-12-20', 'be', 'cd', 6, 0), // 내 경기가 아님
        match('4', '2026-12-13', 'ac', 'bd', 5, 5),
        match('5', '2026-12-20', 'ab', 'cd', 1, 0, { isFinished: false })
    ];

    it('counts results from my side, only for my finished matches', () => {
        const data = reviewData({ name: ' 김민수 ', notes: [note('n', '2026-12-20', '리턴'), note('o', '2026-12-01')] }, players, matches);
        expect(data.allMyMatches).toEqual({ wins: 1, losses: 1, draws: 1 });
        expect(data.notes[0]).toMatchObject({
            bad: '리턴', record: { wins: 1, losses: 1, draws: 0 },
            matches: [{ partner: '이영희', opponents: ['박지성', '최동원'], score: '6:2', result: 'win' }, { partner: '이영희', score: '4:6', result: 'loss' }]
        });
        expect(data.notes[1]).toMatchObject({ record: null, matches: [] });
    });

    it('sends notes without matches when the name is empty or unknown', () => {
        ['', '없는 사람'].forEach(name => {
            const data = reviewData({ name, notes: [note('n', '2026-12-20')] }, players, matches);
            expect(data.allMyMatches).toBeNull();
            expect(data.notes[0].matches).toEqual([]);
        });
    });
});
