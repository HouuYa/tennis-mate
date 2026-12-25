import React from 'react';
import { useApp } from '../context/AppContext';
import { Trash2 } from 'lucide-react';

export const MatchHistory: React.FC = () => {
  const { matches, players, deleteMatch } = useApp();
  const finishedMatches = matches.filter(m => m.isFinished);

  const getPlayerName = (id: string) => players.find(p => p.id === id)?.name.substring(0, 10) || 'Unknown';

  return (
    <div className="pb-20">
      <h2 className="text-xl font-bold text-ink mb-4 px-2">Match History</h2>
      {finishedMatches.length === 0 ? (
        <p className="text-ink-mute text-center mt-10">No finished matches yet.</p>
      ) : (
        <div className="space-y-3">
          {finishedMatches.map(match => (
            <div key={match.id} className="bg-surface rounded-lg p-4 border border-line relative group">
               <div className="flex justify-between items-center mb-2">
                 <span className="text-xs text-ink-mute font-mono">
                   {new Date(match.timestamp).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                 </span>
                 <button 
                  onClick={() => deleteMatch(match.id)}
                  className="text-ink-mute hover:text-danger"
                 >
                   <Trash2 size={14} />
                 </button>
               </div>
               
               <div className="flex justify-between items-center">
                 {/* Team A */}
                 <div className={`flex-1 text-right ${match.scoreA > match.scoreB ? 'text-court font-bold' : 'text-ink-mute'}`}>
                    <div className="text-sm">{getPlayerName(match.teamA.player1Id)}</div>
                    <div className="text-sm">{getPlayerName(match.teamA.player2Id)}</div>
                 </div>

                 {/* Score */}
                 <div className="px-4 flex items-center gap-2 font-mono text-xl font-bold text-ink">
                    <span>{match.scoreA}</span>
                    <span className="text-ink-mute">-</span>
                    <span>{match.scoreB}</span>
                 </div>

                 {/* Team B */}
                 <div className={`flex-1 text-left ${match.scoreB > match.scoreA ? 'text-court font-bold' : 'text-ink-mute'}`}>
                    <div className="text-sm">{getPlayerName(match.teamB.player1Id)}</div>
                    <div className="text-sm">{getPlayerName(match.teamB.player2Id)}</div>
                 </div>
               </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};