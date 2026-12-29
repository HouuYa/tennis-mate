import { DataService } from './DataService';
import { AppState, Player, Match, FeedMessage, SessionSummary } from '../types';
import { supabase } from './supabaseClient';
import { recalculatePlayerStats } from '../utils/statsUtils';

// Helper function for DRY error handling
async function executeSupabaseQuery<T extends { data: any; error: any }>(
    queryPromise: Promise<T> | T,
    errorMessage: string
): Promise<T['data']> {
    const result = await queryPromise;
    if (result.error) {
        console.error(errorMessage, result.error);
        throw result.error;
    }
    return result.data;
}

export class SupabaseDataService implements DataService {
    type: 'CLOUD' = 'CLOUD';
    private currentSessionId: string | null = null;
    private static SESSION_STORAGE_KEY = 'tennis-mate-current-session-id';

    constructor() {
        // Restore session ID from localStorage if available
        try {
            const savedSessionId = localStorage.getItem(SupabaseDataService.SESSION_STORAGE_KEY);
            if (savedSessionId) {
                this.currentSessionId = savedSessionId;
            }
        } catch (error) {
            console.warn('Failed to restore session ID from localStorage:', error);
        }
    }

    private setCurrentSessionId(sessionId: string) {
        this.currentSessionId = sessionId;
        try {
            localStorage.setItem(SupabaseDataService.SESSION_STORAGE_KEY, sessionId);
        } catch (error) {
            console.warn('Failed to save session ID to localStorage:', error);
        }
    }

    private clearCurrentSessionId() {
        this.currentSessionId = null;
        try {
            localStorage.removeItem(SupabaseDataService.SESSION_STORAGE_KEY);
        } catch (error) {
            console.warn('Failed to clear session ID from localStorage:', error);
        }
    }

    getCurrentSessionId(): string | null {
        return this.currentSessionId;
    }

    async listSessions(): Promise<SessionSummary[]> {
        const data = await executeSupabaseQuery(
            supabase
                .from('sessions')
                .select('id, played_at, location, status')
                .order('played_at', { ascending: false }),
            'Failed to list sessions:'
        );

        return data.map((s: any) => ({
            id: s.id,
            playedAt: new Date(s.played_at).getTime(),
            location: s.location,
            status: s.status
        }));
    }

    async createSession(location?: string, playedAt?: string): Promise<string> {
        const sessionData: { location?: string; status: string; played_at?: string } = {
            location,
            status: 'active'
        };

        // If playedAt is provided, use it; otherwise Supabase will use default now()
        if (playedAt) {
            sessionData.played_at = new Date(playedAt).toISOString();
        }

        const data = await executeSupabaseQuery(
            supabase
                .from('sessions')
                .insert(sessionData)
                .select('id')
                .single(),
            'Failed to create session:'
        );

        this.setCurrentSessionId(data.id);
        return data.id;
    }

    async getAllPlayers(): Promise<Player[]> {
        const data = await executeSupabaseQuery(
            supabase.from('players').select('*').order('name'),
            'Failed to get all players:'
        );

        return data.map((p: any) => ({
            id: p.id,
            name: p.name,
            active: false,
            stats: { matchesPlayed: 0, wins: 0, losses: 0, draws: 0, gamesWon: 0, gamesLost: 0, restCount: 0 }
        }));
    }

