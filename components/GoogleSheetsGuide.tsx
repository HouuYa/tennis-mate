import React, { useState } from 'react';
import { X, Copy, Check } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { Dialog } from './Dialog';

interface GoogleSheetsGuideProps {
    onClose: () => void;
}

const APPS_SCRIPT_CODE = `// Tennis Mate - Google Sheets Backend
// Copy this entire code to your Google Apps Script editor

function getOrCreateMatchesSheet() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = spreadsheet.getSheetByName('Matches');

  // If sheet doesn't exist, create it with headers
  if (!sheet) {
    sheet = spreadsheet.insertSheet('Matches');
    sheet.appendRow(['timestamp', 'date', 'duration', 'winner1', 'winner2', 'loser1', 'loser2', 'score', 'winner_score', 'loser_score', 'location']);
  }
  return sheet;
}

function doGet(e) {
  const sheet = getOrCreateMatchesSheet();

  // Get all data excluding header
  const data = sheet.getDataRange().getValues();
  const rows = data.slice(1);

  // Return all matches (newest first)
  return ContentService.createTextOutput(JSON.stringify(rows.reverse()))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  const sheet = getOrCreateMatchesSheet();
  const params = JSON.parse(e.postData.contents);

  sheet.appendRow([
    new Date(), // timestamp
    params.date,
    params.duration,
    params.winner1,
    params.winner2,
    params.loser1,
    params.loser2,
    params.score,
    params.winner_score,
    params.loser_score,
    params.location
  ]);

  return ContentService.createTextOutput(JSON.stringify({result: 'success'}))
    .setMimeType(ContentService.MimeType.JSON);
}`;

