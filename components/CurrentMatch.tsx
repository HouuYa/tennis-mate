import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import { Trophy, CheckCircle, AlertCircle, Loader2 } from 'lucide-react';

export const CurrentMatch: React.FC = () => {
  const { activeMatch, players, finishMatch, createNextMatch } = useApp();
  const { showToast } = useToast();
  const [scoreA, setScoreA] = useState(6);
  const [scoreB, setScoreB] = useState(0);
  const [showConfirm, setShowConfirm] = useState(false);
  const [showSaving, setShowSaving] = useState(false);

  // Reset scores when activeMatch changes (new match starts)
  React.useEffect(() => {
    if (activeMatch) {
      setScoreA(6);
      setScoreB(0);
    }
  }, [activeMatch?.id]); // Only trigger when match ID changes

  if (!activeMatch) {
    const activeCount = players.length;
    return (
      <div className="flex flex-col items-center justify-center h-[60vh] text-center p-6">
        <Trophy size={64} className="text-ink-mute mb-6" />
        <h2 className="text-2xl font-bold text-ink-soft mb-2">No Match in Progress</h2>
        {activeCount < 4 ? (
          <p className="text-danger">Need at least 4 players to start.</p>
        ) : (
          <button
            onClick={() => createNextMatch()}
            className="mt-6 bg-court text-white text-xl font-bold py-4 px-8 rounded-full  animate-pulse"
          >
            Start New Match
          </button>
        )}
      </div>
    );
  }

  const getPlayerName = (id: string) => players.find(p => p.id === id)?.name || 'Unknown';

  const handleFinishClick = () => {
    setShowConfirm(true);
  };

  const handleConfirmFinish = async () => {
    setShowConfirm(false);
    setShowSaving(true);

    try {
      await finishMatch(activeMatch.id, scoreA, scoreB);
      setShowSaving(false);
      showToast('Match finished successfully!', 'success');
    } catch (error) {
      setShowSaving(false);
      showToast('Failed to save match result. Please try again.', 'error');
    }
  };

  const handleCancelFinish = () => {
    setShowConfirm(false);
  };

  return (
    <div className="pb-20">
      <div className="bg-court p-1 rounded-2xl shadow-2xl mb-6">
        <div className="bg-surface p-6 rounded-xl border border-line text-center">
          <div className="mb-2 text-court font-mono text-sm tracking-widest uppercase">Court 1</div>
          
          {/* Team A */}
          <div className="mb-6">
            <div className="flex justify-center gap-4 text-xl font-bold text-ink mb-2">
              <span>{getPlayerName(activeMatch.teamA.player1Id)}</span>
              <span className="text-court">&</span>
              <span>{getPlayerName(activeMatch.teamA.player2Id)}</span>
            </div>
            <div className="flex justify-center items-center gap-4">
               <button onClick={() => setScoreA(Math.max(0, scoreA - 1))} className="w-10 h-10 rounded-full bg-sunken text-ink">-</button>
               <span className="text-5xl font-bold text-court font-mono">{scoreA}</span>
               <button onClick={() => setScoreA(scoreA + 1)} className="w-10 h-10 rounded-full bg-sunken text-ink">+</button>
            </div>
          </div>

          <div className="text-ink-mute font-bold text-lg my-2">VS</div>

          {/* Team B */}
          <div className="mb-8">
            <div className="flex justify-center gap-4 text-xl font-bold text-ink mb-2">
              <span>{getPlayerName(activeMatch.teamB.player1Id)}</span>
              <span className="text-court">&</span>
              <span>{getPlayerName(activeMatch.teamB.player2Id)}</span>
            </div>
            <div className="flex justify-center items-center gap-4">
               <button onClick={() => setScoreB(Math.max(0, scoreB - 1))} className="w-10 h-10 rounded-full bg-sunken text-ink">-</button>
               <span className="text-5xl font-bold text-clay font-mono">{scoreB}</span>
               <button onClick={() => setScoreB(scoreB + 1)} className="w-10 h-10 rounded-full bg-sunken text-ink">+</button>
            </div>
          </div>

          <button
            onClick={handleFinishClick}
            className="w-full bg-white text-ink font-bold text-lg py-4 rounded-xl flex items-center justify-center gap-2 hover:bg-line-strong transition-transform"
          >
            <CheckCircle size={24} /> Finish Match
          </button>
        </div>
      </div>

      {/* Confirmation Dialog */}
      {showConfirm && (
        <div className="fixed inset-0 bg-ink/40 z-50 flex items-center justify-center p-4 animate-fadeIn">
          <div className="bg-surface border-2 border-court rounded-2xl p-6 max-w-sm w-full shadow-2xl">
            <div className="flex items-center gap-3 mb-4">
              <AlertCircle size={28} className="text-court" />
              <h3 className="text-xl font-bold text-ink">Confirm Match Result</h3>
            </div>

            <div className="bg-surface rounded-xl p-4 mb-6">
              <div className="flex justify-between items-center mb-2">
                <span className="text-ink-soft text-sm">
                  {getPlayerName(activeMatch.teamA.player1Id)} & {getPlayerName(activeMatch.teamA.player2Id)}
                </span>
                <span className="text-court text-2xl font-bold font-mono">{scoreA}</span>
              </div>
              <div className="border-t border-line my-2"></div>
              <div className="flex justify-between items-center">
                <span className="text-ink-soft text-sm">
                  {getPlayerName(activeMatch.teamB.player1Id)} & {getPlayerName(activeMatch.teamB.player2Id)}
                </span>
                <span className="text-clay text-2xl font-bold font-mono">{scoreB}</span>
              </div>
            </div>

            <p className="text-ink-mute text-sm mb-6">
              This will save the result and update player statistics. Continue?
            </p>

            <div className="flex gap-3">
              <button
                onClick={handleCancelFinish}
                className="flex-1 bg-sunken text-ink font-bold py-3 rounded-xl hover:bg-line transition-transform"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmFinish}
                className="flex-1 bg-court text-white font-bold py-3 rounded-xl hover:bg-court-tint transition-transform flex items-center justify-center gap-2"
              >
                <CheckCircle size={20} /> Confirm
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Saving Dialog */}
      {showSaving && (
        <div className="fixed inset-0 bg-ink/40 z-50 flex items-center justify-center p-4">
          <div className="bg-surface border-2 border-court rounded-2xl p-8 max-w-sm w-full shadow-2xl text-center">
            <Loader2 size={48} className="animate-spin text-court mx-auto mb-4" />
            <h3 className="text-xl font-bold text-ink mb-2">Saving...</h3>
            <p className="text-ink-mute text-sm">Please wait while we save your match result</p>
          </div>
        </div>
      )}

      <div className="bg-surface p-4 rounded-xl">
        <h3 className="text-ink-mute text-sm font-bold uppercase mb-2">Resting Players</h3>
        <div className="flex flex-wrap gap-2">
          {players.filter(p =>
            p.id !== activeMatch.teamA.player1Id &&
            p.id !== activeMatch.teamA.player2Id &&
            p.id !== activeMatch.teamB.player1Id &&
            p.id !== activeMatch.teamB.player2Id
          ).map(p => (
            <span key={p.id} className="bg-sunken text-ink-soft px-3 py-1 rounded-full text-sm">
              {p.name}
            </span>
          ))}
          {players.length <= 4 && <span className="text-ink-mute text-sm italic">No one is resting.</span>}
        </div>
      </div>
    </div>
  );
};