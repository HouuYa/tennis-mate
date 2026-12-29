import { Match, Player } from '../types';
import { getMatchesOnCourt } from './courts';

export type ShareContent = 'ALL' | 'RANKING' | 'MATCHES';

const nameOf = (players: Player[], id: string) => players.find(p => p.id === id)?.name ?? '알 수 없음';
const pair = (players: Player[], team: Match['teamA']) =>
    `${nameOf(players, team.player1Id)}·${nameOf(players, team.player2Id)}`;

export const matchLine = (players: Player[], m: Match) =>
    `${pair(players, m.teamA)} ${m.scoreA}:${m.scoreB} ${pair(players, m.teamB)}`;

interface ResultTextInput {
    /** 날짜나 기간. 예: 2026년 9월 2일 (수) */
    when: string;
    place?: string;
    ranked: Player[];
    /** 이름을 찾을 전체 선수 */
    players: Player[];
    matches: Match[];
    content: ShareContent;
}

// 카카오톡은 글자 폭이 일정하지 않아 표 대신 한 줄에 하나씩 쓴다
export const buildResultText = ({ when, place, ranked, players, matches, content }: ResultTextInput): string => {
    const lines = ['🎾 테니스 경기 결과', [when, place].filter(Boolean).join(' · ')];
    if (content !== 'MATCHES') {
        lines.push('', '🏆 순위');
        ranked.forEach((p, i) => {
            const { wins, draws, losses, gamesWon, gamesLost } = p.stats;
            const diff = gamesWon - gamesLost;
            lines.push(`${i + 1}. ${p.name} ${wins}승 ${draws ? `${draws}무 ` : ''}${losses}패 (득실 ${diff > 0 ? '+' : ''}${diff})`);
        });
    }
    if (content !== 'RANKING') {
        lines.push('', `📋 경기 결과 (${matches.length}경기)`);
        matches.forEach((m, i) => {
            lines.push(`${i + 1}. ${matchLine(players, m)}`);
        });
    }
    return lines.join('\n');
};

/** 진행 중인 경기와 다음 경기 안내 */
export const buildStatusText = (players: Player[], matches: Match[]): string => {
    // 코트 번호가 있으면 진행 중이다. 두 코트를 쓰면 두 경기가 함께 진행된다
    const active = getMatchesOnCourt(matches);
    const queued = matches.filter(m => !m.isFinished && !active.includes(m));
    const lines = ['🎾 테니스 경기 현황'];
    if (!active.length) return [...lines, '', '진행 중인 경기가 없습니다.'].join('\n');
    lines.push('', '▶ 진행 중');
    active.forEach(m => lines.push(`${active.length > 1 ? `${m.courtNumber}번 코트: ` : ''}${pair(players, m.teamA)} ${m.scoreA}:${m.scoreB} ${pair(players, m.teamB)}`));
    if (queued.length) {
        lines.push('', '다음 경기');
        queued.slice(0, 3).forEach((m, i) => lines.push(`${i + 1}. ${pair(players, m.teamA)} : ${pair(players, m.teamB)}`));
    }
    return lines.join('\n');
};
