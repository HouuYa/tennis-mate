import React, { useState, useEffect, useRef } from 'react';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import { Send, MessageSquare, Copy, Share2, User } from 'lucide-react';
import { FeedMessage } from '../types';

export const LiveFeed: React.FC = () => {
  const { feed, postAnnouncement, activeMatch, players } = useApp();
  const { showToast } = useToast();
  const [inputText, setInputText] = useState('');
  
  // Author selection state
  const [selectedAuthorId, setSelectedAuthorId] = useState<string>('');
  const [customAuthorName, setCustomAuthorName] = useState('');
  const [isCustomMode, setIsCustomMode] = useState(false);

  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [feed]);

  // Set default author
  useEffect(() => {
    if (!selectedAuthorId && !isCustomMode && players.length > 0) {
      setSelectedAuthorId(players[0].id);
    }
  }, [players, selectedAuthorId, isCustomMode]);

  const handleAuthorChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const val = e.target.value;
    if (val === 'custom') {
      setIsCustomMode(true);
      setSelectedAuthorId('');
    } else {
      setIsCustomMode(false);
      setSelectedAuthorId(val);
    }
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (inputText.trim()) {
      let authorName = '게스트';
      
      if (isCustomMode) {
        authorName = customAuthorName.trim() || '게스트';
      } else {
        authorName = players.find(p => p.id === selectedAuthorId)?.name || '게스트';
      }

      postAnnouncement(inputText.trim(), authorName);
      setInputText('');
    }
  };

  const copyStatusToClipboard = () => {
    const active = activeMatch 
      ? `진행 중인 경기:\n${players.find(p => p.id === activeMatch.teamA.player1Id)?.name} & ${players.find(p => p.id === activeMatch.teamA.player2Id)?.name} VS ${players.find(p => p.id === activeMatch.teamB.player1Id)?.name} & ${players.find(p => p.id === activeMatch.teamB.player2Id)?.name}`
      : "진행 중인 경기가 없습니다.";

    const lastMsg = feed.length > 0 ? `\n\n최근 소식: ${feed[feed.length - 1].content}` : "";
    
    const text = `[TENNIS MATE 경기 현황]\n${active}${lastMsg}`;

    navigator.clipboard.writeText(text);
    showToast("경기 현황을 복사했습니다. 단체 채팅방에 붙여 넣으세요.", "success");
  };

  const getMessageStyle = (type: FeedMessage['type']) => {
    switch (type) {
      case 'MATCH_START':
        return 'bg-court-tint border-court/30 text-ink';
      case 'MATCH_END':
        return 'bg-sunken border-line text-ink';
      case 'ANNOUNCEMENT':
        return 'bg-surface border-line text-ink';
      default:
        return 'border-transparent text-ink-mute text-sm text-center';
    }
  };

  return (
    <div className="flex flex-col h-[calc(100dvh-170px-env(safe-area-inset-bottom))] relative">
      <div className="flex-1 overflow-y-auto space-y-3 pb-4 no-scrollbar">
        <h2 className="text-2xl pb-2">오늘의 소식</h2>
        
        {feed.map((msg) => (
          <div key={msg.id} className={`flex flex-col ${msg.type === 'SYSTEM' ? 'items-center' : 'items-start'}`}>
            <div 
              className={`max-w-[85%] rounded-xl px-4 py-3 border ${getMessageStyle(msg.type)} `}
            >
              {msg.type === 'ANNOUNCEMENT' && (
                <div className="text-xs font-bold text-court mb-1 flex items-center gap-1">
                   <MessageSquare size={10} /> {msg.author || '게스트'}
                </div>
              )}
              <div className="whitespace-pre-wrap">{msg.content}</div>
              <div className="text-xs text-right mt-1 text-ink-mute">
                {new Date(msg.timestamp).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })}
              </div>
            </div>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      {/* Floating Action for Sharing */}
      <div className="absolute top-0 right-0 z-10">
        <button 
          onClick={copyStatusToClipboard}
          className="bg-surface text-court p-3 rounded-full border border-line hover:bg-sunken"
          title="경기 현황 복사"
          aria-label="경기 현황 복사"
        >
          <Share2 size={20} />
        </button>
      </div>

      {/* Input Area */}
      <div className="pt-3 border-t border-line space-y-2">
        
        {/* Author Selection */}
        <div className="flex flex-wrap items-center gap-2">
          <User size={14} className="text-ink-mute" />
          <span className="text-xs text-ink-mute">작성자</span>
          
          <select 
            value={isCustomMode ? 'custom' : selectedAuthorId}
            onChange={handleAuthorChange}
            aria-label="작성자"
            className="min-w-0 max-w-[60%] h-11 bg-surface text-ink text-base border border-line rounded-lg px-2 outline-none focus:border-court"
          >
            {players.map(p => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
            <option value="custom">✎ 직접 입력</option>
          </select>

          {isCustomMode && (
            <input 
              type="text"
              placeholder="이름"
              aria-label="작성자 이름"
              value={customAuthorName}
              onChange={(e) => setCustomAuthorName(e.target.value)}
              className="flex-1 min-w-[100px] bg-surface text-ink text-base placeholder:text-ink-mute border border-line rounded-lg px-2 h-11 outline-none focus:border-court"
              autoFocus
            />
          )}
        </div>

        <form onSubmit={handleSend} className="flex gap-2 relative">
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder="소식을 입력하세요"
            aria-label="소식"
            className="flex-1 bg-surface text-ink min-w-0 pl-4 pr-12 py-3 rounded-full border border-line focus:outline-none focus:border-court placeholder:text-ink-mute"
          />
          <button 
            type="submit" 
            aria-label="소식 올리기"
            className="absolute right-[3px] inset-y-[3px] w-11 flex items-center justify-center bg-court text-white rounded-full transition-transform"
            disabled={!inputText.trim()}
          >
            <Send size={18} />
          </button>
        </form>
      </div>
    </div>
  );
};