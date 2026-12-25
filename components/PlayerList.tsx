import React, { useState, useRef } from 'react';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import { Trash2, ArrowUp, ArrowDown, GripVertical, Check, PlayCircle, Shuffle, RotateCcw, AlertTriangle, Undo2 } from 'lucide-react';
import { Tab, Player } from '../types';

// Logic to determine sets based on player count
export const getSetsCount = (activeCount: number) => {
  const setCountMap: Record<number, number> = {
    4: 3,   // 3 games
    5: 5,   // 5 games
    6: 9,   // 9 games
    7: 7,   // 7 rounds (1 match per round)
    8: 14   // 7 rounds x 2 courts
  };
  return setCountMap[activeCount] || activeCount;
};

interface Props {
  setTab: (t: Tab) => void;
}

export const PlayerList: React.FC<Props> = ({ setTab }) => {
  const { players, matches, mode, sessionActive, getAllPlayers, addPlayer, deletePlayer, reorderPlayers, shufflePlayers, updatePlayerName, generateSchedule, resetData } = useApp();
  const { showToast } = useToast();
  const [newName, setNewName] = useState('');
  const [dbPlayers, setDbPlayers] = useState<any[]>([]);
  const [showDbPicker, setShowDbPicker] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [showScheduleConfirm, setShowScheduleConfirm] = useState(false); // New confirmation state
  const [pendingDeletes, setPendingDeletes] = useState<Player[]>([]);

  // Refs for Drag and Drop
  const dragItem = useRef<number | null>(null);
  const dragOverItem = useRef<number | null>(null);

  // Ref to track current dragging index during Touch events (to handle closure staleness)
  const activeDragIndex = useRef<number | null>(null);

  React.useEffect(() => {
    if ((mode === 'CLOUD' || mode === 'GOOGLE_SHEETS') && showDbPicker) {
      getAllPlayers()
        .then(p => setDbPlayers(p))
        .catch(err => console.error("Failed to load players", err));
    }
  }, [mode, showDbPicker, getAllPlayers]);

  // A new Cloud session starts empty, so offer the registered players right away
  React.useEffect(() => {
    if (mode === 'CLOUD' && sessionActive && players.length === 0) setShowDbPicker(true);
  }, [mode, sessionActive]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (newName.trim()) {
      const name = newName.trim();
      if (mode === 'CLOUD' && players.some(p => p.name.trim().toLowerCase() === name.toLowerCase())) {
        showToast(`${name} 선수는 이미 명단에 있습니다.`, "warning");
        return;
      }
      addPlayer(name).catch(() => showToast("선수를 추가하지 못했습니다. 인터넷 연결을 확인해 주세요.", "error"));
      setNewName('');
    }
  };

  const handleMoveUp = (index: number) => {
    if (index > 0) {
      reorderPlayers(index, index - 1);
    }
  };

  const handleMoveDown = (index: number) => {
    if (index < players.length - 1) {
      reorderPlayers(index, index + 1);
    }
  };

  const handleConfirmAndSchedule = () => {
    const playerCount = players.length;
    if (playerCount < 4) {
      showToast("대진표를 만들려면 선수가 4명 이상이어야 합니다.", "warning");
      return;
    }

    if (hasUnfinishedMatches) {
      setShowScheduleConfirm(true); // Show confirmation dialog
    } else {
      // No existing matches, proceed normally (overwrite=true/false doesn't matter, but false is safe)
      const sets = getSetsCount(playerCount);
      generateSchedule(sets, false);
      setIsEditMode(false);
      setTab(Tab.MATCHES);
    }
  };

  const handleKeepSchedule = () => {
    setShowScheduleConfirm(false);
    setTab(Tab.MATCHES);
    showToast("지금 대진표를 그대로 씁니다.", "success");
  };

  const handleOverwriteSchedule = () => {
    const playerCount = players.length;
    const sets = getSetsCount(playerCount);

    generateSchedule(sets, true); // Overwrite existing unfinished matches

    setShowScheduleConfirm(false);
    setIsEditMode(false);
    setTab(Tab.MATCHES);
    showToast("새 대진표를 만들었습니다.", "success");
  };

  const handleDeleteClick = (playerId: string) => {
    const player = players.find(p => p.id === playerId);
    if (!player) return;

    const success = deletePlayer(playerId);
    if (success) {
      // Save player to pending deletes for potential restore
      setPendingDeletes(prev => [...prev, player]);
    } else {
      showToast("진행 중이거나 예정된 경기에 있는 선수는 삭제할 수 없습니다.", "error");
    }
  };

  const handleRestorePlayer = async (player: Player) => {
    try {
      await addPlayer(player.name, player);
      setPendingDeletes(prev => prev.filter(p => p.id !== player.id));
    } catch (error) {
      showToast("선수를 되돌리지 못했습니다.", "error");
    }
  };

  const handleDoneEdit = () => {
    if (pendingDeletes.length > 0) {
      showToast(`선수 ${pendingDeletes.length}명을 삭제했습니다.`, "success");
    }
    setPendingDeletes([]);
    setIsEditMode(false);
  };

  const handleReset = () => {
    resetData();
    setShowResetConfirm(false);
  };

  // --- Desktop Drag & Drop Handlers ---
  const onDragStart = (e: React.DragEvent, index: number) => {
    dragItem.current = index;
    e.dataTransfer.effectAllowed = "move";
  };

  const onDragEnter = (e: React.DragEvent, index: number) => {
    if (dragItem.current === null) return;
    if (dragItem.current !== index) {
      reorderPlayers(dragItem.current, index);
      dragItem.current = index;
    }
    e.preventDefault();
  };

  const onDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const onDragEnd = () => {
    dragItem.current = null;
    dragOverItem.current = null;
  };

  // --- Mobile Touch Handlers ---
  const handleTouchStart = (index: number) => {
    activeDragIndex.current = index;
    document.body.style.overflow = 'hidden'; // Lock scroll while dragging
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    const touch = e.touches[0];
    const target = document.elementFromPoint(touch.clientX, touch.clientY);
    const row = target?.closest('div[data-index]');

    if (row && activeDragIndex.current !== null) {
      const targetIndex = parseInt(row.getAttribute('data-index') || '-1');
      if (targetIndex !== -1 && targetIndex !== activeDragIndex.current) {
        reorderPlayers(activeDragIndex.current, targetIndex);
        activeDragIndex.current = targetIndex;
      }
    }
  };

  const handleTouchEnd = () => {
    activeDragIndex.current = null;
    document.body.style.overflow = ''; // Unlock scroll
  };

  // Check if there's existing match data (finished matches)
  const hasFinishedMatches = matches.some(m => m.isFinished);
  const hasUnfinishedMatches = matches.some(m => !m.isFinished);

  return (
    <div className="space-y-5 pb-24">
      <h2 className="text-2xl">{isEditMode ? '순서와 이름 고치기' : `오늘의 선수 ${players.length}명`}</h2>

      {/* Saved Session Info Banner */}
      {hasFinishedMatches && !hasUnfinishedMatches && !isEditMode && (
        <div className="bg-info-tint border border-info/30 rounded-xl p-3">
          <div className="flex items-start gap-2">
            <AlertTriangle size={16} className="text-info mt-0.5 shrink-0" />
            <div className="text-sm">
              <p className="text-info font-medium">이전 경기 기록이 있습니다.</p>
              <p className="text-info text-xs mt-1">
                처음부터 새로 시작하려면 아래의 <span className="text-danger font-medium">모든 데이터 초기화</span>를 누르세요.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Add Player Box */}
      {!isEditMode && (
        <div className="bg-surface p-4 rounded-xl border border-line space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-bold">선수 추가</h3>
            {(mode === 'CLOUD' || mode === 'GOOGLE_SHEETS') && (
              <button
                onClick={() => setShowDbPicker(!showDbPicker)}
                className="h-11 px-3 -my-2 -mr-2 text-sm font-bold rounded-lg text-court hover:bg-court-tint"
              >
                {showDbPicker ? '목록 닫기' : (mode === 'CLOUD' ? '등록된 선수에서 선택' : '시트에서 선택')}
              </button>
            )}
          </div>

          {/* Global DB Picker */}
          {(mode === 'CLOUD' || mode === 'GOOGLE_SHEETS') && showDbPicker && (
            <div className="rounded-lg p-3 max-h-48 overflow-y-auto mb-2 bg-sunken">
              <p className="text-xs text-ink-mute mb-2 px-1">추가할 선수를 누르세요</p>
              <div className="flex flex-wrap gap-2">
                {dbPlayers
                  .filter(dp => !players.some(p => p.id === dp.id || p.name.toLowerCase() === dp.name.toLowerCase()))
                  .map(dp => (
                    <button
                      key={dp.id}
                      onClick={async () => {
                        try {
                          await addPlayer(dp.name, dp);
                          showToast(`${dp.name} 선수를 추가했습니다.`, "success");
                        } catch (error) {
                          // Error already logged and shown in Feed by AppContext
                          // No need to show additional toast here
                        }
                      }}
                      className="text-sm bg-surface border border-line-strong px-3 py-2 rounded hover:border-court hover:text-court transition-colors"
                    >
                      + {dp.name}
                    </button>
                  ))}
                {dbPlayers.length === 0 && <span className="text-xs text-ink-mute pl-1">불러오는 중이거나 등록된 선수가 없습니다</span>}
              </div>
            </div>
          )}

          <form onSubmit={handleAdd} className="flex gap-2">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="이름 (예: 김민수)"
              aria-label="선수 이름"
              className="flex-1 min-w-0 placeholder:text-ink-mute bg-surface text-ink p-3 rounded-lg border border-line-strong focus:outline-none focus:border-court"
            />
            <button type="submit" className="bg-court text-white font-bold px-4 rounded-lg shrink-0">
              추가
            </button>
          </form>
        </div>
      )}

      {/* Control Bar */}
      <div className="flex justify-between items-center gap-2">
        <p className="text-sm text-ink-soft">
          {isEditMode ? '끌거나 화살표를 눌러 순서를 바꾸세요' : '이 순서대로 경기에 들어갑니다'}
        </p>
        <button
          onClick={() => isEditMode ? handleDoneEdit() : setIsEditMode(true)}
          className={`flex items-center gap-2 text-sm font-bold px-3 h-11 shrink-0 rounded-lg transition-colors ${isEditMode
            ? 'bg-court text-white'
            : 'bg-surface text-ink-mute border border-line'
            }`}
        >
          {isEditMode ? <Check size={14} /> : <GripVertical size={14} />}
          {isEditMode ? '완료' : '순서·이름 수정'}
        </button>
      </div>

      {/* List */}
      <div className="!mt-3 bg-surface border border-line rounded-2xl divide-y divide-line overflow-hidden">
        {players.map((player, index) => (
          <div
            key={player.id}
            data-index={index}
            draggable={isEditMode}
            onDragStart={(e) => onDragStart(e, index)}
            onDragEnter={(e) => onDragEnter(e, index)}
            onDragOver={onDragOver}
            onDragEnd={onDragEnd}
            className={`flex items-center justify-between px-4 py-3 ${isEditMode ? 'cursor-move' : ''}`}
          >
            <div className="flex items-center gap-3 flex-1 min-w-0">
              <span className="w-5 shrink-0 text-sm font-bold tabular-nums text-ink-mute">
                {index + 1}
              </span>
              <div className="flex-1 min-w-0">
                {isEditMode ? (
                  <input
                    type="text"
                    value={player.name}
                    onChange={(e) => updatePlayerName(player.id, e.target.value)}
                    aria-label={`${index + 1}번 선수 이름`}
                    className="bg-surface text-ink text-base h-11 px-3 rounded-lg border border-line-strong w-full"
                    onClick={(e) => e.stopPropagation()}
                  />
                ) : (
                  <>
                    <h3 className="font-bold text-ink [overflow-wrap:anywhere]">{player.name}</h3>
                    {player.stats.matchesPlayed > 0 && (
                      <p className="text-sm text-ink-mute">{player.stats.matchesPlayed}경기 {player.stats.wins}승</p>
                    )}
                  </>
                )}
              </div>
            </div>

            {isEditMode ? (
              <div className="flex items-center ml-1">
                {/* Delete Button */}
                <button
                  onClick={() => handleDeleteClick(player.id)}
                  className="w-11 h-11 flex items-center justify-center rounded-lg text-ink-mute hover:bg-danger-tint hover:text-danger transition-colors"
                  title="선수 삭제"
                  aria-label={`${player.name} 선수 삭제`}
                >
                  <Trash2 size={18} />
                </button>

                {/* Drag Grip for Mobile */}
                <div
                  className="py-3 px-1 text-ink-mute touch-none"
                  onTouchStart={() => handleTouchStart(index)}
                  onTouchMove={handleTouchMove}
                  onTouchEnd={handleTouchEnd}
                >
                  <GripVertical size={20} />
                </div>

                {/* Arrows for Precise Control */}
                <div className="flex flex-col -my-2 -mr-2">
                  <button
                    onClick={() => handleMoveUp(index)}
                    disabled={index === 0}
                    aria-label={`${player.name} 위로 이동`}
                    className="w-11 h-11 flex items-center justify-center rounded-lg text-ink-soft hover:bg-court-tint hover:text-court disabled:opacity-20"
                  >
                    <ArrowUp size={17} />
                  </button>
                  <button
                    onClick={() => handleMoveDown(index)}
                    disabled={index === players.length - 1}
                    aria-label={`${player.name} 아래로 이동`}
                    className="w-11 h-11 flex items-center justify-center rounded-lg text-ink-soft hover:bg-court-tint hover:text-court disabled:opacity-20"
                  >
                    <ArrowDown size={17} />
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        ))}
      </div>

      {/* Pending Deletes (Removed Players) - shown in edit mode */}
      {isEditMode && pendingDeletes.length > 0 && (
        <div className="bg-danger-tint border border-danger/30 rounded-xl p-3 space-y-2">
          <p className="text-xs text-danger font-bold flex items-center gap-1">
            <Trash2 size={12} /> 삭제한 선수 ({pendingDeletes.length})
          </p>
          {pendingDeletes.map((player) => (
            <div
              key={player.id}
              className="flex items-center justify-between p-2 rounded-lg bg-surface border border-danger/30"
            >
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-danger-tint flex items-center justify-center">
                  <Trash2 size={12} className="text-danger" />
                </span>
                <span className="text-sm text-ink-mute line-through">{player.name}</span>
              </div>
              <button
                onClick={() => handleRestorePlayer(player)}
                className="flex items-center gap-1 text-sm bg-surface text-court px-3 h-11 rounded-lg border border-line hover:border-court transition-colors"
              >
                <Undo2 size={12} /> 되돌리기
              </button>
            </div>
          ))}
        </div>
      )}

      {!isEditMode && (
        <>
          <button
            onClick={shufflePlayers}
            disabled={players.length < 2}
            className="w-full h-12 bg-surface border border-line-strong font-bold rounded-xl hover:border-court hover:text-court transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <Shuffle size={18} /> 순서 섞기
          </button>

          {/* Next step stays within reach however long the list is */}
          <div className="sticky z-10 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] !mt-3 -mx-4 px-4 py-3 bg-paper border-t border-line">
            {hasUnfinishedMatches ? (
              <div className="flex gap-2">
                <button
                  onClick={handleConfirmAndSchedule}
                  className="h-14 px-4 shrink-0 bg-surface border border-line-strong font-bold rounded-xl hover:border-court hover:text-court transition-colors"
                >
                  다시 짜기
                </button>
                <button
                  onClick={() => setTab(Tab.MATCHES)}
                  className="flex-1 h-14 bg-court text-white font-bold rounded-xl hover:bg-court-deep transition-colors"
                >
                  진행 중인 경기 보기
                </button>
              </div>
            ) : (
              <button
                onClick={handleConfirmAndSchedule}
                className="w-full h-14 bg-court text-white font-bold text-lg rounded-xl hover:bg-court-deep transition-colors"
              >
                {players.length < 4 ? `선수 ${4 - players.length}명을 더 추가하세요` : `${getSetsCount(players.length)}경기 대진표 만들기`}
              </button>
            )}
          </div>

          {/* Reset Button */}
          <div className="mt-4">
            {!showResetConfirm ? (
              <button
                onClick={() => setShowResetConfirm(true)}
                className="mx-auto h-11 px-4 text-sm text-ink-mute rounded-lg hover:text-danger hover:bg-danger-tint transition-colors flex items-center justify-center gap-2"
              >
                <RotateCcw size={15} /> 모든 데이터 초기화
              </button>
            ) : (
              <div className="bg-danger-tint border border-danger/30 rounded-xl p-4 animate-in fade-in slide-in-from-top-2">
                <p className="text-danger text-sm text-center mb-4">
                  선수, 경기, 기록을 모두 지웁니다. 되돌릴 수 없습니다.
                </p>
                <div className="flex gap-3">
                  <button
                    onClick={() => setShowResetConfirm(false)}
                    className="flex-1 h-11 bg-sunken text-ink font-bold rounded-lg hover:bg-line"
                  >
                    취소
                  </button>
                  <button
                    onClick={handleReset}
                    className="flex-1 h-11 bg-danger text-white font-bold rounded-lg hover:bg-danger/90"
                  >
                    초기화
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Schedule Overwrite Confirmation Modal (Absolute Centered) */}
          {showScheduleConfirm && (
            <div className="fixed inset-0 !mt-0 z-50 flex items-center justify-center bg-ink/40 p-4">
              <div className="bg-surface rounded-2xl w-full max-w-md p-6 shadow-2xl animate-in fade-in zoom-in-95">
                <div className="flex flex-col items-center text-center space-y-4">
                  <div className="w-12 h-12 bg-warn-tint rounded-full flex items-center justify-center text-warn mb-2">
                    <AlertTriangle size={32} />
                  </div>
                  <h3 className="text-xl font-bold text-ink">이미 만든 대진표가 있습니다</h3>
                  <p className="text-sm text-ink-soft">
                    아직 끝나지 않은 경기가 남아 있습니다. 어떻게 할까요?
                  </p>

                  <div className="w-full space-y-2 mt-4">
                    <button
                      onClick={handleKeepSchedule}
                      className="w-full py-3 bg-court text-white font-bold rounded-xl hover:bg-court-deep transition-colors"
                    >
                      지금 대진표 그대로 쓰기
                    </button>
                  </div>

                  <div className="w-full border-t border-line my-2"></div>

                  <div className="w-full space-y-2">
                    <button
                      onClick={handleOverwriteSchedule}
                      className="w-full py-3 bg-danger-tint text-danger font-bold rounded-xl hover:bg-danger-tint border border-danger/30 transition-colors"
                    >
                      지우고 새로 만들기
                    </button>
                    <p className="text-xs text-ink-soft">
                      끝나지 않은 경기만 지워집니다. 끝난 경기 기록은 남습니다.
                    </p>
                  </div>

                  <button
                    onClick={() => setShowScheduleConfirm(false)}
                    className="px-4 h-11 text-sm text-ink-soft hover:text-ink underline"
                  >
                    취소
                  </button>
                </div>
              </div>
            </div>
          )}

        </>
      )}
    </div>
  );
};