    async loadSession(sessionId?: string): Promise<AppState | null> {
        if (!sessionId) return null; // Or logic to find active session?

        // Fetch players for this session
        // This is tricky because players are in session_players or active match participants.
        // For now, let's assuming we just load the session data. 
        // But wait, our 'sessions' table only has meta data.
        // 'session_players' has the roster.

        const [playersData, matchesData] = await Promise.all([
            executeSupabaseQuery(
                supabase.from('session_players')
                    .select('*, players(*)')
                    .eq('session_id', sessionId),
                'Failed to load session players:'
            ),
            executeSupabaseQuery(
                supabase.from('matches')
                    .select('*')
                    .eq('session_id', sessionId)
                    .order('played_at', { ascending: true }),
                'Failed to load session matches:'
            )
        ]);

        // Match participants can be missing from the roster; without them names and stats are lost
        const rosterIds = new Set(playersData.map((item: any) => item.player_id));
        const missingIds = [...new Set<string>(matchesData.flatMap((m: any) =>
            [m.team_a?.player1Id, m.team_a?.player2Id, m.team_b?.player1Id, m.team_b?.player2Id]
        ))].filter(id => id && !rosterIds.has(id));
        const missingPlayers = missingIds.length === 0 ? [] : await executeSupabaseQuery(
            supabase.from('players').select('*').in('id', missingIds),
            'Failed to load match players:'
        );

        // Remember the session only after it actually loaded
        this.setCurrentSessionId(sessionId);

        // Taken off the list: with a match they left early, without one they are not part of this meeting
        const goneIds = new Set(playersData.filter((item: any) => item.active === false).map((item: any) => item.player_id));
        const playedIds = new Set(matchesData.flatMap((m: any) =>
            [m.team_a?.player1Id, m.team_a?.player2Id, m.team_b?.player1Id, m.team_b?.player2Id]
        ));
        const roster = playersData.map((item: any) => item.players).filter((p: any) => !goneIds.has(p.id) || playedIds.has(p.id));

        // Transform Players
        const players: Player[] = [...roster, ...missingPlayers].map((p: any) => ({
            id: p.id,
            name: p.name,
            active: !goneIds.has(p.id),
            stats: { // We need to calculate stats from matches or store them?
                // Ideally prompt app to recalculate stats from matches history
                matchesPlayed: 0, wins: 0, losses: 0, draws: 0,
                gamesWon: 0, gamesLost: 0, restCount: 0
            }
        }));

        // Transform Matches
        // team_a and team_b are JSONB objects: { player1Id, player2Id }
        const matches: Match[] = matchesData.map((m: any) => ({
            id: m.id,
            timestamp: m.played_at ? new Date(m.played_at).getTime() : Date.now(),
            teamA: m.team_a ? {
                player1Id: m.team_a.player1Id || '',
                player2Id: m.team_a.player2Id || ''
            } : { player1Id: '', player2Id: '' },
            teamB: m.team_b ? {
                player1Id: m.team_b.player1Id || '',
                player2Id: m.team_b.player2Id || ''
            } : { player1Id: '', player2Id: '' },
            scoreA: Number(m.score_a) || 0,
            scoreB: Number(m.score_b) || 0,
            isFinished: Boolean(m.is_finished),
            courtNumber: m.court_number,
            endTime: m.end_time ? new Date(m.end_time).getTime() : undefined
        }));

        // Replay matches to calculate stats
        const playersWithStats = recalculatePlayerStats(players, matches);

        return {
            players: playersWithStats,
            matches,
            feed: [] // Feeds are not yet persisted in DB plan, maybe add later
        };
    }

    // AppContext usually saves the WHOLE state.
    // In Cloud Mode, we shouldn't overwrite everything blindly.
    // We should rely on granular updates.
    async saveState(state: AppState): Promise<void> {
        // No-op for Cloud, rely on specific actions.
        // Or warn if used?
        console.warn("SupabaseDataService.saveState is not implemented (use granular updates)");
    }

    // Granular updates
    async addPlayer(player: Player): Promise<void> {
        if (!this.currentSessionId) throw new Error("No active session");

        // 1. Ensure player exists in master 'players' table. An existing row stays as it is: names are changed by the admin only
        await executeSupabaseQuery(
            supabase.from('players').upsert({ id: player.id, name: player.name }, { onConflict: 'id', ignoreDuplicates: true }),
            'Failed to upsert player:'
        );

        // 2. Add to session_players
        await this.setPlayerActive(player.id, true);
    }

