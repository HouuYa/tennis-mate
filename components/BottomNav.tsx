import React from 'react';
import { Tab } from '../types';
import { Users, Activity, BarChart2, MessageCircle } from 'lucide-react';

interface Props {
  activeTab: Tab;
  setTab: (t: Tab) => void;
}

const TABS = [
  { tab: Tab.PLAYERS, label: '선수', Icon: Users },
  { tab: Tab.MATCHES, label: '경기', Icon: Activity },
  { tab: Tab.FEED, label: '소식', Icon: MessageCircle },
  { tab: Tab.STATS, label: '기록', Icon: BarChart2 },
];

export const BottomNav: React.FC<Props> = ({ activeTab, setTab }) => (
  <nav className="fixed bottom-0 left-0 right-0 bg-surface border-t border-line px-2 pt-1.5 safe-area-pb z-40">
    <div className="grid grid-cols-4 max-w-md mx-auto">
      {TABS.map(({ tab, label, Icon }) => {
        const active = activeTab === tab;
        return (
          <button
            key={tab}
            onClick={() => setTab(tab)}
            aria-current={active ? 'page' : undefined}
            className={`flex flex-col items-center gap-0.5 py-1 rounded-lg text-xs transition-colors ${active ? 'text-court font-bold' : 'text-ink-mute font-medium hover:text-ink'}`}
          >
            <span className={`flex items-center justify-center w-14 h-8 rounded-full transition-colors ${active ? 'bg-court-tint' : ''}`}>
              <Icon size={21} strokeWidth={active ? 2.4 : 1.9} />
            </span>
            {label}
          </button>
        );
      })}
    </div>
  </nav>
);
