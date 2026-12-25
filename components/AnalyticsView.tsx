import React, { useState, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { BarChart3, Users, Swords, Trophy, Activity } from 'lucide-react';
import { Player, Match } from '../types';
import { Dialog } from './Dialog';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';

// Simple error boundary to prevent chart crashes from blanking the whole page
class ChartErrorBoundary extends React.Component<
    { children: React.ReactNode },
    { hasError: boolean }
> {
    state = { hasError: false };
    static getDerivedStateFromError() { return { hasError: true }; }
    componentDidCatch(error: Error) { console.error('[Analytics Chart Error]', error); }
    render() {
        if (this.state.hasError) {
            return <div className="text-center text-ink-mute py-4 text-sm">차트를 표시할 수 없습니다</div>;
        }
        return this.props.children;
    }
}

interface AnalyticsViewProps {
    onClose: () => void;
    /** 순위표에서 누른 선수 */
    initialPlayerId?: string;
    /** 모임과 상관없이 전체 기간으로 시작 */
    allTime?: boolean;
}

export const AnalyticsView = ({ onClose, initialPlayerId = '', allTime = false }: AnalyticsViewProps) => {
    const { players, matches, mode, getPlayerAllTimeMatches, getAllPlayers, getAllRecords } = useApp();
    const [myId, setMyId] = useState<string>(initialPlayerId);
    const [rivalId, setRivalId] = useState<string>('');
    const [dataSource, setDataSource] = useState<'SESSION' | 'ALL_TIME'>(
        () => allTime || !matches.some(m => m.isFinished) ? 'ALL_TIME' : 'SESSION'
    );
    const [allTimeMatches, setAllTimeMatches] = useState<Match[]>([]);
    const [allTimePlayers, setAllTimePlayers] = useState<Player[]>([]);
    const [isLoadingAllTime, setIsLoadingAllTime] = useState(false);
    const [loadFailed, setLoadFailed] = useState(false);
    const [retryCount, setRetryCount] = useState(0);

    // Use refs to hold latest function references (they're not useCallback-wrapped in AppContext)
    const getPlayerAllTimeMatchesRef = React.useRef(getPlayerAllTimeMatches);
    getPlayerAllTimeMatchesRef.current = getPlayerAllTimeMatches;
    const getAllPlayersRef = React.useRef(getAllPlayers);
    getAllPlayersRef.current = getAllPlayers;
    const getAllRecordsRef = React.useRef(getAllRecords);
    getAllRecordsRef.current = getAllRecords;
    const allTimePlayersFetchedRef = React.useRef(false);

    // Fetch All-Time data when myId and dataSource changes (with cleanup to prevent stale updates)
    React.useEffect(() => {
        if (dataSource === 'ALL_TIME' && myId && mode === 'CLOUD') {
            let cancelled = false;
            const fetchData = async () => {
                setIsLoadingAllTime(true);
                setLoadFailed(false);
                try {
                    const promises: Promise<any>[] = [getPlayerAllTimeMatchesRef.current(myId)];
                    if (!allTimePlayersFetchedRef.current) {
                        promises.push(getAllPlayersRef.current());
                    }

                    const [fetchedMatches, fetchedPlayers] = await Promise.all(promises);

                    if (cancelled) return;
                    setAllTimeMatches(fetchedMatches || []);
                    if (fetchedPlayers) {
                        setAllTimePlayers(fetchedPlayers);
                        allTimePlayersFetchedRef.current = true;
                    }
                } catch (error) {
                    if (cancelled) return;
                    console.error("[Analytics] Failed to fetch all-time data", error);
                    // Never show the previous player's matches as this player's record
                    setAllTimeMatches([]);
                    setLoadFailed(true);
                } finally {
                    if (!cancelled) {
                        setIsLoadingAllTime(false);
                    }
                }
            };
            fetchData();
            return () => { cancelled = true; };
        } else if (mode === 'CLOUD' || dataSource !== 'ALL_TIME') {
            // Reset loading flag when switching away from ALL_TIME
            setIsLoadingAllTime(false);
        }
    }, [dataSource, myId, mode, retryCount]);

    // This phone and Google Sheets hand over every record at once
    React.useEffect(() => {
        if (dataSource !== 'ALL_TIME' || mode === 'CLOUD') return;
        let cancelled = false;
        setIsLoadingAllTime(true);
        setLoadFailed(false);
        getAllRecordsRef.current()
            .then(records => {
                if (cancelled) return;
                setAllTimeMatches(records.matches);
                setAllTimePlayers(records.players);
            })
            .catch(error => {
                console.error('[Analytics] Failed to load records', error);
                if (!cancelled) setLoadFailed(true);
            })
            .finally(() => { if (!cancelled) setIsLoadingAllTime(false); });
        return () => { cancelled = true; };
    }, [dataSource, mode, retryCount]);

    // Initial load for all players if ALL_TIME is selected but no myId yet
    React.useEffect(() => {
        if (dataSource === 'ALL_TIME' && mode === 'CLOUD' && !allTimePlayersFetchedRef.current) {
            let cancelled = false;
            setLoadFailed(false);
            getAllPlayersRef.current().then(p => {
                if (!cancelled) {
                    setAllTimePlayers(p);
                    allTimePlayersFetchedRef.current = true;
                }
            }).catch(error => {
                console.error(error);
                if (!cancelled) setLoadFailed(true);
            });
            return () => { cancelled = true; };
        }
    }, [dataSource, mode, retryCount]);

    // Lock body scroll while this overlay is open (prevents the HTML page scroll from
    // pushing the fixed overlay out of the viewport when Stats page content > viewport height)
    React.useEffect(() => {
        document.body.style.overflow = 'hidden';
        document.documentElement.style.overflow = 'hidden';
        return () => {
            document.body.style.overflow = '';
            document.documentElement.style.overflow = '';
        };
    }, []);

    // Separate memos for session vs all-time to prevent cross-contamination of dependencies.
    // When in ALL_TIME mode, changes to session `matches` should NOT trigger recalculation.
    const sessionRecentMatches = useMemo(() => {
        return [...matches]
            .filter(m => m.isFinished && m.teamA && m.teamB)
            .sort((a, b) => b.timestamp - a.timestamp)
            .slice(0, 100);
    }, [matches]);

    const allTimeRecentMatches = useMemo(() => {
        // Results of today's session that are not saved yet belong to the all-time record too
        const onServer = new Set(allTimeMatches.map(m => m.id));
        return [...allTimeMatches, ...(mode === 'CLOUD' ? matches.filter(m => !onServer.has(m.id)) : [])]
            .filter(m => m.isFinished && m.teamA && m.teamB)
            .sort((a, b) => b.timestamp - a.timestamp)
            .slice(0, 1000);
    }, [allTimeMatches, matches, mode]);

    const recentMatches = dataSource === 'ALL_TIME' ? allTimeRecentMatches : sessionRecentMatches;

    const activePlayers = useMemo(() => {
        const sourcePlayers = (dataSource === 'ALL_TIME' && allTimePlayers.length > 0 ? allTimePlayers : players) as Player[];

        // Unique players involved in recent matches + current roster
        const ids = new Set(sourcePlayers.map(p => p.id));
        recentMatches.forEach(m => {
            if (!m.teamA || !m.teamB) return; // Defensive check
            ids.add(m.teamA.player1Id);
            ids.add(m.teamA.player2Id);
            ids.add(m.teamB.player1Id);
            ids.add(m.teamB.player2Id);
        });
        // Create lookup
        const lookup = new Map(sourcePlayers.map(p => [p.id, p]));
        const resolved = Array.from(ids).map((id) => lookup.get(id) ?? { id, name: '알 수 없음', active: false, stats: {} as any });
        return resolved.filter((p): p is Player => Boolean(p && p.id));
    }, [players, allTimePlayers, recentMatches, dataSource]);

    // Derived Stats
    const myStats = useMemo(() => {
        if (!myId) return null;

        let wins = 0;
        let draws = 0;
        let played = 0;
        const partners = new Map<string, { wins: number, draws: number, played: number }>();
        const rivals = new Map<string, { wins: number, draws: number, played: number }>();

        recentMatches.forEach(m => {
            const teamA = [m.teamA.player1Id, m.teamA.player2Id];
            const teamB = [m.teamB.player1Id, m.teamB.player2Id];

            const inTeamA = teamA.includes(myId);
            const inTeamB = teamB.includes(myId);

            if (!inTeamA && !inTeamB) return;

            played++;

            const isDraw = m.scoreA === m.scoreB;
            const wonA = m.scoreA > m.scoreB;
            const wonB = m.scoreB > m.scoreA;
            const iWon = (inTeamA && wonA) || (inTeamB && wonB);

            if (iWon) wins++;
            else if (isDraw) draws++;

            // Partner logic
            const myPartnerId = inTeamA
                ? teamA.find(id => id !== myId)
                : teamB.find(id => id !== myId);

            if (myPartnerId) {
                const current = partners.get(myPartnerId) || { wins: 0, draws: 0, played: 0 };
                partners.set(myPartnerId, {
                    wins: current.wins + (iWon ? 1 : 0),
                    draws: current.draws + (isDraw ? 1 : 0),
                    played: current.played + 1
                });
            }

            // Rival logic (Opponents)
            const opponents = inTeamA ? teamB : teamA;
            opponents.forEach(oppId => {
                const current = rivals.get(oppId) || { wins: 0, draws: 0, played: 0 };
                rivals.set(oppId, {
                    wins: current.wins + (iWon ? 1 : 0),
                    draws: current.draws + (isDraw ? 1 : 0),
                    played: current.played + 1
                });
            });
        });

        return { wins, draws, played, partners, rivals };
    }, [myId, recentMatches]);

    const myWinRate = useMemo(() => {
        const effectivePlayed = (myStats?.played ?? 0) - (myStats?.draws ?? 0);
        return {
            effectivePlayed,
            rate: effectivePlayed ? Math.round(((myStats?.wins ?? 0) / effectivePlayed) * 100) : 0
        };
    }, [myStats]);

    const winRateTrendData = useMemo(() => {
        if (!myId) return [];
        let cumulativeWins = 0;
        let cumulativePlayed = 0;
        // recentMatches is sorted newest to oldest. We want oldest to newest for the trend line.
        const myMatchesReverse = [...recentMatches]
            .reverse()
            .filter(m => {
                const teamA = [m.teamA.player1Id, m.teamA.player2Id];
                const teamB = [m.teamB.player1Id, m.teamB.player2Id];
                return teamA.includes(myId) || teamB.includes(myId);
            });

        let cumulativeDraws = 0;

        return myMatchesReverse.map((m, i) => {
            const teamA = [m.teamA.player1Id, m.teamA.player2Id];
            const teamB = [m.teamB.player1Id, m.teamB.player2Id];
            const inTeamA = teamA.includes(myId);
            const inTeamB = teamB.includes(myId);
            const isDraw = m.scoreA === m.scoreB;
            const wonA = m.scoreA > m.scoreB;
            const wonB = m.scoreB > m.scoreA;
            const iWon = (inTeamA && wonA) || (inTeamB && wonB);

            cumulativePlayed++;
            if (iWon) cumulativeWins++;
            else if (isDraw) cumulativeDraws++;

            const effectivePlayed = cumulativePlayed - cumulativeDraws;
            return {
                name: `M${i + 1}`,
                winRate: effectivePlayed ? Math.round((cumulativeWins / effectivePlayed) * 100) : 0
            };
        });
    }, [myId, recentMatches]);

    const bestPartners = useMemo(() => {
        if (!myStats) return [];
        return Array.from(myStats.partners.entries())
            .filter(([_, stats]) => stats.played >= 3) // Min 3 matches
            .map(([id, stats]) => {
                const effectivePlayed = stats.played - stats.draws;
                return {
                    id,
                    name: activePlayers.find(p => p.id === id)?.name || id,
                    ...stats,
                    winRate: effectivePlayed ? Math.round((stats.wins / effectivePlayed) * 100) : 0
                };
            })
            .sort((a, b) => b.winRate - a.winRate)
            .slice(0, 5); // Top 5
    }, [myStats, activePlayers]);

    // Only players they actually faced, most frequent first
    const opponents = useMemo(() => activePlayers
        .map(p => ({ id: p.id, name: p.name, played: myStats?.rivals.get(p.id)?.played ?? 0 }))
        .filter(p => p.played > 0)
        .sort((a, b) => b.played - a.played), [activePlayers, myStats]);

    const showFailure = loadFailed && dataSource === 'ALL_TIME';

    const rivalStats = useMemo(() => {
        if (!myStats || !rivalId) return null;
        const stats = myStats.rivals.get(rivalId) || { wins: 0, draws: 0, played: 0 };
        const effectivePlayed = stats.played - stats.draws;
        return {
            ...stats,
            losses: stats.played - stats.wins - stats.draws,
            winRate: effectivePlayed ? Math.round((stats.wins / effectivePlayed) * 100) : 0
        };
    }, [myStats, rivalId]);

    return (
        <Dialog label="선수별 분석" onClose={onClose} className="bg-surface flex flex-col">
            {/* Header - Fixed at top */}
            <div className="flex-none bg-surface p-4 flex items-center justify-between border-b border-line">
                <h2 className="text-xl font-bold text-ink flex items-center gap-2">
                    <BarChart3 className="text-court" />
                    선수별 분석
                </h2>
                <button
                    onClick={onClose}
                    className="text-ink-mute hover:text-ink px-4 h-11 -mr-4 rounded-lg hover:bg-sunken"
                >
                    닫기
                </button>
            </div>

            {/* Scrollable Content - min-h-0 is critical for flex+overflow to work correctly */}
            <div
                className="flex-1 min-h-0 overflow-y-auto"
                style={{ WebkitOverflowScrolling: 'touch', overscrollBehavior: 'contain' }}
            >
                <div className="max-w-md mx-auto p-4 pb-24 space-y-6">
                    {/* Data Source Toggle & Me Selector */}
                    <div className="bg-surface p-4 rounded-xl border border-line space-y-4">
                        {matches.length > 0 && (
                            <div>
                                <label className="text-xs font-bold text-ink-mute block mb-2">분석할 기록</label>
                                <div className="flex bg-surface rounded-lg p-1 border border-line">
                                    <button
                                        onClick={() => setDataSource('SESSION')}
                                        aria-pressed={dataSource === 'SESSION'}
                                        className={`flex-1 text-sm h-11 rounded-md font-semibold transition-colors ${dataSource === 'SESSION' ? 'bg-court-tint text-court' : 'text-ink-mute hover:text-ink-soft'}`}
                                    >
                                        이번 모임
                                    </button>
                                    <button
                                        onClick={() => setDataSource('ALL_TIME')}
                                        aria-pressed={dataSource === 'ALL_TIME'}
                                        className={`flex-1 text-sm h-11 rounded-md font-semibold transition-colors ${dataSource === 'ALL_TIME' ? 'bg-court-tint text-court' : 'text-ink-mute hover:text-ink-soft'}`}
                                    >
                                        전체 기간
                                    </button>
                                </div>
                            </div>
                        )}

                        <div>
                            <label className="text-xs font-bold text-ink-mute block mb-2">분석할 선수</label>
                            <select
                                value={myId}
                                aria-label="분석할 선수"
                                onChange={(e) => {
                                    setMyId(e.target.value);
                                    setRivalId(''); // Reset rival when changing me
                                }}
                                className="w-full bg-surface text-ink p-3 rounded-lg border border-line outline-none focus:border-court"
                            >
                                <option value="">선수를 선택하세요</option>
                                {activePlayers.map(p => (
                                    <option key={p.id} value={p.id}>{p.name}</option>
                                ))}
                            </select>
                        </div>
                    </div>

                    {isLoadingAllTime && (
                        <div className="flex flex-col items-center justify-center p-12 text-ink-mute min-h-[200px]">
                            <div className="w-10 h-10 border-4 border-court/30 border-t-transparent rounded-full animate-spin mb-4"></div>
                            <span className="font-bold">전체 기록을 불러오는 중</span>
                        </div>
                    )}

                    {!isLoadingAllTime && showFailure && (
                        <div role="alert" className="text-center p-8 space-y-4">
                            <p className="text-danger font-medium">전체 기록을 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.</p>
                            <button onClick={() => setRetryCount(c => c + 1)} className="h-11 px-5 rounded-lg bg-court text-white font-bold">
                                다시 불러오기
                            </button>
                        </div>
                    )}

                    {!isLoadingAllTime && !showFailure && !myId && (
                        <div className="flex flex-col items-center justify-center p-12 text-ink-mute min-h-[200px] text-center">
                            <Users size={48} className="mb-4 opacity-20" />
                            <p className="font-medium text-ink-soft">위에서 분석할 선수를 선택하세요.</p>
                        </div>
                    )}

                    {!isLoadingAllTime && !showFailure && myId && (
                        <>
                            {/* Summary Cards */}
                            <div className="grid grid-cols-2 gap-3">
                                <div className="bg-surface p-4 rounded-xl border border-line flex flex-col items-center justify-center text-center">
                                    <span className="text-ink-mute text-xs font-bold mb-1">경기</span>
                                    <span className="text-3xl font-bold text-ink">{myStats?.played ?? 0}</span>
                                    <span className="text-xs text-ink-mute">{dataSource === 'ALL_TIME' ? '전체 기간' : '이번 모임'}</span>
                                </div>
                                <div className="bg-surface p-4 rounded-xl border border-line flex flex-col items-center justify-center text-center">
                                    <span className="text-ink-mute text-xs font-bold mb-1">승률</span>
                                    <span className={`text-3xl font-bold ${getWinRateColor(myStats?.wins ?? 0, myWinRate.effectivePlayed)}`}>
                                        {myWinRate.effectivePlayed ? `${myWinRate.rate}%` : '-'}
                                    </span>
                                    <span className="text-xs text-ink-mute">
                                        {myStats?.wins ?? 0}승 {(myStats?.draws ?? 0) > 0 ? `${myStats?.draws}무 ` : ''}{myWinRate.effectivePlayed - (myStats?.wins ?? 0)}패
                                    </span>
                                </div>
                            </div>

                            {/* Win Rate Trend */}
                            {winRateTrendData.length > 2 && (
                                <ChartErrorBoundary key={`${myId}-${dataSource}`}>
                                    <div className="bg-surface p-4 rounded-xl border border-line">
                                        <h3 className="text-base font-bold text-ink mb-4 flex items-center gap-2">
                                            <Activity size={16} className="text-court" />
                                            승률 변화
                                        </h3>
                                        <div className="h-32 w-full mt-2" style={{ minWidth: 0 }}>
                                            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                                                <AreaChart data={winRateTrendData} margin={{ top: 5, right: 0, left: 0, bottom: 0 }}>
                                                    <defs>
                                                        <linearGradient id="colorWinRate" x1="0" y1="0" x2="0" y2="1">
                                                            <stop offset="5%" stopColor="#1F6B4F" stopOpacity={0.3} />
                                                            <stop offset="95%" stopColor="#1F6B4F" stopOpacity={0} />
                                                        </linearGradient>
                                                    </defs>
                                                    <Tooltip
                                                        contentStyle={{ backgroundColor: '#FFFFFF', borderColor: '#E5E1D8', color: '#24221E', fontSize: '12px', borderRadius: '8px' }}
                                                        itemStyle={{ color: '#1F6B4F', fontWeight: 'bold' }}
                                                        formatter={(value: number) => [`${value}%`, '승률']}
                                                        labelFormatter={(label) => `${String(label).replace('M', '')}번째 경기`}
                                                    />
                                                    <Area
                                                        type="monotone"
                                                        dataKey="winRate"
                                                        stroke="#1F6B4F"
                                                        strokeWidth={2}
                                                        fillOpacity={1}
                                                        fill="url(#colorWinRate)"
                                                        isAnimationActive={false}
                                                    />
                                                    <YAxis domain={[0, 100]} hide={true} />
                                                </AreaChart>
                                            </ResponsiveContainer>
                                        </div>
                                    </div>
                                </ChartErrorBoundary>
                            )}

                            {/* Best Partners */}
                            <div className="bg-surface p-4 rounded-xl border border-line">
                                <h3 className="text-base font-bold text-ink mb-4 flex items-center gap-2">
                                    <Users size={16} className="text-info" />
                                    잘 맞는 파트너
                                    <span className="text-xs font-normal text-ink-mute ml-auto bg-surface px-2 py-0.5 rounded-full">3경기 이상</span>
                                </h3>

                                <div className="space-y-3">
                                    {bestPartners.length > 0 ? bestPartners.map((partner, idx) => (
                                        <div key={partner.id} className="flex items-center justify-between p-2 rounded bg-surface">
                                            <div className="flex items-center gap-3">
                                                <span className={`text-xs font-mono w-5 h-5 flex items-center justify-center rounded-full ${idx === 0 ? 'bg-warn-tint text-warn' : 'bg-sunken text-ink-soft'}`}>
                                                    {idx + 1}
                                                </span>
                                                <span className="font-bold text-ink">{partner.name}</span>
                                            </div>
                                            <div className="text-right">
                                                <div className="text-sm font-bold text-court">{partner.winRate}%</div>
                                                <div className="text-xs text-ink-mute">
                                                    {partner.wins}승
                                                    {partner.draws > 0 ? ` · ${partner.draws}무` : ''}
                                                    {` · ${partner.played - partner.wins - partner.draws}패`}
                                                </div>
                                            </div>
                                        </div>
                                    )) : (
                                        <div className="text-center text-ink-mute py-4 text-sm">
                                            3경기 이상 함께한 파트너가 없습니다.
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Head to Head */}
                            <div className="bg-surface p-4 rounded-xl border border-line">
                                <h3 className="text-base font-bold text-ink mb-4 flex items-center gap-2">
                                    <Swords size={16} className="text-danger" />
                                    상대 전적
                                </h3>

                                <select
                                    value={rivalId}
                                    aria-label="상대 선수"
                                    onChange={(e) => setRivalId(e.target.value)}
                                    className="w-full bg-surface text-ink p-3 rounded-lg border border-line outline-none text-base mb-4"
                                >
                                    <option value="">{opponents.length ? '상대 선수를 선택하세요' : '맞붙은 상대가 없습니다'}</option>
                                    {opponents.map(p => (
                                        <option key={p.id} value={p.id}>{p.name} ({p.played}경기)</option>
                                    ))}
                                </select>

                                {rivalStats && (
                                    <div className="bg-surface rounded-lg p-4 flex items-center justify-around relative overflow-hidden">
                                        <div className="text-center z-10">
                                            <div className="text-xs text-ink-mute mb-1">승</div>
                                            <div className="text-2xl font-bold text-court">{rivalStats.wins}</div>
                                        </div>
                                        {rivalStats.draws > 0 && (
                                            <div className="text-center z-10">
                                                <div className="text-xs text-ink-mute mb-1">무</div>
                                                <div className="text-2xl font-bold text-info">{rivalStats.draws}</div>
                                            </div>
                                        )}
                                        <div className="flex flex-col items-center z-10">
                                            <div className="text-xs text-ink-mute mb-1">승률</div>
                                            <div className="text-xl font-bold text-ink mb-1">
                                                {rivalStats.played > rivalStats.draws ? `${rivalStats.winRate}%` : '-'}
                                            </div>
                                            <div className="text-xs text-ink-mute">{rivalStats.played}경기</div>
                                        </div>
                                        <div className="text-center z-10">
                                            <div className="text-xs text-ink-mute mb-1">패</div>
                                            <div className="text-2xl font-bold text-danger">{rivalStats.losses}</div>
                                        </div>

                                        {/* Background Bar */}
                                        <div className="absolute inset-0 flex opacity-10 pointer-events-none">
                                            <div className="bg-court h-full transition-all duration-500" style={{ width: `${rivalStats.winRate}%` }}></div>
                                            <div className="bg-danger h-full transition-all duration-500 flex-1"></div>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </>
                    )}
                </div>
            </div>
        </Dialog>
    );
};

const getWinRateColor = (wins: number, played: number) => {
    if (!played) return 'text-ink-mute';
    const rate = wins / played;
    if (rate >= 0.7) return 'text-court';
    if (rate >= 0.5) return 'text-info';
    if (rate >= 0.3) return 'text-warn';
    return 'text-danger';
};