    /** Who is here: false for a player who left or was taken off the list */
    async setPlayerActive(playerId: string, active: boolean): Promise<void> {
        await executeSupabaseQuery(
            supabase.from('session_players').upsert(
                { session_id: this.currentSessionId, player_id: playerId, active },
                { onConflict: 'session_id,player_id' }
            ),
            'Failed to update the lineup:'
        );
    }

    async saveMatch(match: Match): Promise<void> {
        if (!this.currentSessionId) throw new Error("No active session");

        const payload = {
            id: match.id,
            session_id: this.currentSessionId,
            played_at: new Date(match.timestamp).toISOString(),
            // Store as JSONB objects (not arrays) to match DB schema
            team_a: { player1Id: match.teamA.player1Id, player2Id: match.teamA.player2Id },
            team_b: { player1Id: match.teamB.player1Id, player2Id: match.teamB.player2Id },
            score_a: match.scoreA,
            score_b: match.scoreB,
            is_finished: match.isFinished,
            court_number: match.courtNumber,
            end_time: match.endTime ? new Date(match.endTime).toISOString() : null
        };

        await executeSupabaseQuery(
            supabase.from('matches').upsert(payload),
            'Failed to save match:'
        );
    }

    // Every finished match, dated by its session, plus every registered player
    async getAllRecords(): Promise<{ players: Player[]; matches: Match[] }> {
        const PAGE = 1000; // Supabase returns at most 1000 rows per request
        const rows: any[] = [];
        for (let page: any[] = [], from = 0; from === 0 || page.length === PAGE; from += PAGE) {
            page = await executeSupabaseQuery(
                supabase.from('matches')
                    .select('*, sessions(played_at, location)')
                    .eq('is_finished', true)
                    .order('id')
                    .range(from, from + PAGE - 1),
                'Failed to load all matches:'
            );
            rows.push(...page);
        }
        const matches: Match[] = rows.map((m: any) => ({
            id: m.id,
            timestamp: new Date(m.sessions?.played_at ?? m.played_at).getTime(),
            teamA: m.team_a,
            teamB: m.team_b,
            scoreA: Number(m.score_a) || 0,
            scoreB: Number(m.score_b) || 0,
            isFinished: true,
            courtNumber: m.court_number,
            endTime: new Date(m.end_time ?? m.played_at).getTime(),
            location: m.sessions?.location ?? undefined
        }));
        return { players: await this.getAllPlayers(), matches };
    }

    async getPlayerMatches(playerId: string): Promise<Match[]> {
        // Validate playerId as a UUID to prevent query injection
        const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
        if (!uuidRegex.test(playerId)) {
            console.warn('Invalid playerId format (expected UUID):', playerId);
            return [];
        }

        const data = await executeSupabaseQuery(
            supabase.from('matches')
                .select('*')
                .or(`team_a->>player1Id.eq.${playerId},team_a->>player2Id.eq.${playerId},team_b->>player1Id.eq.${playerId},team_b->>player2Id.eq.${playerId}`)
                .order('played_at', { ascending: false }),
            'Failed to fetch player all-time matches:'
        );

        return data.map((m: any) => ({
            id: m.id,
            timestamp: m.played_at ? new Date(m.played_at).getTime() : Date.now(),
            teamA: m.team_a ? {
                player1Id: m.team_a.player1Id || '',
                player2Id: m.team_a.player2Id || ''
            } : { player1Id: '', player2Id: '' },
            teamB: m.team_b ? {
                player1Id: m.team_b.player1Id || '',
                player2Id: m.team_b.player2Id || ''
            } : { player1Id: '', player2Id: '' },
            scoreA: Number(m.score_a) || 0,
            scoreB: Number(m.score_b) || 0,
            isFinished: Boolean(m.is_finished),
            courtNumber: m.court_number,
            endTime: m.end_time ? new Date(m.end_time).getTime() : undefined
        }));
    }
}
