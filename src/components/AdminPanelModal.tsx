import React, { useState, useEffect } from 'react';
import {
  ShieldAlert,
  KeyRound,
  Download,
  Upload,
  Users,
  CheckCircle2,
  AlertTriangle,
  X,
  RefreshCw,
  Tag,
  Plus,
  Trash2,
  Info,
  Mail,
  Loader2,
} from 'lucide-react';
import { CategoryDefinition, ExpenseItem, StoredUserAccount, User } from '../types';
import { isCustomSessionActive, sendPasswordResetCloud } from '../utils/auth';
import {
  adminAddCategoryDoc,
  adminDeleteCategoryDoc,
  adminResetCategoriesDocs,
} from '../utils/firestoreService';
import {
  addServerCategory,
  deleteServerCategory,
  resetServerCategories,
  resetServerUserPassword,
} from '../utils/serverDataService';
import { CATEGORY_COLOR_PRESETS } from '../utils/categories';
import { downloadSystemBackup, validateAndParseBackup } from '../utils/backup';
import { getTodayDateString } from '../utils/formatters';
import { ConfirmAlertModal } from './ConfirmAlertModal';

interface AdminPanelModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: User;
  expenses: ExpenseItem[];
  accounts: StoredUserAccount[];
  categories: CategoryDefinition[];
  initialTab?: 'reset-password' | 'backup-restore' | 'categories';
  targetUserId?: string;
  onRestoreData: (expenses: ExpenseItem[], users?: StoredUserAccount[]) => Promise<void> | void;
  onShowToast: (
    type: 'success' | 'error' | 'info' | 'warning',
    message: string,
    title?: string,
    category?: 'tambah' | 'delete' | 'general'
  ) => void;
  onCategoriesUpdated?: () => void;
  onDeleteUser?: (user: {
    id: string;
    name: string;
    email: string;
    username?: string;
    txCount: number;
    totalAmount: number;
  }) => void;
  theme?: 'dark' | 'light';
}

