import React from 'react';
import {
  CheckCircle2,
  AlertCircle,
  X,
  Trash2,
  PlusCircle,
  RotateCcw,
} from 'lucide-react';
import { ToastMessage } from '../types';

interface ToastAlertProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export const ToastAlertContainer: React.FC<ToastAlertProps> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div className="fixed top-5 left-1/2 -translate-x-1/2 z-50 flex flex-col gap-2.5 max-w-lg w-[calc(100%-2rem)] pointer-events-none">
      {toasts.map((toast) => {
        const isDelete = toast.category === 'delete';
        const isTambah = toast.category === 'tambah';
        const isSuccess = toast.type === 'success';
        const isError = toast.type === 'error';
        const isWarning = toast.type === 'warning';

        return (
          <div
            key={toast.id}
            role="alert"
            className={`pointer-events-auto flex flex-col gap-2 p-3.5 sm:p-4 rounded-xl border shadow-lg backdrop-blur-xl transition-all animate-in slide-in-from-top-3 duration-300 ${
              isDelete || isError
                ? 'bg-white/95 dark:bg-[#12241D]/95 border-rose-300 dark:border-rose-500/50 text-[#1E1926] dark:text-[#ECFDF5]'
                : isTambah || isSuccess
                ? 'bg-white/95 dark:bg-[#12241D]/95 border-[#DFD7EB] dark:border-[#10B981]/50 text-[#1E1926] dark:text-[#ECFDF5]'
                : 'bg-white/95 dark:bg-[#12241D]/95 border-[#DFD7EB] dark:border-[#234034] text-[#1E1926] dark:text-[#ECFDF5]'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                {/* Icon badge */}
                <div
                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border ${
                    isDelete || isError
                      ? 'bg-rose-50 dark:bg-rose-500/15 border-rose-200 dark:border-rose-500/30 text-rose-600 dark:text-rose-400'
                      : 'bg-[#FAF8FD] dark:bg-[#182E25] border-[#DFD7EB] dark:border-[#234034] text-[#7C3AED] dark:text-[#34D399]'
                  }`}
                >
                  {isDelete ? (
                    <Trash2 className="w-4 h-4" />
                  ) : isTambah ? (
                    <PlusCircle className="w-4 h-4" />
                  ) : isError ? (
                    <AlertCircle className="w-4 h-4" />
                  ) : isWarning ? (
                    <AlertCircle className="w-4 h-4 text-amber-500" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap mb-0.5">
                    {toast.title && (
                      <h4 className="text-xs sm:text-sm font-bold text-[#1E1926] dark:text-[#ECFDF5] tracking-tight">
                        {toast.title}
                      </h4>
                    )}
                    {isDelete && (
                      <span className="text-[10px] font-bold text-rose-600 dark:text-rose-400">
                        · Hapus Data
                      </span>
                    )}
                    {isTambah && (
                      <span className="text-[10px] font-bold text-[#7C3AED] dark:text-[#34D399]">
                        · Data Ditambahkan
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#635A73] dark:text-[#94B8A8] leading-snug">{toast.message}</p>
                </div>
              </div>

              {/* Close Button */}
              <button
                type="button"
                onClick={() => onDismiss(toast.id)}
                className="text-[#635A73] dark:text-[#94B8A8] hover:text-[#1E1926] dark:hover:text-[#ECFDF5] p-1 rounded-md hover:bg-[#FAF8FD] dark:hover:bg-[#182E25] transition-colors shrink-0 cursor-pointer"
                title="Tutup pemberitahuan"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Optional Action Button (e.g. Undo delete) */}
            {toast.action && (
              <div className="flex justify-end pt-1 border-t border-[#DFD7EB] dark:border-[#234034]">
                <button
                  type="button"
                  onClick={() => {
                    toast.action?.onClick();
                    onDismiss(toast.id);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold bg-[#FAF8FD] dark:bg-[#182E25] hover:bg-[#F5F2FA] dark:hover:bg-[#234034] text-[#7C3AED] dark:text-[#34D399] transition-colors border border-[#DFD7EB] dark:border-[#234034] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{toast.action.label}</span>
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