export const GoogleSheetsGuide: React.FC<GoogleSheetsGuideProps> = ({ onClose }) => {
    const { showToast } = useToast();
    const [copiedCode, setCopiedCode] = useState(false);
    const [currentStep, setCurrentStep] = useState(1);

    const handleCopyCode = () => {
        navigator.clipboard.writeText(APPS_SCRIPT_CODE).then(
            () => {
                setCopiedCode(true);
                setTimeout(() => setCopiedCode(false), 4000);
            },
            () => showToast('복사하지 못했습니다. 위 코드를 직접 골라 복사해 주세요.', 'error')
        );
    };

    const steps = [
        {
            title: '새 구글 시트 만들기',
            content: (
                <div className="space-y-3">
                    <ol className="list-decimal pl-5 space-y-2"><li><a href="https://sheets.google.com" target="_blank" rel="noopener noreferrer" className="text-court font-bold underline">구글 시트</a>를 엽니다.</li><li><strong className="text-ink">빈 스프레드시트</strong>(Blank)를 누릅니다.</li><li>알아보기 쉬운 이름을 붙입니다. 예: 테니스 기록</li></ol>
                </div>
            )
        },
        {
            title: 'Apps Script 열기',
            content: (
                <div className="space-y-3">
                    <ol className="list-decimal pl-5 space-y-2"><li>시트 위쪽 메뉴에서 <strong className="text-ink">확장 프로그램</strong>(Extensions)을 누릅니다.</li><li><strong className="text-ink">Apps Script</strong>를 고릅니다.</li><li>새 탭에 편집기가 열립니다.</li></ol>
                    <img src="/guide/step2-apps-script-menu.png" alt="확장 프로그램 메뉴 안의 Apps Script" className="w-full rounded-lg border border-line" />
                </div>
            )
        },
        {
            title: '코드 붙여 넣기',
            content: (
                <div className="space-y-3">
                    <ol className="list-decimal pl-5 space-y-2"><li>편집기에 있던 코드를 모두 지웁니다.</li><li>아래 코드를 복사해 붙여 넣고 저장합니다.</li></ol>
                    <div>
                        <pre className="bg-sunken rounded-xl p-4 text-xs overflow-x-auto max-h-56">
                            {APPS_SCRIPT_CODE}
                        </pre>
                        <button
                            onClick={handleCopyCode}
                            className="mt-2 w-full h-12 border border-line-strong rounded-xl flex items-center justify-center gap-2 font-bold hover:border-court hover:text-court transition-colors"
                        >
                            {copiedCode ? <Check size={16} /> : <Copy size={16} />}
                            {copiedCode ? '복사했습니다' : '코드 복사'}
                        </button>
                    </div>
                </div>
            )
        },
        {
            title: '웹 앱으로 배포하기',
            content: (
                <div className="space-y-3">
                    <ol className="list-decimal pl-5 space-y-2"><li>오른쪽 위 <strong className="text-ink">배포</strong>(Deploy)를 누르고 <strong className="text-ink">새 배포</strong>(New deployment)를 고릅니다.</li><li>톱니바퀴를 눌러 <strong className="text-ink">웹 앱</strong>(Web app)을 고릅니다.</li><li>실행 계정(Execute as)은 <strong className="text-ink">나</strong>(Me), 액세스 권한(Who has access)은 <strong className="text-ink">모든 사용자</strong>(Anyone)로 둡니다.</li><li><strong className="text-ink">배포</strong>를 누릅니다.</li></ol>
                    <img src="/guide/step4-deploy-menu.png" alt="배포 메뉴" className="w-full rounded-lg border border-line" />
                    <img src="/guide/step4-deploy-settings.png" alt="배포 설정" className="w-full rounded-lg border border-line" />
                </div>
            )
        },
        {
            title: '웹 앱 주소 복사하기',
            content: (
                <div className="space-y-3">
                    <ol className="list-decimal pl-5 space-y-2"><li>권한을 물으면 <strong className="text-ink">액세스 승인</strong>(Authorize access)을 누르고 안내를 따릅니다.</li><li>배포가 끝나면 나오는 <strong className="text-ink">웹 앱 URL</strong>을 복사합니다.</li></ol>
                    <img src="/guide/step5-copy-url.png" alt="웹 앱 URL 복사" className="w-full rounded-lg border border-line" />
                    <p>주소는 이런 모양입니다.</p>
                    <code className="block bg-sunken rounded-lg p-3 text-xs break-all">https://script.google.com/macros/s/AKfy...xyz/exec</code>
                </div>
            )
        },
        {
            title: 'Tennis Mate에 연결하기',
            content: (
                <div className="space-y-3">
                    <ol className="list-decimal pl-5 space-y-2"><li>이 안내를 닫고 복사한 주소를 <strong className="text-ink">웹 앱 주소</strong> 칸에 붙여 넣습니다.</li><li><strong className="text-ink">연결하기</strong>를 누릅니다.</li></ol>
                    <p>폰에서 쓰려면 주소를 카카오톡이나 메모로 자신에게 보낸 뒤 폰에서 붙여 넣으세요. 한 번 연결하면 다음부터는 바로 쓸 수 있습니다.</p>
                </div>
            )
        }
    ];

    return (
        <Dialog label="구글 시트 연결 방법" onClose={onClose} className="bg-paper overflow-y-auto">
            <div className="max-w-md mx-auto px-5 pt-4 pb-8">
                <div className="flex items-center justify-between">
                    <p role="status" className="text-sm text-ink-soft">{steps.length}단계 중 {currentStep}단계</p>
                    <button onClick={onClose} aria-label="닫기" className="w-11 h-11 -mr-3 flex items-center justify-center rounded-lg text-ink-mute hover:bg-sunken">
                        <X size={20} />
                    </button>
                </div>
                <div className="mt-1 h-1.5 bg-line rounded-full overflow-hidden">
                    <div className="bg-court h-full transition-all duration-300" style={{ width: `${(currentStep / steps.length) * 100}%` }} />
                </div>

                <h2 className="mt-6 text-2xl">{steps[currentStep - 1].title}</h2>
                {currentStep === 1 && (
                    <p className="mt-3 bg-warn-tint text-warn rounded-xl p-3 text-sm">
                        PC에서 진행하세요. 구글 시트 모바일 앱에는 Apps Script 메뉴가 없습니다.
                    </p>
                )}
                <div className="mt-5 text-ink-soft">{steps[currentStep - 1].content}</div>

                <div className="flex gap-3 mt-8">
                    {currentStep > 1 && (
                        <button onClick={() => setCurrentStep(currentStep - 1)} className="h-12 px-6 bg-sunken font-bold rounded-xl hover:bg-line transition-colors">
                            이전
                        </button>
                    )}
                    <button
                        onClick={() => currentStep < steps.length ? setCurrentStep(currentStep + 1) : onClose()}
                        className="flex-1 h-12 bg-court text-white font-bold rounded-xl hover:bg-court-deep transition-colors"
                    >
                        {currentStep < steps.length ? '다음' : '주소 붙여 넣으러 가기'}
                    </button>
                </div>
            </div>
        </Dialog>
    );
};
