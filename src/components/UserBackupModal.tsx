import React, { useState } from 'react';
import {
  Download,
  Upload,
  Database,
  FileJson,
  CheckCircle2,
  AlertTriangle,
  X,
  Info,
  Layers,
} from 'lucide-react';
import { CategoryDefinition, ExpenseItem, StoredUserAccount, User } from '../types';
import { downloadSystemBackup, validateAndParseBackup } from '../utils/backup';
import { formatRupiah } from '../utils/formatters';

interface UserBackupModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: User;
  expenses: ExpenseItem[];
  categories: CategoryDefinition[];
  onRestoreData: (expenses: ExpenseItem[], users?: StoredUserAccount[]) => Promise<void> | void;
  onShowToast: (
    type: 'success' | 'error' | 'info' | 'warning',
    message: string,
    title?: string,
    category?: 'tambah' | 'delete' | 'general'
  ) => void;
  theme?: 'dark' | 'light';
}

export const UserBackupModal: React.FC<UserBackupModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  expenses,
  categories,
  onRestoreData,
  onShowToast,
  theme = 'dark',
}) => {
  const isDark = theme === 'dark';
  const [activeTab, setActiveTab] = useState<'backup' | 'restore'>('backup');
  const [restoreJsonInput, setRestoreJsonInput] = useState('');
  const [restoreError, setRestoreError] = useState('');
  const [isSuccess, setIsSuccess] = useState(false);

  if (!isOpen) return null;

  const userExpenses =
    currentUser.role === 'admin'
      ? expenses
      : expenses.filter((it) => it.userId === currentUser.id || !it.userId);

  const totalNominal = userExpenses.reduce((sum, item) => sum + item.jumlah, 0);

  const handleExportBackup = () => {
    try {
      const res = downloadSystemBackup(currentUser, expenses, categories);
      onShowToast(
        'success',
        `File cadangan JSON berhasil diunduh (${res.itemCount} data pengeluaran, ${formatRupiah(
          res.totalNominal
        )}).`,
        'Backup Berhasil Diunduh'
      );
      setIsSuccess(true);
      setTimeout(() => setIsSuccess(false), 3000);
    } catch (err: any) {
      onShowToast('error', 'Gagal mengekspor file backup data: ' + err.message);
    }
  };

  const handleProcessRestore = async (content: string) => {
    setRestoreError('');
    try {
      const result = validateAndParseBackup(content);

      if (result.expenses.length === 0) {
        setRestoreError('File backup tidak memiliki catatan pengeluaran.');
        return;
      }

      await onRestoreData(result.expenses, result.users);
      onShowToast(
        'success',
        `Berhasil memulihkan ${result.expenses.length} catatan pengeluaran ke sistem!`,
        'Restore Berhasil'
      );
      setRestoreJsonInput('');
      onClose();
    } catch (err: any) {
      setRestoreError('Format file backup tidak valid: ' + (err.message || 'Periksa file JSON Anda'));
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (content) {
        handleProcessRestore(content);
      }
    };
    reader.onerror = () => {
      setRestoreError('Gagal membaca berkas file yang diunggah.');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const primaryBtnClass = isDark
    ? 'bg-[#10B981] hover:bg-[#059669] text-[#041F15]'
    : 'bg-[#7C3AED] hover:bg-[#6D28D9] text-white';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-sm animate-in fade-in duration-150">
      <div
        className={`border rounded-xl w-full max-w-xl overflow-hidden shadow-xl animate-in zoom-in-95 duration-150 flex flex-col max-h-[90vh] transition-colors duration-300 ${
          isDark
            ? 'bg-[#12241D] border-[#234034] text-[#ECFDF5] fintech-card-dark'
            : 'bg-white border-[#DFD7EB] text-[#1E1926] fintech-card-light'
        }`}
      >
        {/* Header */}
        <div
          className={`p-5 sm:p-6 border-b flex items-center justify-between ${
            isDark ? 'border-[#234034] bg-[#182E25]' : 'border-[#DFD7EB] bg-[#FAF8FD]'
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-lg border flex items-center justify-center shrink-0 ${
                isDark
                  ? 'bg-[#12241D] border-[#234034] text-[#34D399]'
                  : 'bg-white border-[#DFD7EB] text-[#7C3AED]'
              }`}
            >
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h3 className={`text-base sm:text-lg font-bold ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
                Backup &amp; Pulihkan Sistem
              </h3>
              <p className={`text-xs mt-0.5 ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
                Amankan data catatan pengeluaran Anda ke file JSON offline atau pulihkan kapan saja.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className={`p-1.5 rounded-lg transition-colors cursor-pointer shrink-0 ${
              isDark
                ? 'text-[#94B8A8] hover:text-[#ECFDF5] hover:bg-[#234034]'
                : 'text-[#635A73] hover:text-[#1E1926] hover:bg-[#DFD7EB]/50'
            }`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className={`px-6 pt-4 border-b ${isDark ? 'border-[#234034]' : 'border-[#DFD7EB]'}`}>
          <div className="flex gap-4">
            <button
              type="button"
              onClick={() => setActiveTab('backup')}
              className={`pb-3 text-xs sm:text-sm font-bold border-b-2 transition-colors flex items-center gap-2 cursor-pointer ${
                activeTab === 'backup'
                  ? isDark
                    ? 'border-[#10B981] text-[#34D399]'
                    : 'border-[#7C3AED] text-[#7C3AED]'
                  : isDark
                  ? 'border-transparent text-[#94B8A8] hover:text-[#ECFDF5]'
                  : 'border-transparent text-[#635A73] hover:text-[#1E1926]'
              }`}
            >
              <Download className="w-4 h-4" />
              <span>Cadangkan Data (Backup JSON)</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('restore')}
              className={`pb-3 text-xs sm:text-sm font-bold border-b-2 transition-colors flex items-center gap-2 cursor-pointer ${
                activeTab === 'restore'
                  ? isDark
                    ? 'border-[#10B981] text-[#34D399]'
                    : 'border-[#7C3AED] text-[#7C3AED]'
                  : isDark
                  ? 'border-transparent text-[#94B8A8] hover:text-[#ECFDF5]'
                  : 'border-transparent text-[#635A73] hover:text-[#1E1926]'
              }`}
            >
              <Upload className="w-4 h-4" />
              <span>Pulihkan Data (Restore)</span>
            </button>
          </div>
        </div>

        {/* Body Content */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5 flex-1">
          {/* TAB 1: BACKUP */}
          {activeTab === 'backup' && (
            <div className="space-y-5">
              {/* Summary card */}
              <div
                className={`p-4 rounded-xl border ${
                  isDark ? 'bg-[#182E25]/60 border-[#234034]' : 'bg-[#FAF8FD] border-[#DFD7EB]'
                }`}
              >
                <div className={`text-xs font-bold mb-3 flex items-center gap-1.5 ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
                  <Layers className={`w-4 h-4 ${isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'}`} />
                  <span>Ringkasan Data yang Akan Dicadangkan</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <div className={`p-3 rounded-lg border ${isDark ? 'bg-[#091712] border-[#234034]' : 'bg-white border-[#DFD7EB]'}`}>
                    <div className={`text-[10px] ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>Total Transaksi</div>
                    <div className={`text-base sm:text-lg font-bold font-mono tabular-nums ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
                      {userExpenses.length} <span className="text-xs font-normal">item</span>
                    </div>
                  </div>
                  <div className={`p-3 rounded-lg border ${isDark ? 'bg-[#091712] border-[#234034]' : 'bg-white border-[#DFD7EB]'}`}>
                    <div className={`text-[10px] ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>Total Pengeluaran</div>
                    <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-rose-500">
                      {formatRupiah(totalNominal)}
                    </div>
                  </div>
                  <div className={`p-3 rounded-lg border col-span-2 sm:col-span-1 ${isDark ? 'bg-[#091712] border-[#234034]' : 'bg-white border-[#DFD7EB]'}`}>
                    <div className={`text-[10px] ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>Pemilik Akun</div>
                    <div className={`text-xs font-bold truncate ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
                      {currentUser.name}
                    </div>
                    <div className={`text-[10px] font-mono truncate ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
                      {currentUser.email}
                    </div>
                  </div>
                </div>
              </div>

              {/* Action Banner */}
              <div
                className={`p-5 rounded-xl border flex flex-col sm:flex-row items-center justify-between gap-4 ${
                  isDark
                    ? 'bg-[#182E25]/60 border-[#234034]'
                    : 'bg-[#FAF8FD] border-[#DFD7EB]'
                }`}
              >
                <div className="space-y-1 text-center sm:text-left">
                  <div className={`text-sm font-bold flex items-center justify-center sm:justify-start gap-1.5 ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
                    <FileJson className={`w-4 h-4 ${isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'}`} />
                    <span>Download File Cadangan JSON</span>
                  </div>
                  <p className={`text-xs ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
                    Simpan salinan database ke perangkat lokal Anda. Berkas ini dapat dipulihkan kapan saja.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleExportBackup}
                  className={`w-full sm:w-auto min-h-[40px] px-5 py-2 rounded-lg font-bold text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer shrink-0 ${primaryBtnClass}`}
                >
                  <Download className="w-4 h-4" />
                  <span>Unduh Backup Sekarang</span>
                </button>
              </div>

              {isSuccess && (
                <div className="p-3.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-500 text-xs flex items-center gap-2 font-medium animate-in fade-in">
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-500" />
                  <span>File backup JSON berhasil digenerate dan diunduh ke komputer Anda.</span>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: RESTORE */}
          {activeTab === 'restore' && (
            <div className="space-y-5">
              {restoreError && (
                <div className="p-3.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs flex items-center gap-2 font-medium">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-rose-500" />
                  <span>{restoreError}</span>
                </div>
              )}

              <div
                className={`p-5 rounded-xl border space-y-4 ${
                  isDark ? 'bg-[#182E25]/60 border-[#234034]' : 'bg-[#FAF8FD] border-[#DFD7EB]'
                }`}
              >
                {/* Option 1: File Upload */}
                <div className="space-y-2">
                  <label className={`block text-xs font-bold ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
                    Opsi 1: Unggah File Backup JSON (.json)
                  </label>
                  <input
                    type="file"
                    accept=".json,application/json"
                    onChange={handleFileUpload}
                    className={`block w-full text-xs cursor-pointer file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-bold ${
                      isDark
                        ? 'text-[#94B8A8] file:bg-[#10B981] hover:file:bg-[#059669] file:text-[#041F15]'
                        : 'text-[#635A73] file:bg-[#7C3AED] hover:file:bg-[#6D28D9] file:text-white'
                    }`}
                  />
                  <p className={`text-[11px] ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
                    Pilih file JSON backup yang sebelumnya telah Anda unduh dari aplikasi ini.
                  </p>
                </div>

                {/* Option 2: Paste Raw JSON */}
                <div className={`border-t pt-4 space-y-2 ${isDark ? 'border-[#234034]' : 'border-[#DFD7EB]'}`}>
                  <label className={`block text-xs font-bold ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
                    Opsi 2: Tempel Teks Format JSON
                  </label>
                  <textarea
                    rows={4}
                    placeholder='Tempel konten backup di sini {"version": "1.2.0", "expenses": [...]}'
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
                      onClick={() => handleProcessRestore(restoreJsonInput)}
                      disabled={!restoreJsonInput.trim()}
                      className={`min-h-[38px] px-5 py-2 rounded-lg text-xs font-bold disabled:opacity-50 transition-colors flex items-center gap-1.5 cursor-pointer ${primaryBtnClass}`}
                    >
                      <Upload className="w-4 h-4" />
                      <span>Proses Restore Teks</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          className={`p-4 sm:p-5 border-t flex items-center justify-between ${
            isDark ? 'border-[#234034] bg-[#182E25]' : 'border-[#DFD7EB] bg-[#FAF8FD]'
          }`}
        >
          <div className={`flex items-center gap-1.5 text-[11px] ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
            <Info className={`w-3.5 h-3.5 shrink-0 ${isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'}`} />
            <span>Format JSON kompatibel dengan seluruh versi CatatPengeluaran.</span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className={`px-4 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
              isDark
                ? 'text-[#ECFDF5] bg-[#12241D] border-[#234034] hover:bg-[#234034]'
                : 'text-[#1E1926] bg-white border-[#DFD7EB] hover:bg-[#F5F2FA]'
            }`}
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
