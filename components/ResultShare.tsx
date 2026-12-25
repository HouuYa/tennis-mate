import React, { useState } from 'react';
import { Copy, Send } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { Match, Player } from '../types';
import { buildResultText, ShareContent } from '../utils/shareText';

interface Props {
  when: string;
  place?: string;
  ranked: Player[];
  players: Player[];
  matches: Match[];
  initialContent?: ShareContent;
}

const OPTIONS: { key: ShareContent; label: string }[] = [
  { key: 'ALL', label: '모두' },
  { key: 'RANKING', label: '순위만' },
  { key: 'MATCHES', label: '경기만' },
];

/** 메신저에 붙여 넣을 결과를 미리 보고 복사하거나 바로 보낸다 */
export const ResultShare: React.FC<Props> = ({ initialContent = 'ALL', ...props }) => {
  const { showToast } = useToast();
  const [content, setContent] = useState<ShareContent>(initialContent);
  const text = buildResultText({ ...props, content });

  const copy = () => navigator.clipboard.writeText(text).then(
    () => showToast('복사했습니다. 채팅방에 붙여 넣으세요.', 'success'),
    () => showToast('복사하지 못했습니다. 위 내용을 길게 눌러 직접 복사해 주세요.', 'error')
  );

  const send = () => navigator.share({ text }).catch((error: Error) => {
    if (error.name !== 'AbortError') showToast('보내지 못했습니다. 복사해서 붙여 넣어 주세요.', 'error');
  });

  return (
    <div className="space-y-3">
      <div className="flex bg-sunken p-1 rounded-xl" role="group" aria-label="보낼 내용">
        {OPTIONS.map(o => (
          <button
            key={o.key}
            onClick={() => setContent(o.key)}
            aria-pressed={content === o.key}
            className={`flex-1 h-11 rounded-lg text-sm font-bold ${content === o.key ? 'bg-surface text-ink ring-1 ring-line' : 'text-ink-mute hover:text-ink'}`}
          >
            {o.label}
          </button>
        ))}
      </div>
      <pre className="font-sans text-sm leading-relaxed text-ink whitespace-pre-wrap [overflow-wrap:anywhere] bg-sunken rounded-xl p-4 max-h-72 overflow-y-auto">{text}</pre>
      <div className="flex gap-2">
        <button onClick={copy} className="flex-1 h-12 rounded-xl bg-court text-white font-bold flex items-center justify-center gap-2 hover:bg-court-deep">
          <Copy size={16} /> 결과 복사
        </button>
        {'share' in navigator && (
          <button onClick={send} className="flex-1 h-12 rounded-xl border border-line-strong text-ink font-bold flex items-center justify-center gap-2 hover:bg-sunken">
            <Send size={16} /> 바로 보내기
          </button>
        )}
      </div>
    </div>
  );
};
