import React from 'react';
import { Player } from '../types';
import { calculatePoints } from '../utils/playerUtils';
import { RankBy, winRate } from '../utils/records';

interface Props {
  /** 이미 순위대로 정렬된 선수 */
  players: Player[];
  by?: RankBy;
  onSelect: (playerId: string) => void;
}

export const Leaderboard: React.FC<Props> = ({ players, by = 'POINTS', onSelect }) => (
  <div className="overflow-x-auto">
    <table className="w-full text-left text-sm tabular-nums">
      <thead className="bg-surface text-ink-mute text-xs whitespace-nowrap">
        <tr>
          <th className="pl-3 pr-1 py-3">#</th>
          <th className="px-2 py-3">이름</th>
          <th className="px-2 py-3 text-center">경기</th>
          <th className="px-2 py-3 text-center">승</th>
          <th className="px-2 py-3 text-center">무</th>
          <th className="px-2 py-3 text-center">패</th>
          <th className="px-2 py-3 text-center">{by === 'POINTS' ? '승점' : '승률'}</th>
          <th className="px-2 py-3 text-center">득실</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-line">
        {players.map((p, idx) => {
          const gameDiff = p.stats.gamesWon - p.stats.gamesLost;
          const rate = winRate(p);
          return (
            <tr key={p.id} className="hover:bg-sunken">
              <td className="pl-3 pr-1 text-ink-mute">{idx + 1}</td>
              <td className="px-0">
                <button
                  onClick={() => onSelect(p.id)}
                  aria-label={`${p.name} 분석 보기`}
                  className="w-full min-h-[44px] min-w-[44px] px-2 text-left font-bold text-ink underline decoration-line-strong underline-offset-4 hover:text-court [overflow-wrap:anywhere]"
                >
                  {p.name}
                </button>
              </td>
              <td className="px-2 text-center text-ink-soft">{p.stats.matchesPlayed}</td>
              <td className="px-2 text-center text-ink-soft">{p.stats.wins}</td>
              <td className="px-2 text-center text-ink-soft">{p.stats.draws || 0}</td>
              <td className="px-2 text-center text-ink-soft">{p.stats.losses}</td>
              <td className="px-2 text-center font-bold text-court">
                {by === 'POINTS' ? calculatePoints(p) : rate === null ? '-' : `${rate}%`}
              </td>
              <td className={`px-2 text-center whitespace-nowrap ${gameDiff > 0 ? 'text-court' : gameDiff < 0 ? 'text-danger' : 'text-ink-mute'}`}>
                {gameDiff > 0 ? `+${gameDiff}` : gameDiff}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  </div>
);
