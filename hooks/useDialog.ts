import { useEffect, useRef } from 'react';

const FOCUSABLE = 'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]';

/**
 * 화면을 덮는 창의 키보드·화면 낭독기 처리: 열리면 창으로 초점을 옮기고, Tab이 창 밖으로 나가지 않게 하며,
 * Escape로 닫고, 닫히면 원래 자리로 초점을 돌려준다. 돌려받은 ref를 창의 가장 바깥 요소에 단다.
 */
export const useDialog = (onClose: () => void) => {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const opener = document.activeElement as HTMLElement | null;
    dialog.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      // 창 위에 또 창이 열려 있으면 맨 위 창만 반응한다
      const dialogs = document.querySelectorAll('[role="dialog"]');
      if (dialogs[dialogs.length - 1] !== dialog) return;
      if (e.key === 'Escape') return close.current();
      if (e.key !== 'Tab') return;
      const items = [...dialog.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(el => el.offsetParent !== null);
      const first = items[0], last = items[items.length - 1];
      const at = document.activeElement;
      if (!first) e.preventDefault();
      else if (e.shiftKey && (at === first || at === dialog)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (at === last || !dialog.contains(at))) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      opener?.focus?.();
    };
  }, []);

  return ref;
};
