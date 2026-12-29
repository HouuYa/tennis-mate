import React from 'react';

interface Props {
  children?: React.ReactNode;
  onClose?: () => void;
}

/** 화면을 그리다 멈추면 빈 화면 대신 안내를 보여 준다 */
export class ErrorScreen extends React.Component<Props, { failed: boolean }> {
  declare props: Props;
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: Error) { console.error('[화면 오류]', error); }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="fixed inset-0 !mt-0 z-50 bg-paper text-ink font-sans flex flex-col items-center justify-center gap-4 p-6 text-center">
        <h2 className="text-xl font-bold">화면을 열지 못했습니다</h2>
        <p className="text-ink-soft">입력한 기록은 이 폰에 그대로 있습니다.<br />인터넷에 연결된 상태에서 새로고침해 주세요.</p>
        <button onClick={() => window.location.reload()} className="h-12 px-6 bg-court text-white font-bold rounded-xl">새로고침</button>
        {this.props.onClose && <button onClick={this.props.onClose} className="h-11 px-6 text-ink-soft">닫기</button>}
      </div>
    );
  }
}
