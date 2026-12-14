import React from 'react';
import type { NotificationItem } from '../types/notification';

export interface HighPriorityToastProps {
  toasts: NotificationItem[];
  onDismiss: (id: string) => void;
  onClickToast?: (item: NotificationItem) => void;
}

export const HighPriorityToast: React.FC<HighPriorityToastProps> = ({
  toasts,
  onDismiss,
  onClickToast,
}) => {
  if (toasts.length === 0) {
    return null;
  }

  return (
    <div className="nc-toast-container" aria-live="assertive" data-testid="high-priority-toast-container">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className="nc-toast"
          role="alert"
          data-testid={`high-priority-toast-${toast.id}`}
        >
          <div className="nc-toast-badge">紧急通知</div>
          <div
            className="nc-toast-content"
            onClick={() => onClickToast?.(toast)}
          >
            <div className="nc-toast-title">{toast.title}</div>
            <div className="nc-toast-summary">{toast.summary}</div>
          </div>
          <button
            type="button"
            className="nc-toast-close"
            onClick={() => onDismiss(toast.id)}
            aria-label="关闭提示"
          >
            ✕
          </button>
        </div>
      ))}
    </div>
  );
};
