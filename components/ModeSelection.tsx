import React from 'react';
import { useApp } from '../context/AppContext';
import { Database, User, Sheet, Github, Heart } from 'lucide-react';

const GITHUB_URL = 'https://github.com/HouuYa/tennis-mate';

export const ModeSelection = () => {
    const { switchMode } = useApp();

    return (
        <div className="flex flex-col items-center justify-center min-h-screen p-6 space-y-8 bg-slate-950 text-slate-100">
            <div className="text-center space-y-2">
                <h1 className="text-3xl font-black italic tracking-tighter text-tennis-green">
                    TENNIS MATE
                </h1>
                <p className="text-slate-400">기록을 어디에 남길까요?</p>
            </div>

            <div className="grid gap-4 w-full max-w-sm">
                <button
                    onClick={() => switchMode('LOCAL')}
                    className="flex items-center p-6 bg-slate-900 border border-slate-800 rounded-2xl hover:border-tennis-green hover:bg-slate-800 transition-all group"
                >
                    <div className="p-3 mr-4 rounded-full bg-slate-800 text-tennis-green group-hover:bg-tennis-green group-hover:text-slate-900 transition-colors">
                        <User size={24} />
                    </div>
                    <div className="text-left">
                        <h3 className="font-bold text-lg">이 폰에만 저장</h3>
                        <p className="text-sm text-slate-300">바로 시작, 가입 불필요</p>
                        <p className="text-xs text-slate-400 mt-1">Guest Mode</p>
                    </div>
                </button>

                <button
                    onClick={() => switchMode('GOOGLE_SHEETS')}
                    className="flex items-center p-6 bg-slate-900 border border-slate-800 rounded-2xl hover:border-tennis-green hover:bg-slate-800 transition-all group"
                >
                    <div className="p-3 mr-4 rounded-full bg-slate-800 text-emerald-400 group-hover:bg-emerald-400 group-hover:text-slate-900 transition-colors">
                        <Sheet size={24} />
                    </div>
                    <div className="text-left">
                        <h3 className="font-bold text-lg">내 구글 시트에 저장</h3>
                        <p className="text-sm text-slate-300">무료, 기록을 직접 보관하고 관리</p>
                        <p className="text-xs text-slate-400 mt-1">Google Sheets Mode</p>
                    </div>
                </button>

                <button
                    onClick={() => switchMode('CLOUD')}
                    className="flex items-center p-6 bg-slate-900 border border-slate-800 rounded-2xl hover:border-tennis-green hover:bg-slate-800 transition-all group"
                >
                    <div className="p-3 mr-4 rounded-full bg-slate-800 text-blue-400 group-hover:bg-blue-400 group-hover:text-slate-900 transition-colors">
                        <Database size={24} />
                    </div>
                    <div className="text-left">
                        <h3 className="font-bold text-lg">모임 기록 함께 보기</h3>
                        <p className="text-sm text-slate-300">이 앱을 쓰는 누구나 보고 고칠 수 있는 공용 기록</p>
                        <p className="text-xs text-slate-400 mt-1">Cloud Mode</p>
                    </div>
                </button>
            </div>

            {/* Footer with GitHub link */}
            <div className="mt-8 pt-6 border-t border-slate-800 flex flex-col items-center gap-3">
                <a
                    href={GITHUB_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2 text-slate-400 hover:text-white transition-colors text-sm"
                >
                    <Github size={18} />
                    <span>GitHub에서 보기</span>
                </a>
                <p className="text-xs text-slate-400 flex items-center gap-1">
                    <Heart size={10} className="text-red-500" />
                    테니스를 좋아하는 분들을 위해 만들었습니다
                </p>
            </div>
        </div>
    );
};
