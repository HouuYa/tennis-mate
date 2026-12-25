import React from 'react';
import { useToast } from '../context/ToastContext';
import { CheckCircle, XCircle, AlertTriangle, Info, X } from 'lucide-react';
import { ToastType } from '../types';

const getToastStyles = (type: ToastType) => {
  switch (type) {
    case 'success':
      return {
        bg: 'bg-court-tint border-court/30',
        icon: <CheckCircle size={18} className="text-court" />,
        text: 'text-ink'
      };
    case 'error':
      return {
        bg: 'bg-danger-tint border-danger/30',
        icon: <XCircle size={18} className="text-danger" />,
        text: 'text-ink'
      };
    case 'warning':
      return {
        bg: 'bg-warn-tint border-warn/30',
        icon: <AlertTriangle size={18} className="text-warn" />,
        text: 'text-ink'
      };
    case 'info':
    default:
      return {
        bg: 'bg-surface border-line-strong',
        icon: <Info size={18} className="text-info" />,
        text: 'text-ink'
      };
  }
};

export const ToastContainer: React.FC = () => {
  const { toasts, removeToast } = useToast();

  if (toasts.length === 0) return null;

  return (
    <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[110] flex flex-col gap-2 w-[90%] max-w-md pointer-events-none" role="status" aria-live="polite" aria-atomic="true">
      {toasts.map((toast) => {
        const styles = getToastStyles(toast.type);
        return (
          <div
            key={toast.id}
            className={`${styles.bg} ${styles.text} border rounded-xl px-4 py-3 shadow-[0_8px_24px_-12px_rgba(36,34,30,0.35)] flex items-start gap-3 animate-in fade-in slide-in-from-top-4 duration-300 pointer-events-auto`}
          >
            <span className="mt-0.5 shrink-0">{styles.icon}</span>
            <p className="flex-1 text-sm leading-relaxed">{toast.message}</p>
            <button
              onClick={() => removeToast(toast.id)}
              aria-label="알림 닫기"
              className="shrink-0 p-3 -m-2 hover:bg-ink/5 rounded transition-colors"
            >
              <X size={16} className="opacity-60" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
