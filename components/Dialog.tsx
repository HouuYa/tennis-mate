import React from 'react';
import { useDialog } from '../hooks/useDialog';

interface Props {
  label: string;
  onClose: () => void;
  className: string;
  children: React.ReactNode;
}

/** 화면을 덮는 창의 바깥 틀 */
export const Dialog: React.FC<Props> = ({ label, onClose, className, children }) => {
  const ref = useDialog(onClose);
  return (
    <div ref={ref} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1} className={`fixed inset-0 !mt-0 z-50 outline-none ${className}`}>
      {children}
    </div>
  );
};
