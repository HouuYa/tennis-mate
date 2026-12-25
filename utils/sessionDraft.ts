import { AppState, Match, Player } from '../types';

/**
 * Cloud/Sheets 모드의 진행 중 기록을 이 폰(localStorage)에 임시 보관합니다.
 * 서버 저장은 세션 종료 시 한꺼번에 하므로, 그 전에 새로고침해도 기록이 남아 있어야 합니다.
 */
export interface SessionDraft extends AppState {
    saved: Record<string, string>; // 서버에 저장된 경기 id -> 저장 당시 점수
    location: string;
    date: string;
}

const CLOUD_PREFIX = 'tennis-mate-draft-CLOUD-';
export const SHEETS_DRAFT_KEY = 'tennis-mate-draft-GOOGLE_SHEETS';
export const cloudDraftKey = (sessionId: string) => CLOUD_PREFIX + sessionId;

const scoreOf = (m: Match) => `${m.scoreA}-${m.scoreB}`;

export const markSaved = (matches: Match[]): Record<string, string> =>
    Object.fromEntries(matches.map(m => [m.id, scoreOf(m)]));

export const getUnsavedMatches = (matches: Match[], saved: Record<string, string>, appendOnly = false): Match[] =>
    // appendOnly: 구글 시트는 행을 추가만 하므로 이미 보낸 경기를 다시 보내면 중복됩니다.
    matches.filter(m => m.isFinished && (appendOnly ? !(m.id in saved) : saved[m.id] !== scoreOf(m)));

export const readDraft = (key: string): SessionDraft | null => {
    try {
        const draft = JSON.parse(localStorage.getItem(key) || 'null');
        return draft && Array.isArray(draft.players) && Array.isArray(draft.matches) && draft.saved ? draft : null;
    } catch (e) {
        console.error('Failed to read session draft', e);
        return null;
    }
};

/** 저장했으면 true */
export const writeDraft = (key: string, draft: SessionDraft): boolean => {
    try {
        localStorage.setItem(key, JSON.stringify(draft));
        return true;
    } catch (e) {
        console.error('Failed to write session draft', e);
        return false;
    }
};

/** 저장이 끝난 Cloud 임시 기록만 지웁니다. 저장 안 된 경기가 있으면 남겨 둡니다. */
export const pruneCloudDrafts = () => {
    Object.keys(localStorage).filter(k => k.startsWith(CLOUD_PREFIX)).forEach(key => {
        const draft = readDraft(key);
        if (draft && getUnsavedMatches(draft.matches, draft.saved).length === 0) localStorage.removeItem(key);
    });
};

/** 서버 기록에 이 폰의 저장 안 된 경기(대기 중 포함)를 얹습니다. */
export const mergeDraft = (server: AppState, draft: SessionDraft): AppState => {
    const unsavedIds = new Set(getUnsavedMatches(draft.matches, draft.saved).map(m => m.id));
    const local = draft.matches.filter(m => !m.isFinished || unsavedIds.has(m.id));
    const localIds = new Set(local.map(m => m.id));

    const serverPlayers = new Map(server.players.map(p => [p.id, p]));
    const known = draft.players.map((p): Player => ({ ...p, name: serverPlayers.get(p.id)?.name ?? p.name }));
    const knownIds = new Set(known.map(p => p.id));

    return {
        players: [...known, ...server.players.filter(p => !knownIds.has(p.id))],
        matches: [...server.matches.filter(m => !localIds.has(m.id)), ...local].sort((a, b) => a.timestamp - b.timestamp),
        feed: draft.feed || []
    };
};
