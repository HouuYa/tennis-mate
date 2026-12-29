import React from 'react';
import { useApp } from '../context/AppContext';
import { ChevronRight, Database, Github, Sheet, Smartphone } from 'lucide-react';
import { Wordmark } from './Wordmark';
import { InstallApp } from './InstallApp';

const GITHUB_URL = 'https://github.com/HouuYa/tennis-mate';

const MODES = [
    { mode: 'LOCAL', Icon: Smartphone, title: '이 폰에만 저장', desc: '가입 없이 바로 시작합니다.' },
    { mode: 'GOOGLE_SHEETS', Icon: Sheet, title: '내 구글 시트에 저장', desc: '무료입니다. 기록을 직접 보관하고 관리합니다.' },
    { mode: 'CLOUD', Icon: Database, title: '모임 기록 함께 보기', desc: '이 앱을 쓰는 누구나 보고 고칠 수 있는 공용 기록입니다.' },
] as const;

export const ModeSelection = () => {
    const { switchMode } = useApp();

    return (
        <div className="min-h-screen flex flex-col max-w-md mx-auto px-5 pt-14 pb-6">
            <Wordmark />
            <h1 className="mt-10 text-[1.75rem] leading-snug">
                모두가 고르게 뛰는
                <br />
                대진표를 만듭니다
            </h1>
            <p className="mt-3 text-ink-soft">먼저 기록을 남길 곳을 고르세요. 나중에 바꿀 수 있습니다.</p>

            <div className="mt-8 bg-surface border border-line rounded-2xl divide-y divide-line overflow-hidden">
                {MODES.map(({ mode, Icon, title, desc }) => (
                    <button
                        key={mode}
                        onClick={() => switchMode(mode)}
                        className="w-full flex items-center gap-4 px-4 py-5 text-left hover:bg-court-tint focus-visible:-outline-offset-2 transition-colors"
                    >
                        <Icon size={24} strokeWidth={1.8} className="shrink-0 text-court" />
                        <span className="flex-1 min-w-0">
                            <span className="block font-bold">{title}</span>
                            <span className="block mt-0.5 text-sm text-ink-soft">{desc}</span>
                        </span>
                        <ChevronRight size={18} className="shrink-0 text-ink-mute" />
                    </button>
                ))}
            </div>

            <div className="mt-4 flex flex-col">
                <InstallApp />
            </div>

            <a
                href={GITHUB_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-auto self-start flex items-center gap-2 py-3 text-sm text-ink-mute hover:text-ink transition-colors"
            >
                <Github size={16} /> GitHub에서 보기
            </a>
        </div>
    );
};
