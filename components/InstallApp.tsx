import React, { useState, useSyncExternalStore } from 'react';
import { SquarePlus } from 'lucide-react';
import { Dialog } from './Dialog';
import { getInstallGuide, getInstallPrompt, isInstalled, showInstallPrompt, subscribeInstallPrompt } from '../utils/install';

const STEPS = {
  'in-app': ['화면 구석의 메뉴에서 다른 브라우저로 열기를 누릅니다.', '열린 브라우저에서 이 버튼을 다시 누릅니다.'],
  ios: ['사파리의 공유 버튼을 누릅니다. 보이지 않으면 점 세 개(⋯) 메뉴 안에 있습니다.', "목록을 내려 '홈 화면에 추가'를 누릅니다.", "오른쪽 위 '추가'를 누릅니다."],
  android: ['브라우저의 메뉴(⋮ 또는 ≡)를 엽니다.', "'홈 화면에 추가'나 '앱 설치'를 누릅니다."],
};

/** 홈 화면에 추가 버튼. 이미 추가했거나 추가할 방법이 없는 기기에서는 보이지 않는다. */
export const InstallApp: React.FC = () => {
  const prompt = useSyncExternalStore(subscribeInstallPrompt, getInstallPrompt);
  const [showGuide, setShowGuide] = useState(false);
  const guide = getInstallGuide(navigator.userAgent, navigator.maxTouchPoints);

  if (isInstalled() || (!prompt && !guide)) return null;

  return (
    <>
      <button
        onClick={() => prompt ? showInstallPrompt() : setShowGuide(true)}
        className="self-start h-11 flex items-center gap-2 text-sm font-bold text-court hover:text-court-deep transition-colors"
      >
        <SquarePlus size={18} /> 홈 화면에 추가
      </button>

      {showGuide && guide && (
        <Dialog label="홈 화면에 추가하기" onClose={() => setShowGuide(false)} className="flex items-center justify-center bg-ink/40 p-4">
          <div className="bg-surface rounded-2xl w-full max-w-md max-h-full overflow-y-auto p-6 space-y-4">
            <h3 className="text-xl font-bold text-ink">홈 화면에 추가하기</h3>
            {guide === 'in-app' && <p className="text-sm text-ink-soft">다른 앱 안에서 연 화면에서는 추가할 수 없습니다.</p>}
            <ol className="list-decimal pl-5 space-y-2 text-ink">
              {STEPS[guide].map(step => <li key={step}>{step}</li>)}
            </ol>
            {guide === 'ios' && (
              <p className="text-sm text-warn bg-warn-tint rounded-xl p-3">
                아이폰은 사파리와 홈 화면 앱의 기록을 따로 보관합니다. '이 폰에만 저장'한 기록이 있으면 기록 탭에서 백업 파일을 저장한 뒤, 홈 화면에서 연 앱에서 가져오세요.
              </p>
            )}
            <button onClick={() => setShowGuide(false)} className="w-full h-12 bg-court text-white font-bold rounded-xl hover:bg-court-deep">
              확인
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
};
