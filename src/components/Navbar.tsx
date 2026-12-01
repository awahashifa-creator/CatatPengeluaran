import React from 'react';
import {
  WalletCards,
  CalendarDays,
  FileText,
  LogOut,
  BarChart3,
  ListTodo,
  Tag,
  Sun,
  Moon,
  Trash2,
  Database,
  ShieldCheck,
  KeyRound,
} from 'lucide-react';
import { formatDateIndonesian, getTodayDateString } from '../utils/formatters';
import { User } from '../types';

interface NavbarProps {
  itemCount: number;
  currentUser: User | null;
  activeMainView: 'expenses' | 'dashboard';
  onChangeMainView: (view: 'expenses' | 'dashboard') => void;
  onClearAll: () => void;
  onExportJson: () => void;
  onExportPdf: () => void;
  onOpenAdminPanel: (tab?: 'reset-password' | 'backup-restore' | 'categories') => void;
  onOpenBackupModal?: () => void;
  onOpenUserResetModal: () => void;
  onLogout: () => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  itemCount,
  currentUser,
  activeMainView,
  onChangeMainView,
  onClearAll,
  onExportPdf,
  onOpenAdminPanel,
  onOpenBackupModal,
  onOpenUserResetModal,
  onLogout,
  theme,
  onToggleTheme,
}) => {
  const isDark = theme === 'dark';
  const todayStr = getTodayDateString();
  const isAdmin = currentUser?.role === 'admin';

  return (
    <header
      className={`sticky top-0 z-30 border-b backdrop-blur-md transition-colors duration-300 ${
        isDark
          ? 'bg-[#091712]/90 border-[#234034] text-[#ECFDF5]'
          : 'bg-white/90 border-[#DFD7EB] text-[#1E1926]'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between flex-wrap gap-3">
        {/* Brand & Date */}
        <div className="flex items-center gap-3">
          <div
            className={`w-9 h-9 rounded-lg flex items-center justify-center font-bold text-base transition-colors duration-200 ${
              isDark
                ? 'bg-[#10B981] text-[#041F15]'
                : 'bg-[#7C3AED] text-white'
            }`}
          >
            <WalletCards className="w-5 h-5" />
          </div>
          <div>
            <h1
              className={`text-base sm:text-lg font-extrabold tracking-tight font-sans whitespace-nowrap leading-tight ${
                isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'
              }`}
            >
              Catat<span className={isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'}>Pengeluaran</span>
            </h1>
            <p
              className={`text-[11px] flex items-center gap-1.5 font-medium tabular-nums ${
                isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'
              }`}
            >
              <CalendarDays className={`w-3 h-3 ${isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'}`} />
              <span>{formatDateIndonesian(todayStr)}</span>
            </p>
          </div>
        </div>

        {/* View Switcher: Catatan vs Dashboard (Only for regular users) */}
        {!isAdmin ? (
          <div
            className={`flex items-center p-1 rounded-lg border text-xs font-semibold transition-colors duration-300 ${
              isDark
                ? 'bg-[#12241D] border-[#234034]'
                : 'bg-[#FAF8FD] border-[#DFD7EB]'
            }`}
          >
            <button
              type="button"
              id="nav-tab-expenses"
              onClick={() => onChangeMainView('expenses')}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 min-h-[34px] rounded-md transition-colors duration-200 cursor-pointer font-bold whitespace-nowrap shrink-0 ${
                activeMainView === 'expenses'
                  ? isDark
                    ? 'bg-[#10B981] hover:bg-[#059669] text-[#041F15]'
                    : 'bg-[#7C3AED] hover:bg-[#6D28D9] text-white'
                  : isDark
                  ? 'text-[#94B8A8] hover:text-[#ECFDF5] hover:bg-[#182E25]'
                  : 'text-[#635A73] hover:text-[#1E1926] hover:bg-white'
              }`}
            >
              <ListTodo className="w-3.5 h-3.5" />
              <span>Pencatatan</span>
            </button>
            <button
              type="button"
              id="nav-tab-dashboard"
              onClick={() => onChangeMainView('dashboard')}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 min-h-[34px] rounded-md transition-colors duration-200 cursor-pointer font-bold whitespace-nowrap shrink-0 ${
                activeMainView === 'dashboard'
                  ? isDark
                    ? 'bg-[#10B981] hover:bg-[#059669] text-[#041F15]'
                    : 'bg-[#7C3AED] hover:bg-[#6D28D9] text-white'
                  : isDark
                  ? 'text-[#94B8A8] hover:text-[#ECFDF5] hover:bg-[#182E25]'
                  : 'text-[#635A73] hover:text-[#1E1926] hover:bg-white'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Dashboard</span>
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <span
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 border ${
                isDark
                  ? 'bg-[#182E25] border-[#234034] text-amber-300'
                  : 'bg-amber-50 border-amber-200 text-amber-800'
              }`}
            >
              <ShieldCheck className="w-4 h-4 text-amber-500" />
              <span>Mode Administrator</span>
            </span>
          </div>
        )}

        {/* Actions & User Profile */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* Dark / Light Mode Switcher */}
          <button
            type="button"
            id="btn-toggle-theme"
            onClick={onToggleTheme}
            className={`min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors duration-200 cursor-pointer whitespace-nowrap shrink-0 ${
              isDark
                ? 'bg-[#12241D] border-[#234034] hover:bg-[#182E25] text-[#ECFDF5]'
                : 'bg-white border-[#DFD7EB] hover:bg-[#FAF8FD] text-[#1E1926]'
            }`}
            title={isDark ? 'Ganti ke Mode Terang' : 'Ganti ke Mode Gelap'}
          >
            {isDark ? (
              <>
                <Sun className="w-3.5 h-3.5 text-amber-400" />
                <span className="hidden sm:inline font-semibold">Terang</span>
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5 text-[#7C3AED]" />
                <span className="hidden sm:inline font-semibold">Gelap</span>
              </>
            )}
          </button>

          {/* Backup Button for Regular User */}
          {!isAdmin && onOpenBackupModal && (
            <button
              id="btn-backup-user-nav"
              type="button"
              onClick={onOpenBackupModal}
              className={`min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors duration-200 cursor-pointer whitespace-nowrap shrink-0 ${
                isDark
                  ? 'bg-[#12241D] hover:bg-[#182E25] border-[#234034] text-[#ECFDF5]'
                  : 'bg-white hover:bg-[#FAF8FD] border-[#DFD7EB] text-[#1E1926]'
              }`}
              title="Cadangkan & Pulihkan Data Sistem (Backup / Restore JSON)"
            >
              <Database className={`w-3.5 h-3.5 ${isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'}`} />
              <span className="hidden sm:inline">Backup</span>
            </button>
          )}

          {/* Export PDF Button (Only for regular user) */}
          {!isAdmin && itemCount > 0 && (
            <button
              id="btn-export-pdf-nav"
              type="button"
              onClick={onExportPdf}
              className={`min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg border transition-colors duration-200 cursor-pointer whitespace-nowrap shrink-0 ${
                isDark
                  ? 'bg-[#182E25] hover:bg-[#10B981]/20 border-[#234034] text-[#34D399]'
                  : 'bg-[#F5F2FA] hover:bg-[#EDE9FE] border-[#DFD7EB] text-[#7C3AED]'
              }`}
              title="Ekspor Laporan PDF"
            >
              <FileText className={`w-3.5 h-3.5 ${isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'}`} />
              <span className="hidden sm:inline">Ekspor PDF</span>
            </button>
          )}

          {/* User Menu / Role Tools */}
          {currentUser && (
            <div
              className={`flex items-center gap-1 rounded-lg border p-0.5 transition-colors duration-300 ${
                isDark
                  ? 'bg-[#12241D] border-[#234034]'
                  : 'bg-[#FAF8FD] border-[#DFD7EB]'
              }`}
            >
              {/* User badge */}
              <div className="flex items-center gap-2 px-2 py-0.5">
                <div
                  className={`w-6 h-6 rounded-md flex items-center justify-center text-xs font-bold ${
                    isAdmin
                      ? 'bg-amber-500 text-white'
                      : isDark
                      ? 'bg-[#10B981] text-[#041F15]'
                      : 'bg-[#7C3AED] text-white'
                  }`}
                >
                  {currentUser.name.charAt(0).toUpperCase()}
                </div>
                <div className="hidden lg:block text-left">
                  <div
                    className={`text-xs font-bold leading-tight truncate max-w-[110px] ${
                      isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'
                    }`}
                  >
                    {currentUser.name}
                  </div>
                  <div
                    className={`text-[10px] font-mono font-semibold truncate max-w-[125px] ${
                      isAdmin
                        ? isDark
                          ? 'text-amber-400'
                          : 'text-amber-700'
                        : isDark
                        ? 'text-[#34D399]'
                        : 'text-[#7C3AED]'
                    }`}
                  >
                    {isAdmin
                      ? 'ADMIN'
                      : currentUser.username
                      ? `@${currentUser.username}`
                      : currentUser.role.toUpperCase()}
                  </div>
                </div>
              </div>

              {/* Admin Actions */}
              {isAdmin && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onOpenAdminPanel('categories')}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-md border transition-colors cursor-pointer ${
                      isDark
                        ? 'bg-[#182E25] hover:bg-[#234034] text-[#ECFDF5] border-[#234034]'
                        : 'bg-white hover:bg-[#F5F2FA] text-[#1E1926] border-[#DFD7EB]'
                    }`}
                    title="Kelola Kategori"
                  >
                    <Tag className={`w-3.5 h-3.5 inline mr-1 ${isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'}`} />
                    <span className="hidden sm:inline">Kategori</span>
                  </button>
                </div>
              )}

              {/* Change Own Password Button (Regular User) */}
              {!isAdmin && (
                <button
                  type="button"
                  onClick={onOpenUserResetModal}
                  className={`min-h-[30px] min-w-[30px] flex items-center justify-center p-1.5 rounded-md transition-colors cursor-pointer ${
                    isDark
                      ? 'text-[#94B8A8] hover:text-[#34D399] hover:bg-[#182E25]'
                      : 'text-[#635A73] hover:text-[#7C3AED] hover:bg-[#F5F2FA]'
                  }`}
                  title="Ubah kata sandi akun"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                </button>
              )}

              {/* Logout Button */}
              <button
                type="button"
                onClick={onLogout}
                className={`min-h-[30px] min-w-[30px] flex items-center justify-center p-1.5 rounded-md transition-colors cursor-pointer ${
                  isDark
                    ? 'text-[#94B8A8] hover:text-rose-400 hover:bg-[#182E25]'
                    : 'text-[#635A73] hover:text-rose-600 hover:bg-rose-50'
                }`}
                title="Keluar dari akun"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Clear All Data (User Only) */}
          {!isAdmin && itemCount > 0 && (
            <button
              id="btn-clear-all-nav"
              type="button"
              onClick={onClearAll}
              className={`min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg border transition-colors duration-200 cursor-pointer whitespace-nowrap shrink-0 ${
                isDark
                  ? 'bg-rose-500/10 border-rose-500/30 text-rose-400 hover:bg-rose-600 hover:text-white hover:border-rose-600'
                  : 'bg-rose-50 border-rose-200 text-rose-600 hover:bg-rose-600 hover:text-white hover:border-rose-600'
              }`}
              title="Hapus semua pengeluaran saya"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Kosongkan</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
