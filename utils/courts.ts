import { Match } from '../types';

/** 두 코트를 함께 쓰려면 한 번에 8명이 뛰어야 한다 */
export const PLAYERS_FOR_TWO_COURTS = 8;

export const playerIdsOf = (m: Match) => [m.teamA.player1Id, m.teamA.player2Id, m.teamB.player1Id, m.teamB.player2Id];

const overlaps = (a: Match, b: Match) => playerIdsOf(a).some(id => playerIdsOf(b).includes(id));

/** 지금 코트에서 하는 경기. 끝나지 않았고 코트 번호가 있으면 진행 중, 0이면 대기 중이다. */
export const getMatchesOnCourt = (matches: Match[]) =>
    matches.filter(m => !m.isFinished && m.courtNumber > 0).sort((a, b) => a.courtNumber - b.courtNumber);

/**
 * 빈 코트에 다음 경기를 넣는다. 하던 경기는 그 코트에 그대로 둔다.
 * 다음 경기의 선수가 옆 코트에서 뛰는 중이면 그다음 경기까지만 살펴본다. 더 멀리 가면 순서가 크게 섞인다.
 * 바꿀 것이 없으면 받은 배열을 그대로 돌려준다.
 */
export const assignCourts = (matches: Match[], courts: number): Match[] => {
    const onCourt = new Map<number, Match>();
    const fits = (m: Match) => [...onCourt.values()].every(other => !overlaps(m, other));

    const waiting: Match[] = [];
    matches.filter(m => !m.isFinished).forEach(m => {
        // 예전 기록은 대기 중인 경기도 모두 1번 코트로 되어 있어, 맨 앞 경기만 진행 중으로 본다
        if (m.courtNumber >= 1 && m.courtNumber <= courts && !onCourt.has(m.courtNumber) && fits(m)) onCourt.set(m.courtNumber, m);
        else waiting.push(m);
    });

    for (let court = 1; court <= courts; court++) {
        if (onCourt.has(court)) continue;
        const next = waiting.slice(0, courts).find(fits);
        if (!next) break;
        onCourt.set(court, next);
        waiting.splice(waiting.indexOf(next), 1);
    }

    const courtOf = new Map([...onCourt].map(([court, m]) => [m.id, court]));
    const isSame = (m: Match) => m.isFinished || m.courtNumber === (courtOf.get(m.id) ?? 0);
    return matches.every(isSame) ? matches : matches.map(m => isSame(m) ? m : { ...m, courtNumber: courtOf.get(m.id) ?? 0 });
};
