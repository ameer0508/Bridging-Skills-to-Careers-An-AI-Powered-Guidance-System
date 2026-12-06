/* eslint-disable react-refresh/only-export-components */
import React, { createContext, useContext, useState, useCallback } from 'react';
import { Portal } from '../../primitives/Portal';
import { Icon } from '../../primitives/Icon';

export type ToastVariant = 'success' | 'error' | 'warning' | 'info';

export interface ToastMessage {
  id: string;
  variant?: ToastVariant;
  message: React.ReactNode;
  duration?: number;
  action?: ToastAction;
}

/** A single button on the toast, e.g. Undo. Clicking it runs `onClick` and closes the toast. */
export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastOptions {
  variant?: ToastVariant;
  type?: ToastVariant;
  message: React.ReactNode;
  duration?: number;
  action?: ToastAction;
}

interface ToastContextProps {
  toast: (options: ToastOptions) => void;
  addToast: (options: ToastOptions) => void;
  success: (message: React.ReactNode) => void;
  error: (message: React.ReactNode) => void;
}

const ToastContext = createContext<ToastContextProps | undefined>(undefined);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const removeToast = useCallback((id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  const addToast = useCallback(
    ({ variant, type, message, duration, action }: ToastOptions) => {
      const activeVariant = variant || type || 'info';
      const id = Math.random().toString(36).substring(2, 9);
      // A toast with an action (Undo) stays a little longer so there is time to use it
      duration = duration ?? (action ? 8000 : 4000);
      setToasts(prev => [...prev.slice(-2), { id, variant: activeVariant, message, duration, action }]);

      if (duration > 0 && activeVariant !== 'error') {
        setTimeout(() => {
          removeToast(id);
        }, duration);
      }
    },
    [removeToast]
  );

  const success = useCallback((msg: React.ReactNode) => addToast({ variant: 'success', message: msg }), [addToast]);
  const error = useCallback((msg: React.ReactNode) => addToast({ variant: 'error', message: msg, duration: 0 }), [addToast]);

  return (
    <ToastContext.Provider value={{ toast: addToast, addToast, success, error }}>
      {children}
      <Portal>
        <div
          role="status"
          aria-live="polite"
          className="sb-ui fixed bottom-20 left-4 right-4 z-[var(--z-toast)] flex flex-col gap-2 pointer-events-none sm:left-auto sm:w-full sm:max-w-sm md:bottom-4"
        >
          {toasts.map(t => (
            <ToastItem key={t.id} toast={t} onClose={() => removeToast(t.id)} />
          ))}
        </div>
      </Portal>
    </ToastContext.Provider>
  );
};

const ToastItem: React.FC<{ toast: ToastMessage; onClose: () => void }> = ({ toast, onClose }) => {
  const variantStyles: Record<ToastVariant, { bg: string; border: string; text: string }> = {
    info: {
      bg: 'bg-white',
      border: 'border-[var(--color-status-info-border)]',
      text: 'text-[var(--color-status-info-text)]',
    },
    success: {
      bg: 'bg-white',
      border: 'border-[var(--color-status-success-border)]',
      text: 'text-[var(--color-status-success-text)]',
    },
    warning: {
      bg: 'bg-white',
      border: 'border-[var(--color-status-warning-border)]',
      text: 'text-[var(--color-status-warning-text)]',
    },
    error: {
      bg: 'bg-white',
      border: 'border-[var(--color-status-error-border)]',
      text: 'text-[var(--color-status-error-text)]',
    },
  };

  const style = variantStyles[toast.variant || 'info'];

  return (
    <div
      className={`sb-toast pointer-events-auto flex items-center justify-between gap-3 rounded-[10px] border p-3.5 text-sm font-medium text-sb-ink shadow-[0_4px_16px_rgb(15_23_42/0.08)] ${style.bg} ${style.border}`}
    >
      <div className="flex items-center gap-2.5">
        <span className={style.text}>
          <Icon size="sm">
            <circle cx="12" cy="12" r="10" />
          </Icon>
        </span>
        <div>{toast.message}</div>
      </div>
      {toast.action && (
        <button
          type="button"
          onClick={() => {
            toast.action?.onClick();
            onClose();
          }}
          className="shrink-0 rounded-md px-2 py-1 text-sm font-semibold text-sb-accent hover:bg-sb-accent-soft"
        >
          {toast.action.label}
        </button>
      )}
      <button
        type="button"
        onClick={onClose}
        className="shrink-0 rounded-md p-1 text-sb-muted hover:text-sb-ink"
        aria-label="Dismiss toast"
      >
        <Icon size={12}>
          <line x1="18" y1="6" x2="6" y2="18" />
          <line x1="6" y1="6" x2="18" y2="18" />
        </Icon>
      </button>
    </div>
  );
};

export const useToast = () => {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
};
