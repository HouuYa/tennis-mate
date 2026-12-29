import type { SupabaseClient } from '@supabase/supabase-js';

// 표마다 순서를 정할 열. 순서가 없으면 나눠 받을 때 빠지거나 겹칠 수 있다.
const TABLES = {
    players: ['id'],
    sessions: ['id'],
    session_players: ['session_id', 'player_id'],
    matches: ['id']
};
const PAGE = 1000; // Supabase가 한 번에 주는 최대 행 수

/** 공용 기록 전체를 읽어 백업 글로 만든다. 하나라도 읽지 못하면 오류를 던진다. */
export const createAdminBackup = async (db: SupabaseClient): Promise<string> => {
    const readAll = async ([table, order]: [string, string[]]) => {
        const rows: unknown[] = [];
        for (;;) {
            const query = order.reduce((q, column) => q.order(column), db.from(table).select('*'));
            const { data, error } = await query.range(rows.length, rows.length + PAGE - 1);
            if (error) throw new Error(`${table}: ${error.message}`);
            rows.push(...data);
            if (data.length < PAGE) return [table, rows];
        }
    };
    const tables = Object.fromEntries(await Promise.all(Object.entries(TABLES).map(readAll)));
    return JSON.stringify({ createdAt: new Date().toISOString(), ...tables }, null, 1);
};
