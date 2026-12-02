import React, { useState } from 'react';
import { Lock, KeyRound, AlertCircle, X, Loader2 } from 'lucide-react';
import { User } from '../types';
import { changeOwnPasswordLocal } from '../utils/auth';

interface UserResetPasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: User;
  onShowToast: (type: 'success' | 'error' | 'info' | 'warning', message: string, title?: string) => void;
  theme?: 'dark' | 'light';
}

export const UserResetPasswordModal: React.FC<UserResetPasswordModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  onShowToast,
  theme = 'dark',
}) => {
  const isDark = theme === 'dark';
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!currentPassword) {
      setErrorMsg('Kata sandi saat ini wajib diisi.');
      return;
    }

    if (!newPassword || newPassword.length < 6) {
      setErrorMsg('Kata sandi baru minimal 6 karakter.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMsg('Konfirmasi kata sandi tidak cocok.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await changeOwnPasswordLocal(currentUser.id, currentPassword, newPassword);
      if (!res.success) {
        setErrorMsg(res.error || 'Gagal memperbarui kata sandi.');
        return;
      }

      onShowToast(
        'success',
        'Kata sandi akun Anda berhasil diperbarui di database.',
        'Kata Sandi Diperbarui'
      );
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal memperbarui kata sandi.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const inputClass = isDark
    ? 'w-full bg-[#091712] border border-[#234034] focus:border-[#10B981] rounded-lg px-3.5 py-2.5 text-xs sm:text-sm text-[#ECFDF5] placeholder:text-[#94B8A8]/55 focus:outline-none focus:ring-2 focus:ring-[#10B981]/20 transition-colors'
    : 'w-full bg-[#FAF8FD] border border-[#DFD7EB] focus:bg-white focus:border-[#7C3AED] rounded-lg px-3.5 py-2.5 text-xs sm:text-sm text-[#1E1926] placeholder:text-[#635A73]/65 focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/15 transition-colors';

  const primaryBtnClass = isDark
    ? 'py-2.5 px-4 rounded-lg bg-[#10B981] hover:bg-[#059669] disabled:opacity-60 text-[#041F15] font-bold text-xs sm:text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer'
    : 'py-2.5 px-4 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-60 text-white font-bold text-xs sm:text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#040E0A]/75 backdrop-blur-sm animate-in fade-in duration-150">
      <div
        className={`border rounded-xl w-full max-w-md overflow-hidden shadow-xl transition-colors duration-300 ${
          isDark
            ? 'bg-[#12241D] border-[#234034] text-[#ECFDF5] fintech-card-dark'
            : 'bg-white border-[#DFD7EB] text-[#1E1926] fintech-card-light'
        }`}
      >
        <div
          className={`flex items-center justify-between px-5 py-4 border-b ${
            isDark ? 'border-[#234034] bg-[#182E25]' : 'border-[#DFD7EB] bg-[#FAF8FD]'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <div
              className={`w-8 h-8 rounded-lg flex items-center justify-center border ${
                isDark
                  ? 'bg-[#12241D] border-[#234034] text-[#34D399]'
                  : 'bg-white border-[#DFD7EB] text-[#7C3AED]'
              }`}
            >
              <KeyRound className="w-4 h-4" />
            </div>
            <div>
              <h3 className={`text-sm font-bold ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
                Ubah Kata Sandi Akun
              </h3>
              <p className={`text-xs ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
                {currentUser.email}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
              isDark
                ? 'text-[#94B8A8] hover:text-[#ECFDF5] hover:bg-[#234034]'
                : 'text-[#635A73] hover:text-[#1E1926] hover:bg-[#DFD7EB]/50'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4">
          {errorMsg && (
            <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs flex items-center gap-2 font-medium">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="space-y-1">
            <label className={`text-xs font-semibold ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
              Kata Sandi Saat Ini
            </label>
            <div className="relative">
              <Lock
                className={`w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 ${
                  isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'
                }`}
              />
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Masukkan kata sandi lama"
                required
                className={`${inputClass} pl-9`}
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className={`text-xs font-semibold ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
              Kata Sandi Baru
            </label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimal 6 karakter"
              required
              className={inputClass}
            />
          </div>

          <div className="space-y-1">
            <label className={`text-xs font-semibold ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
              Ulangi Kata Sandi Baru
            </label>
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Ketik ulang kata sandi baru"
              required
              className={inputClass}
            />
          </div>

          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className={`flex-1 py-2.5 px-3 rounded-lg border font-semibold text-xs transition-colors cursor-pointer ${
                isDark
                  ? 'bg-[#182E25] hover:bg-[#234034] border-[#234034] text-[#94B8A8] hover:text-[#ECFDF5]'
                  : 'bg-[#FAF8FD] hover:bg-[#F5F2FA] border-[#DFD7EB] text-[#635A73] hover:text-[#1E1926]'
              }`}
            >
              Batal
            </button>
            <button type="submit" disabled={isSubmitting} className={`flex-1 ${primaryBtnClass}`}>
              {isSubmitting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <KeyRound className="w-3.5 h-3.5" />
              )}
              <span>Simpan Password</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