export const AdminPanelModal: React.FC<AdminPanelModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  expenses,
  accounts,
  categories,
  initialTab = 'reset-password',
  targetUserId,
  onRestoreData,
  onShowToast,
  onCategoriesUpdated,
  onDeleteUser,
  theme = 'dark',
}) => {
  const isDark = theme === 'dark';
  const [activeTab, setActiveTab] = useState<'reset-password' | 'backup-restore' | 'categories'>(
    initialTab
  );

  // Category Form State
  const [newCatName, setNewCatName] = useState('');
  const [newCatColor, setNewCatColor] = useState('emerald');
  const [newCatDescription, setNewCatDescription] = useState('');
  const [categoryActionMessage, setCategoryActionMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [categoryToDelete, setCategoryToDelete] = useState<CategoryDefinition | null>(null);
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Reset Password State
  const [selectedUserId, setSelectedUserId] = useState<string>(targetUserId || '');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [resetSuccess, setResetSuccess] = useState('');

  // Backup / Restore State
  const [restoreJsonInput, setRestoreJsonInput] = useState('');
  const [restoreError, setRestoreError] = useState('');

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab, isOpen]);

  useEffect(() => {
    if (isOpen && targetUserId) {
      setSelectedUserId(targetUserId);
    }
    if (!isOpen) {
      setNewUserPassword('');
      setResetSuccess('');
    }
  }, [isOpen, targetUserId]);

  if (!isOpen) return null;

  const selectedAccount = accounts.find((a) => a.id === selectedUserId);
  const isSelectedServerAccount = Boolean(selectedAccount?.id?.startsWith('srv-'));

  const handleAdminSendResetEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetSuccess('');

    if (!selectedUserId) {
      onShowToast('warning', 'Pilih akun pengguna yang ingin direset kata sandinya.');
      return;
    }

    const targetUser = accounts.find((a) => a.id === selectedUserId);
    if (!targetUser || !targetUser.email) {
      onShowToast('error', 'Data akun pengguna tidak ditemukan.');
      return;
    }

    if (targetUser.id.startsWith('srv-')) {
      if (targetUser.role === 'admin') {
        onShowToast('error', 'Kata sandi Administrator tidak dapat direset melalui menu ini.');
        return;
      }
      if (newUserPassword.length < 6) {
        onShowToast('warning', 'Masukkan kata sandi baru minimal 6 karakter.');
        return;
      }

      setIsSubmitting(true);
      try {
        const res = await resetServerUserPassword(targetUser.id, newUserPassword);
        if (res.success) {
          const msg = `Kata sandi baru untuk ${targetUser.email} berhasil disimpan.`;
          setResetSuccess(msg);
          setNewUserPassword('');
          onShowToast('success', msg, 'Kata Sandi Diperbarui');
        } else {
          onShowToast('error', res.error || 'Gagal memperbarui kata sandi pengguna.');
        }
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await sendPasswordResetCloud(targetUser.email);
      if (res.success) {
        const msg = `Tautan reset kata sandi telah dikirim ke email ${targetUser.email}.`;
        setResetSuccess(msg);
        onShowToast('success', msg, 'Email Reset Terkirim');
      } else {
        onShowToast('error', res.error || 'Gagal mengirim email reset kata sandi.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAddCategorySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCategoryActionMessage(null);
    setIsSubmitting(true);

    try {
      const res = isCustomSessionActive()
        ? await addServerCategory(newCatName, newCatColor, newCatDescription)
        : await adminAddCategoryDoc(
            newCatName,
            currentUser.email,
            newCatColor,
            newCatDescription,
            categories
          );

      if (res.success) {
        setCategoryActionMessage({ type: 'success', text: res.message });
        setNewCatName('');
        setNewCatDescription('');
        onCategoriesUpdated?.();
        onShowToast('success', res.message, 'Kategori Berhasil Ditambahkan', 'tambah');
      } else {
        setCategoryActionMessage({ type: 'error', text: res.message });
        onShowToast('error', res.message, 'Gagal Tambah Kategori');
      }
    } catch (err: any) {
      const msg = err?.message || 'Gagal menyimpan kategori ke database.';
      setCategoryActionMessage({ type: 'error', text: msg });
      onShowToast('error', msg, 'Gagal Tambah Kategori');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteCategoryClick = (cat: CategoryDefinition) => {
    setCategoryToDelete(cat);
  };

  const confirmDeleteCategory = async () => {
    if (!categoryToDelete) return;
    const cat = categoryToDelete;
    setIsSubmitting(true);
    try {
      const res = isCustomSessionActive()
        ? await deleteServerCategory(cat.id)
        : await adminDeleteCategoryDoc(cat.id, categories);
      if (res.success) {
        setCategoryActionMessage({ type: 'success', text: res.message });
        onCategoriesUpdated?.();
        onShowToast('success', res.message, 'Kategori Dihapus', 'delete');
      } else {
        setCategoryActionMessage({ type: 'error', text: res.message });
        onShowToast('error', res.message, 'Gagal Menghapus Kategori');
      }
    } finally {
      setCategoryToDelete(null);
      setIsSubmitting(false);
    }
  };

  const confirmResetCategories = async () => {
    setIsSubmitting(true);
    try {
      const res = isCustomSessionActive()
        ? await resetServerCategories()
        : await adminResetCategoriesDocs(currentUser.email);
      onCategoriesUpdated?.();
      setCategoryActionMessage({ type: 'success', text: res.message });
      onShowToast('info', 'Daftar kategori berhasil direset ke standar sistem.');
    } finally {
      setIsResetConfirmOpen(false);
      setIsSubmitting(false);
    }
  };

  const handleExportBackup = () => {
    try {
      const res = downloadSystemBackup(currentUser, expenses, categories, accounts);
      onShowToast(
        'success',
        `File cadangan backup berhasil diunduh (${res.itemCount} data pengeluaran).`,
        'Backup Berhasil'
      );
    } catch (err) {
      console.error('Backup error:', err);
      onShowToast('error', `Gagal membuat file backup database (${getTodayDateString()}).`);
    }
  };

  const processRestoreJson = async (content: string) => {
    setRestoreError('');
    try {
      const parsed = validateAndParseBackup(content);
      if (parsed.expenses.length === 0) {
        setRestoreError('File backup tidak memiliki data transaksi pengeluaran.');
        return;
      }

      await onRestoreData(parsed.expenses, parsed.users);
      onShowToast(
        'success',
        `Data berhasil dipulihkan ke cloud (${parsed.expenses.length} catatan pengeluaran).`,
        'Restore Berhasil'
      );
      setRestoreJsonInput('');
      onClose();
    } catch (e: any) {
      setRestoreError('Format file JSON rusak atau tidak valid: ' + (e?.message || 'Error'));
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (content) {
        processRestoreJson(content);
      }
    };
    reader.onerror = () => {
      setRestoreError('Gagal membaca file backup.');
    };
    reader.readAsText(file);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-sm animate-in fade-in duration-200">
      <div
        className={`border rounded-xl w-full max-w-3xl overflow-hidden flex flex-col max-h-[90vh] shadow-xl transition-colors duration-300 ${
          isDark
            ? 'bg-[#12241D] border-[#234034] text-[#ECFDF5] fintech-card-dark'
            : 'bg-white border-[#DFD7EB] text-[#1E1926] fintech-card-light'
        }`}
      >
        {/* Header */}
        <div
          className={`flex items-center justify-between px-6 py-4 border-b ${
            isDark ? 'border-[#234034] bg-[#182E25]' : 'border-[#DFD7EB] bg-[#FAF8FD]'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <div
              className={`w-9 h-9 rounded-lg border flex items-center justify-center ${
                isDark
                  ? 'bg-amber-500/15 border-amber-500/30 text-amber-400'
                  : 'bg-amber-50 border-amber-200 text-amber-600'
              }`}
            >
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h3
                className={`text-sm sm:text-base font-bold flex items-center gap-2 flex-wrap ${
                  isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'
                }`}
              >
                Panel Administrator
                <span
                  className={`text-[10px] px-2 py-0.5 rounded-md border font-semibold font-mono ${
                    isDark
                      ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                      : 'bg-amber-50 text-amber-800 border-amber-200'
                  }`}
                >
                  Hak Akses Penuh
                </span>
              </h3>
              <p className={`text-xs ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
                Kelola kategori cloud untuk seluruh user, kirim reset password, dan backup &amp; restore data
              </p>
            </div>
          </div>
          <button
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

        {/* Tab navigation */}
        <div
          className={`flex border-b px-6 pt-3 gap-2 overflow-x-auto ${
            isDark ? 'border-[#234034] bg-[#091712]/50' : 'border-[#DFD7EB] bg-[#FAF8FD]'
          }`}
        >
          <button
            type="button"
            onClick={() => setActiveTab('categories')}
            className={`flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-t-lg border-b-2 transition-colors shrink-0 whitespace-nowrap cursor-pointer ${
              activeTab === 'categories'
                ? isDark
                  ? 'border-[#10B981] text-[#34D399] bg-[#12241D] font-bold'
                  : 'border-[#7C3AED] text-[#7C3AED] bg-white font-bold'
                : isDark
                ? 'border-transparent text-[#94B8A8] hover:text-[#ECFDF5]'
                : 'border-transparent text-[#635A73] hover:text-[#1E1926]'
            }`}
          >
            <Tag className="w-3.5 h-3.5" />
            <span>Kelola Kategori User</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('reset-password')}
            className={`flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-t-lg border-b-2 transition-colors shrink-0 whitespace-nowrap cursor-pointer ${
              activeTab === 'reset-password'
                ? isDark
                  ? 'border-[#10B981] text-[#34D399] bg-[#12241D] font-bold'
                  : 'border-[#7C3AED] text-[#7C3AED] bg-white font-bold'
                : isDark
                ? 'border-transparent text-[#94B8A8] hover:text-[#ECFDF5]'
                : 'border-transparent text-[#635A73] hover:text-[#1E1926]'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>Reset Password Pengguna</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('backup-restore')}
            className={`flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-t-lg border-b-2 transition-colors shrink-0 whitespace-nowrap cursor-pointer ${
              activeTab === 'backup-restore'
                ? isDark
                  ? 'border-[#10B981] text-[#34D399] bg-[#12241D] font-bold'
                  : 'border-[#7C3AED] text-[#7C3AED] bg-white font-bold'
                : isDark
                ? 'border-transparent text-[#94B8A8] hover:text-[#ECFDF5]'
                : 'border-transparent text-[#635A73] hover:text-[#1E1926]'
            }`}
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Backup &amp; Restore</span>
          </button>
        </div>

        {/* Tab Content */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {/* TAB 1: KELOLA KATEGORI */}
          {activeTab === 'categories' && (
            <div className="space-y-6">
              <div
                className={`p-4 rounded-xl border flex items-start gap-3 ${
                  isDark
                    ? 'bg-[#182E25] border-[#234034] text-[#ECFDF5]'
                    : 'bg-[#FAF8FD] border-[#DFD7EB] text-[#1E1926]'
                }`}
              >
                <Info
                  className={`w-5 h-5 shrink-0 mt-0.5 ${isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'}`}
                />
                <div className="space-y-1">
                  <h4 className={`text-xs sm:text-sm font-bold ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
                    Kategori Pengeluaran Cloud untuk Seluruh Pengguna
                  </h4>
                  <p className={`text-xs leading-relaxed ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
                    Setiap kategori yang ditambahkan di sini akan <strong>langsung tersinkronisasi</strong> ke semua HP pengguna untuk pencatatan manual, filter tabel, dan ekstraksi AI.
                  </p>
                </div>
              </div>

              {categoryActionMessage && (
                <div
                  className={`p-3.5 rounded-lg border text-xs flex items-center justify-between gap-2 animate-in fade-in duration-150 ${
                    categoryActionMessage.type === 'success'
                      ? isDark
                        ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                      : isDark
                      ? 'bg-rose-500/15 border-rose-500/30 text-rose-300'
                      : 'bg-rose-50 border-rose-200 text-rose-700'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {categoryActionMessage.type === 'success' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" />
                    )}
                    <span>{categoryActionMessage.text}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCategoryActionMessage(null)}
                    className={isDark ? 'text-[#94B8A8] hover:text-[#ECFDF5]' : 'text-[#635A73] hover:text-[#1E1926]'}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Form Tambah Kategori Baru */}
              <div
                className={`p-5 rounded-xl border space-y-4 ${
                  isDark ? 'bg-[#182E25]/60 border-[#234034]' : 'bg-[#FAF8FD] border-[#DFD7EB]'
                }`}
              >
                <div
                  className={`flex items-center gap-2 text-xs sm:text-sm font-bold ${
                    isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'
                  }`}
                >
                  <Plus className={`w-4 h-4 ${isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'}`} />
                  <span>Tambah Kategori Baru untuk User</span>
                </div>

                <form onSubmit={handleAddCategorySubmit} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className={`text-xs font-semibold ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
                        Nama Kategori <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        placeholder="Masukkan nama kategori"
                        value={newCatName}
                        onChange={(e) => setNewCatName(e.target.value)}
                        required
                        maxLength={30}
                        className={`w-full border rounded-lg px-3.5 py-2.5 text-xs sm:text-sm focus:outline-none transition-colors ${
                          isDark
                            ? 'bg-[#091712] border-[#234034] text-[#ECFDF5] placeholder:text-[#94B8A8]/55 focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/20'
                            : 'bg-white border-[#DFD7EB] text-[#1E1926] placeholder:text-[#635A73]/65 focus:border-[#7C3AED] focus:ring-2 focus:ring-[#7C3AED]/15'
                        }`}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className={`text-xs font-semibold ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
                        Pilihan Warna Aksen Label
                      </label>
                      <div className="flex items-center gap-2 flex-wrap pt-1">
                        {CATEGORY_COLOR_PRESETS.map((col) => (
                          <button
                            key={col.id}
                            type="button"
                            onClick={() => setNewCatColor(col.id)}
                            className={`w-7 h-7 rounded-lg border flex items-center justify-center transition-all cursor-pointer ${
                              newCatColor === col.id
                                ? isDark
                                  ? 'ring-2 ring-[#10B981] scale-110'
                                  : 'ring-2 ring-[#7C3AED] scale-110'
                                : 'opacity-70 hover:opacity-100'
                            } ${col.dot}`}
                            title={col.label}
                          />
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className={`text-xs font-semibold ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
                      Keterangan / Kata Kunci AI (Opsional)
                    </label>
                    <input
                      type="text"
                      placeholder="Masukkan kata kunci dipisahkan koma"
                      value={newCatDescription}
                      onChange={(e) => setNewCatDescription(e.target.value)}
                      maxLength={200}
                      className={`w-full border rounded-lg px-3.5 py-2.5 text-xs sm:text-sm focus:outline-none transition-colors ${
                        isDark
                          ? 'bg-[#091712] border-[#234034] text-[#ECFDF5] placeholder:text-[#94B8A8]/55 focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/20'
                          : 'bg-white border-[#DFD7EB] text-[#1E1926] placeholder:text-[#635A73]/65 focus:border-[#7C3AED] focus:ring-2 focus:ring-[#7C3AED]/15'
                      }`}
                    />
                  </div>

                  <div className="flex justify-end pt-1">
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className={`min-h-[38px] px-5 py-2 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer active:scale-[0.99] whitespace-nowrap shrink-0 disabled:opacity-60 ${
                        isDark
                          ? 'bg-[#10B981] hover:bg-[#059669] text-[#041F15]'
                          : 'bg-[#7C3AED] hover:bg-[#6D28D9] text-white'
                      }`}
                    >
                      {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                      <span>Simpan Kategori Baru</span>
                    </button>
                  </div>
                </form>
              </div>

              {/* Daftar Kategori Aktif */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className={`text-xs font-bold tabular-nums ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
                    Daftar Seluruh Kategori Aktif ({categories.length})
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsResetConfirmOpen(true)}
                    className={`text-[11px] transition-colors flex items-center gap-1 cursor-pointer font-medium ${
                      isDark ? 'text-[#94B8A8] hover:text-rose-400' : 'text-[#635A73] hover:text-rose-600'
                    }`}
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Reset ke Kategori Bawaan</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {categories.map((cat) => {
                    const preset =
                      CATEGORY_COLOR_PRESETS.find((c) => c.id === cat.color) ||
                      CATEGORY_COLOR_PRESETS[0];

                    return (
                      <div
                        key={cat.id}
                        className={`p-3.5 rounded-lg border flex items-center justify-between gap-3 transition-colors ${
                          isDark
                            ? 'bg-[#091712] border-[#234034] hover:border-[#34D399]/45'
                            : 'bg-[#FAF8FD] border-[#DFD7EB] hover:border-[#8B5CF6]/55'
                        }`}
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <div className={`w-2.5 h-2.5 rounded-xs mt-1 shrink-0 ${preset.dot}`} />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span
                                className={`text-xs font-bold truncate ${
                                  isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'
                                }`}
                              >
                                {cat.name}
                              </span>
                              {cat.isDefault ? (
                                <span
                                  className={`px-2 py-0.5 rounded-md text-[9px] font-bold border ${
                                    isDark
                                      ? 'bg-[#12241D] text-[#94B8A8] border-[#234034]'
                                      : 'bg-white text-[#635A73] border-[#DFD7EB]'
                                  }`}
                                >
                                  Bawaan Sistem
                                </span>
                              ) : (
                                <span
                                  className={`px-2 py-0.5 rounded-md text-[9px] font-bold border ${
                                    isDark
                                      ? 'bg-[#182E25] text-[#34D399] border-[#234034]'
                                      : 'bg-white text-[#7C3AED] border-[#DFD7EB]'
                                  }`}
                                >
                                  Kategori Admin
                                </span>
                              )}
                            </div>
                            {cat.description && (
                              <p
                                className={`text-[11px] truncate mt-0.5 font-normal ${
                                  isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'
                                }`}
                              >
                                {cat.description}
                              </p>
                            )}
                          </div>
                        </div>

                        {categories.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleDeleteCategoryClick(cat)}
                            className={`p-1.5 sm:p-2 rounded-lg transition-colors shrink-0 cursor-pointer ${
                              isDark
                                ? 'text-[#94B8A8] hover:text-rose-400 hover:bg-rose-500/15 active:scale-95'
                                : 'text-[#635A73] hover:text-rose-600 hover:bg-rose-100/70 active:scale-95'
                            }`}
                            title={`Hapus kategori "${cat.name}"`}
                            aria-label={`Hapus kategori ${cat.name}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: RESET PASSWORD PENGGUNA */}
          {activeTab === 'reset-password' && (
            <div className="space-y-5">
              <div
                className={`p-5 rounded-xl border space-y-4 ${
                  isDark ? 'bg-[#182E25]/60 border-[#234034]' : 'bg-[#FAF8FD] border-[#DFD7EB]'
                }`}
              >
                <div
                  className={`flex items-center gap-2 text-xs sm:text-sm font-bold ${
                    isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'
                  }`}
                >
                  <Mail className={`w-4 h-4 ${isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'}`} />
                  <span>Kirim Tautan Reset Kata Sandi ke Email Pengguna</span>
                </div>

                {resetSuccess && (
                  <div
                    className={`p-3 rounded-lg border text-xs flex items-center gap-2 ${
                      isDark
                        ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-500" />
                    <span>{resetSuccess}</span>
                  </div>
                )}

                <form onSubmit={handleAdminSendResetEmail} className="space-y-4">
                  <div className="space-y-1.5">
                    <label className={`text-xs font-semibold ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
                      Pilih Akun Pengguna
                    </label>
                    <select
                      value={selectedUserId}
                      onChange={(e) => {
                        setSelectedUserId(e.target.value);
                        setNewUserPassword('');
                        setResetSuccess('');
                      }}
                      className={`w-full border rounded-lg px-3.5 py-2.5 text-xs sm:text-sm focus:outline-none transition-colors ${
                        isDark
                          ? 'bg-[#091712] border-[#234034] text-[#ECFDF5] focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/20'
                          : 'bg-white border-[#DFD7EB] text-[#1E1926] focus:border-[#7C3AED] focus:ring-2 focus:ring-[#7C3AED]/15'
                      }`}
                      required
                    >
                      <option
                        value=""
                        className={isDark ? 'bg-[#12241D] text-[#ECFDF5]' : 'bg-white text-[#1E1926]'}
                      >
                        -- Pilih Akun Pengguna --
                      </option>
                      {accounts.map((acc) => (
                        <option
                          key={acc.id}
                          value={acc.id}
                          className={isDark ? 'bg-[#12241D] text-[#ECFDF5]' : 'bg-white text-[#1E1926]'}
                        >
                          {acc.name} (@{acc.username || '-'}) · {acc.email}
                        </option>
                      ))}
                    </select>
                  </div>

                  {isSelectedServerAccount && selectedAccount?.role !== 'admin' && (
                    <div className="space-y-1.5">
                      <label className={`text-xs font-semibold ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
                        Kata Sandi Baru untuk Akun Ini
                      </label>
                      <input
                        type="password"
                        placeholder="Minimal 6 karakter"
                        value={newUserPassword}
                        onChange={(e) => setNewUserPassword(e.target.value)}
                        required
                        minLength={6}
                        className={`w-full border rounded-lg px-3.5 py-2.5 text-xs sm:text-sm focus:outline-none transition-colors ${
                          isDark
                            ? 'bg-[#091712] border-[#234034] text-[#ECFDF5] placeholder:text-[#94B8A8]/55 focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/20'
                            : 'bg-white border-[#DFD7EB] text-[#1E1926] placeholder:text-[#635A73]/65 focus:border-[#7C3AED] focus:ring-2 focus:ring-[#7C3AED]/15'
                        }`}
                      />
                    </div>
                  )}

                  <div className="flex justify-end pt-1">
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className={`min-h-[38px] px-5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer active:scale-[0.99] whitespace-nowrap shrink-0 flex items-center gap-2 disabled:opacity-60 ${
                        isDark
                          ? 'bg-[#10B981] hover:bg-[#059669] text-[#041F15]'
                          : 'bg-[#7C3AED] hover:bg-[#6D28D9] text-white'
                      }`}
                    >
                      {isSubmitting ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : isSelectedServerAccount ? (
                        <KeyRound className="w-3.5 h-3.5" />
                      ) : (
                        <Mail className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {isSelectedServerAccount
                          ? 'Simpan Kata Sandi Baru'
                          : 'Kirim Email Reset Password'}
                      </span>
                    </button>
                  </div>
                </form>
              </div>

              {/* Daftar Akun */}
              <div className="space-y-2">
                <div className={`text-xs font-bold tabular-nums ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
                  <span className="flex items-center gap-1.5">
                    <Users className={`w-4 h-4 ${isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'}`} />
                    Daftar Akun Pengguna Cloud Terdaftar ({accounts.length})
                  </span>
                </div>

                <div
                  className={`border rounded-xl overflow-hidden ${
                    isDark ? 'bg-[#091712] border-[#234034]' : 'bg-[#FAF8FD] border-[#DFD7EB]'
                  }`}
                >
                  <div className={`divide-y max-h-56 overflow-y-auto ${isDark ? 'divide-[#234034]' : 'divide-[#DFD7EB]'}`}>
                    {accounts.map((acc) => (
                      <div
                        key={acc.id}
                        className={`p-3.5 flex items-center justify-between text-xs transition-colors ${
                          isDark ? 'hover:bg-[#182E25]' : 'hover:bg-white'
                        }`}
                      >
                        <div className="space-y-0.5">
                          <div
                            className={`font-semibold flex items-center gap-2 ${
                              isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'
                            }`}
                          >
                            <span>{acc.name}</span>
                            {acc.username && (
                              <span className={`text-[11px] font-mono ${isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'}`}>@{acc.username}</span>
                            )}
                            <span
                              className={`text-[9px] px-2 py-0.5 rounded-md font-mono uppercase font-bold border ${
                                acc.role === 'admin'
                                  ? isDark
                                    ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                                    : 'bg-amber-50 text-amber-800 border-amber-200'
                                  : isDark
                                  ? 'bg-[#182E25] text-[#34D399] border-[#234034]'
                                  : 'bg-white text-[#7C3AED] border-[#DFD7EB]'
                              }`}
                            >
                              {acc.role}
                            </span>
                          </div>
                          <div className={`text-[11px] ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
                            {acc.email}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setSelectedUserId(acc.id)}
                            className={`min-h-[32px] px-3 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer border whitespace-nowrap shrink-0 ${
                              isDark
                                ? 'bg-[#12241D] text-[#ECFDF5] border-[#234034] hover:bg-[#182E25]'
                                : 'bg-white text-[#1E1926] border-[#DFD7EB] hover:bg-[#FAF8FD]'
                            }`}
                          >
                            Pilih Akun
                          </button>
                          {acc.role !== 'admin' && onDeleteUser && (
                            <button
                              type="button"
                              onClick={() => {
                                const userExps = expenses.filter(
                                  (ex) =>
                                    ex.userId === acc.id ||
                                    (acc.email &&
                                      ex.userEmail?.toLowerCase() === acc.email.toLowerCase())
                                );
                                onDeleteUser({
                                  id: acc.id,
                                  name: acc.name,
                                  email: acc.email,
                                  username: acc.username,
                                  txCount: userExps.length,
                                  totalAmount: userExps.reduce((sum, cur) => sum + cur.jumlah, 0),
                                });
                              }}
                              className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer border whitespace-nowrap shrink-0 inline-flex items-center gap-1 ${
                                isDark
                                  ? 'bg-rose-500/15 text-rose-300 border-rose-500/30 hover:bg-rose-500/25'
                                  : 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                              }`}
                              title={`Hapus akun dan seluruh data ${acc.name}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Hapus</span>
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: BACKUP & RESTORE */}
          {activeTab === 'backup-restore' && (
            <div className="space-y-5">
              <div
                className={`p-5 rounded-xl border space-y-3 ${
                  isDark ? 'bg-[#182E25]/60 border-[#234034]' : 'bg-[#FAF8FD] border-[#DFD7EB]'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h4 className={`text-xs sm:text-sm font-bold ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
                      Unduh Cadangan Database
                    </h4>
                    <p className={`text-xs ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
                      Simpan file JSON yang mencakup seluruh riwayat pengeluaran, kategori, dan profil pengguna.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleExportBackup}
                    className={`min-h-[38px] px-4 py-2 rounded-lg text-xs font-bold transition-colors flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap cursor-pointer ${
                      isDark
                        ? 'bg-[#10B981] hover:bg-[#059669] text-[#041F15]'
                        : 'bg-[#7C3AED] hover:bg-[#6D28D9] text-white'
                    }`}
                  >
                    <Download className="w-4 h-4" />
                    <span>Download JSON Backup</span>
                  </button>
                </div>
              </div>

              <div
                className={`p-5 rounded-xl border space-y-3 ${
                  isDark ? 'bg-[#182E25]/60 border-[#234034]' : 'bg-[#FAF8FD] border-[#DFD7EB]'
                }`}
              >
                <h4 className={`text-xs sm:text-sm font-bold ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
                  Pulihkan Data ke Cloud (Restore)
                </h4>
                <p className={`text-xs ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
                  Unggah file JSON cadangan untuk memulihkan transaksi ke dalam database cloud.
                </p>

                {restoreError && (
                  <div
                    className={`p-3 rounded-lg border text-xs flex items-center gap-2 ${
                      isDark
                        ? 'bg-rose-500/15 border-rose-500/30 text-rose-300'
                        : 'bg-rose-50 border-rose-200 text-rose-700'
                    }`}
                  >
                    <AlertTriangle className="w-4 h-4 shrink-0 text-rose-500" />
                    <span>{restoreError}</span>
                  </div>
                )}

                <div className="space-y-4">
                  <div>
                    <label
                      className={`block text-xs font-semibold mb-1.5 ${
                        isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'
                      }`}
                    >
                      Opsi 1: Unggah File JSON Backup
                    </label>
                    <input
                      type="file"
                      accept=".json"
                      onChange={handleFileUpload}
                      className={`block w-full text-xs cursor-pointer file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-bold ${
                        isDark
                          ? 'text-[#94B8A8] file:bg-[#10B981] hover:file:bg-[#059669] file:text-[#041F15]'
                          : 'text-[#635A73] file:bg-[#7C3AED] hover:file:bg-[#6D28D9] file:text-white'
                      }`}
                    />
                  </div>

                  <div className={`border-t pt-3.5 space-y-2 ${isDark ? 'border-[#234034]' : 'border-[#DFD7EB]'}`}>
                    <label
                      className={`block text-xs font-semibold ${
                        isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'
                      }`}
                    >
                      Opsi 2: Tempel Teks JSON Backup
                    </label>
                    <textarea
                      rows={3}
                      placeholder='Tempel konten JSON backup di sini {"expenses": [...]}'
                      value={restoreJsonInput}
                      onChange={(e) => setRestoreJsonInput(e.target.value)}
                      className={`w-full border rounded-lg p-3 text-xs font-mono focus:outline-none transition-colors ${
                        isDark
                          ? 'bg-[#091712] border-[#234034] text-[#ECFDF5] placeholder:text-[#94B8A8]/55 focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/20'
                          : 'bg-white border-[#DFD7EB] text-[#1E1926] placeholder:text-[#635A73]/65 focus:border-[#7C3AED] focus:ring-2 focus:ring-[#7C3AED]/15'
                      }`}
                    />
                    <div className="flex justify-end pt-1">
                      <button
                        type="button"
                        onClick={() => processRestoreJson(restoreJsonInput)}
                        disabled={!restoreJsonInput.trim()}
                        className={`min-h-[38px] px-4 py-2 rounded-lg text-xs font-bold disabled:opacity-50 transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                          isDark
                            ? 'bg-[#10B981] hover:bg-[#059669] text-[#041F15]'
                            : 'bg-[#7C3AED] hover:bg-[#6D28D9] text-white'
                        }`}
                      >
                        <Upload className="w-4 h-4" />
                        <span>Proses Restore Teks</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Category Delete Confirmation Modal */}
      <ConfirmAlertModal
        isOpen={!!categoryToDelete}
        onClose={() => setCategoryToDelete(null)}
        onConfirm={confirmDeleteCategory}
        title={`Hapus Kategori "${categoryToDelete?.name || ''}"?`}
        message={`Kategori "${categoryToDelete?.name || ''}" akan dihapus dari daftar pilihan sistem untuk seluruh pengguna. Data pengeluaran yang telah tersimpan tetap aman.`}
        confirmLabel="Ya, Hapus Kategori"
        cancelLabel="Batal"
        type="danger"
        theme={theme}
      />

      {/* Reset Categories Confirmation Modal */}
      <ConfirmAlertModal
        isOpen={isResetConfirmOpen}
        onClose={() => setIsResetConfirmOpen(false)}
        onConfirm={confirmResetCategories}
        title="Reset ke Kategori Bawaan?"
        message="Daftar kategori akan dikembalikan ke 8 kategori standar sistem. Anda dapat menambah kategori baru lagi kapan saja."
        confirmLabel="Ya, Reset Sekarang"
        cancelLabel="Batal"
        type="warning"
        theme={theme}
      />
    </div>
  );
};
