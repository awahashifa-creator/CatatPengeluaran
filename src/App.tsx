/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useMemo, useCallback } from 'react';
import { Navbar } from './components/Navbar';
import { ExpenseInput } from './components/ExpenseInput';
import { ExpenseTable } from './components/ExpenseTable';
import { JsonViewer } from './components/JsonViewer';
import { ExpenseSummary } from './components/ExpenseSummary';
import { EditExpenseModal } from './components/EditExpenseModal';
import { ConfirmAlertModal } from './components/ConfirmAlertModal';
import { ToastAlertContainer } from './components/ToastAlert';
import { AuthScreen } from './components/AuthScreen';
import { AdminPanelModal } from './components/AdminPanelModal';
import { UserResetPasswordModal } from './components/UserResetPasswordModal';
import { UserBackupModal } from './components/UserBackupModal';
import { VisualDashboard } from './components/VisualDashboard';
import { AdminUserDataView } from './components/AdminUserDataView';
import { InteractiveBackgroundCanvas } from './components/InteractiveBackgroundCanvas';
import {
  CategoryDefinition,
  ExpenseItem,
  ExpenseCategory,
  User,
  ToastMessage,
  StoredUserAccount,
} from './types';
import { getTodayDateString, formatRupiah, formatDateIndonesian } from './utils/formatters';
import {
  getLocalSessionUser,
  logoutLocal,
  refreshSessionUserFromSupabase,
} from './utils/auth';
import { parseExpensesHeuristically } from './utils/heuristicParser';
import { DEFAULT_CATEGORY_DEFINITIONS } from './utils/categories';
import { getLocalCategories } from './utils/localDataService';
import {
  addSupabaseTransactionsBatch,
  adminDeleteSupabaseUserAndData,
  bulkDeleteSupabaseTransactions,
  deleteSupabaseTransaction,
  fetchSupabaseAccountsForAdmin,
  fetchSupabaseTransactions,
  restoreSupabaseTransactions,
  updateSupabaseMonthlyBudget,
  updateSupabaseTransaction,
} from './utils/supabaseService';
import { exportExpensesToPdf } from './utils/pdfExport';
import { Table, Code2, CheckCircle2 } from 'lucide-react';

export default function App() {
  // Authentication state cached in storage and hydrated from Supabase on mount
  const [currentUser, setCurrentUser] = useState<User | null>(() => getLocalSessionUser());

  // Supabase & local category data states
  const [items, setItems] = useState<ExpenseItem[]>([]);
  const [accounts, setAccounts] = useState<StoredUserAccount[]>([]);
  const [categories, setCategories] = useState<CategoryDefinition[]>(() =>
    currentUser ? getLocalCategories() : DEFAULT_CATEGORY_DEFINITIONS
  );

  // UI Navigation states
  const [mainView, setMainView] = useState<'expenses' | 'dashboard'>('expenses');
  const [structuredSubView, setStructuredSubView] = useState<'table' | 'json'>('table');
  const [isLoading, setIsLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Theme state: dark (Emerald Green) default / light (Lilac) mode
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      const saved = localStorage.getItem('catat_theme');
      if (saved === 'light' || saved === 'dark') {
        return saved;
      }
    } catch {
      // Ignore storage error
    }
    return 'dark';
  });

  useEffect(() => {
    try {
      localStorage.setItem('catat_theme', theme);
    } catch {
      // Ignore storage error
    }
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
      document.documentElement.classList.remove('light');
    } else {
      document.documentElement.classList.add('light');
      document.documentElement.classList.remove('dark');
    }
  }, [theme]);

  const handleToggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  // Modals state
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ExpenseItem | null>(null);
  const [isAdminPanelOpen, setIsAdminPanelOpen] = useState(false);
  const [adminInitialTab, setAdminInitialTab] = useState<
    'reset-password' | 'backup-restore' | 'categories'
  >('categories');
  const [adminTargetUserId, setAdminTargetUserId] = useState<string | undefined>(undefined);
  const [isUserResetModalOpen, setIsUserResetModalOpen] = useState(false);
  const [isUserBackupModalOpen, setIsUserBackupModalOpen] = useState(false);

  const handleOpenAdminPanel = (
    tab: 'reset-password' | 'backup-restore' | 'categories' = 'categories',
    userId?: string
  ) => {
    if (currentUser?.role !== 'admin') return;
    setAdminInitialTab(tab);
    setAdminTargetUserId(userId);
    setIsAdminPanelOpen(true);
  };

  // Toast Alerts system
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Confirmation Alert Dialog state
  const [confirmDialog, setConfirmDialog] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    confirmLabel?: string;
    cancelLabel?: string;
    type?: 'danger' | 'warning' | 'info' | 'success' | 'tambah';
    singleButton?: boolean;
    details?: React.ReactNode;
    onConfirm: () => void | Promise<void>;
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => {},
  });

  const showToast = (
    type: 'success' | 'error' | 'info' | 'warning',
    message: string,
    title?: string,
    category?: 'tambah' | 'delete' | 'general',
    action?: { label: string; onClick: () => void }
  ) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newToast: ToastMessage = {
      id,
      type,
      message,
      title,
      timestamp: Date.now(),
      category,
      action,
    };
    setToasts((prev) => [newToast, ...prev]);

    const timeoutDuration = action ? 8000 : 5500;
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, timeoutDuration);
  };

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const refreshSupabaseData = useCallback(async (user: User | null) => {
    if (!user) {
      setItems([]);
      setAccounts([]);
      setCategories(DEFAULT_CATEGORY_DEFINITIONS);
      return;
    }

    setCategories(getLocalCategories());
    try {
      if (user.role === 'admin') {
        const nextAccounts = await fetchSupabaseAccountsForAdmin();
        const nextExpenses = await fetchSupabaseTransactions(user, nextAccounts);
        setAccounts(nextAccounts);
        setItems(nextExpenses);
      } else {
        const nextExpenses = await fetchSupabaseTransactions(user);
        setAccounts([]);
        setItems(nextExpenses);
      }
    } catch (err: any) {
      console.error('Supabase sync error:', err);
      showToast(
        'error',
        err?.message || 'Gagal memuat data terbaru dari database Supabase.',
        'Koneksi Database Bermasalah'
      );
    }
  }, []);

  // Re-hydrate fresh user profile (including monthlyBudget) & data from Supabase on initial load
  useEffect(() => {
    let isCancelled = false;

    const hydrateFromSupabase = async () => {
      const cached = getLocalSessionUser();
      if (!cached) return;

      try {
        const freshUser = await refreshSessionUserFromSupabase();
        if (isCancelled) return;
        setCurrentUser(freshUser);
        if (freshUser) {
          await refreshSupabaseData(freshUser);
        } else {
          setItems([]);
          setAccounts([]);
        }
      } catch (err) {
        console.error('Session hydration error:', err);
      }
    };

    hydrateFromSupabase();
    return () => {
      isCancelled = true;
    };
  }, [refreshSupabaseData]);

  // Keep tabs in sync when session storage updates from another tab
  useEffect(() => {
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key && e.key !== 'catat_pengeluaran_current_user_v1') return;
      const latestSession = getLocalSessionUser();
      setCurrentUser(latestSession);
      refreshSupabaseData(latestSession);
    };
    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, [refreshSupabaseData]);

  // Separate and isolate expenses per user
  const currentUserExpenses = useMemo(() => {
    if (!currentUser) return [];
    return items.filter((item) => {
      if (
        item.userEmail &&
        currentUser.email &&
        item.userEmail.toLowerCase() === currentUser.email.toLowerCase()
      ) {
        return true;
      }
      if (item.userId && item.userId === currentUser.id) return true;
      return false;
    });
  }, [items, currentUser]);

  // Auth handlers
  const handleLoginSuccess = async (user: User) => {
    setCurrentUser(user);
    setMainView('expenses');
    await refreshSupabaseData(user);
    showToast(
      'success',
      `Selamat datang, ${user.name}! Anda masuk sebagai peran ${user.role.toUpperCase()}.`,
      'Berhasil Masuk'
    );
  };

  const handleLogout = () => {
    logoutLocal();
    setCurrentUser(null);
    setItems([]);
    setAccounts([]);
    setIsAdminPanelOpen(false);
    setIsUserBackupModalOpen(false);
    setIsUserResetModalOpen(false);
    setMainView('expenses');
    showToast('info', 'Anda telah keluar dari akun.', 'Sampai Jumpa');
  };

  // Extract casual text (uses /api/extract-expenses if available, otherwise local heuristic parser)
  const handleExtract = async (text: string, date: string): Promise<boolean> => {
    if (!currentUser) return false;
    setIsLoading(true);
    setStatusMessage(null);

    try {
      const categoryNames = categories.map((c) => c.name);
      let data: any = null;

      try {
        const res = await fetch('/api/extract-expenses', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            text,
            referenceDate: date,
            categories: categoryNames,
          }),
        });

        const contentType = res.headers.get('content-type') || '';
        if (res.ok && contentType.includes('application/json')) {
          const json = await res.json();
          if (json?.success && Array.isArray(json.items) && json.items.length > 0) {
            data = json;
          }
        }
      } catch {
        data = null;
      }

      if (!data) {
        const heuristicItems = parseExpensesHeuristically(text, date, categoryNames);
        data = {
          success: heuristicItems.length > 0,
          items: heuristicItems,
        };
      }

      if (!data.success || !Array.isArray(data.items) || data.items.length === 0) {
        const errMsg =
          data.error ||
          'Tidak berhasil menemukan nominal atau rincian pengeluaran dalam kalimat tersebut. Sebutkan nama dan jumlah pengeluaran, misalnya "kopi 25rb".';
        setStatusMessage({
          type: 'error',
          message: errMsg,
        });
        showToast('error', errMsg, 'Ekstraksi Gagal');
        return false;
      }

      const rawItems = data.items.map((item: any) => ({
        tanggal: item.tanggal || date || getTodayDateString(),
        kategori: (item.kategori as ExpenseCategory) || 'Lainnya',
        keterangan: item.keterangan || 'Pengeluaran',
        jumlah: typeof item.jumlah === 'number' ? item.jumlah : parseInt(item.jumlah, 10) || 0,
        rawInputSnippet: text,
      }));

      const newItems = await addSupabaseTransactionsBatch(rawItems, currentUser);
      await refreshSupabaseData(currentUser);

      const msg = `Berhasil mengekstrak ${newItems.length} item pengeluaran!`;
      setStatusMessage({
        type: 'success',
        message: msg,
      });

      const totalBaru = newItems.reduce((s, it) => s + it.jumlah, 0);
      showToast(
        'success',
        `Berhasil menambahkan ${newItems.length} catatan pengeluaran baru (${formatRupiah(totalBaru)})!`,
        'Pengeluaran Ditambahkan',
        'tambah'
      );

      setConfirmDialog({
        isOpen: true,
        title: 'Pengeluaran Berhasil Ditambahkan!',
        message: `Sistem berhasil mengekstrak dan menyimpan ${newItems.length} transaksi pengeluaran baru.`,
        confirmLabel: 'OK, Mantap!',
        singleButton: true,
        type: 'success',
        details: (
          <div className="space-y-2 text-xs">
            <div
              className={`max-h-40 overflow-y-auto space-y-1.5 pr-1 divide-y ${
                theme === 'dark' ? 'divide-[#234034]' : 'divide-[#DFD7EB]'
              }`}
            >
              {newItems.map((it, idx) => (
                <div key={idx} className="flex justify-between items-center pt-1.5">
                  <div>
                    <span
                      className={`font-semibold ${
                        theme === 'dark' ? 'text-[#ECFDF5]' : 'text-[#1E1926]'
                      }`}
                    >
                      {it.keterangan}
                    </span>
                    <span
                      className={`text-[10px] ml-1.5 ${
                        theme === 'dark' ? 'text-[#94B8A8]' : 'text-[#635A73]'
                      }`}
                    >
                      ({it.kategori})
                    </span>
                  </div>
                  <span
                    className={`font-mono font-bold tabular-nums ${
                      theme === 'dark' ? 'text-[#34D399]' : 'text-[#7C3AED]'
                    }`}
                  >
                    {formatRupiah(it.jumlah)}
                  </span>
                </div>
              ))}
            </div>
            <div
              className={`flex justify-between border-t pt-2 font-bold ${
                theme === 'dark'
                  ? 'border-[#234034] text-[#ECFDF5]'
                  : 'border-[#DFD7EB] text-[#1E1926]'
              }`}
            >
              <span>Total Pengeluaran Baru:</span>
              <span
                className={`font-mono text-sm tabular-nums ${
                  theme === 'dark' ? 'text-[#34D399]' : 'text-[#7C3AED]'
                }`}
              >
                {formatRupiah(totalBaru)}
              </span>
            </div>
          </div>
        ),
        onConfirm: () => {},
      });

      setTimeout(() => {
        setStatusMessage((prev) => (prev?.type === 'success' ? null : prev));
      }, 5000);

      return true;
    } catch (err: any) {
      console.error('Extraction error:', err);
      const errMsg =
        err?.message ||
        'Gagal memproses pengeluaran. Silakan periksa input Anda dan coba lagi.';
      setStatusMessage({
        type: 'error',
        message: errMsg,
      });
      showToast('error', errMsg, 'Ekstraksi Gagal');
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  // Single delete request with confirmation alert modal & undo alert
  const handleDeleteItemRequest = (item: ExpenseItem) => {
    if (!currentUser) return;
    setConfirmDialog({
      isOpen: true,
      title: 'Hapus Catatan Pengeluaran?',
      message: `Apakah Anda yakin ingin menghapus catatan "${item.keterangan}" sebesar ${formatRupiah(item.jumlah)}?`,
      confirmLabel: 'Ya, Hapus Data',
      cancelLabel: 'Batal',
      type: 'danger',
      details: (
        <div className="flex justify-between items-center text-xs">
          <span>
            Kategori: {item.kategori} &bull; {formatDateIndonesian(item.tanggal)}
          </span>
          <span className="font-mono font-bold text-rose-400">{formatRupiah(item.jumlah)}</span>
        </div>
      ),
      onConfirm: async () => {
        const deletedItem = item;
        try {
          await deleteSupabaseTransaction(item.id, currentUser);
          await refreshSupabaseData(currentUser);
          showToast(
            'success',
            `Pengeluaran "${item.keterangan}" (${formatRupiah(item.jumlah)}) telah dihapus.`,
            'Data Terhapus',
            'delete',
            {
              label: 'Urungkan Hapus',
              onClick: async () => {
                try {
                  await restoreSupabaseTransactions([deletedItem], currentUser);
                  await refreshSupabaseData(currentUser);
                  showToast(
                    'info',
                    `Catatan "${deletedItem.keterangan}" telah dipulihkan kembali.`,
                    'Penghapusan Dibatalkan',
                    'tambah'
                  );
                } catch (err: any) {
                  showToast('error', err?.message || 'Gagal memulihkan catatan.');
                }
              },
            }
          );
        } catch (err: any) {
          showToast('error', err?.message || 'Gagal menghapus data dari Supabase.');
        }
      },
    });
  };

  // Multi-delete request with confirmation alert modal & undo alert
  const handleMultiDeleteRequest = (selectedIds: string[], totalNominal: number) => {
    if (!currentUser) return;
    setConfirmDialog({
      isOpen: true,
      title: `Konfirmasi Hapus ${selectedIds.length} Transaksi`,
      message: `Anda akan menghapus ${selectedIds.length} catatan transaksi secara permanen dengan total pengeluaran ${formatRupiah(totalNominal)}.`,
      confirmLabel: `Ya, Hapus ${selectedIds.length} Item`,
      cancelLabel: 'Batal',
      type: 'danger',
      details: (
        <div className="space-y-1 text-xs">
          <div className="flex justify-between">
            <span className={theme === 'dark' ? 'text-[#94B8A8]' : 'text-[#635A73]'}>
              Jumlah transaksi:
            </span>
            <span
              className={`font-semibold ${
                theme === 'dark' ? 'text-[#ECFDF5]' : 'text-[#1E1926]'
              }`}
            >
              {selectedIds.length} item
            </span>
          </div>
          <div className="flex justify-between">
            <span className={theme === 'dark' ? 'text-[#94B8A8]' : 'text-[#635A73]'}>
              Total nominal yang akan dihapus:
            </span>
            <span className="font-mono font-bold text-rose-500 tabular-nums">
              {formatRupiah(totalNominal)}
            </span>
          </div>
        </div>
      ),
      onConfirm: async () => {
        const idSet = new Set(selectedIds);
        const backupDeleted = items.filter((i) => idSet.has(i.id));
        try {
          await bulkDeleteSupabaseTransactions(selectedIds, currentUser);
          await refreshSupabaseData(currentUser);
          showToast(
            'success',
            `Berhasil menghapus ${selectedIds.length} catatan pengeluaran terpilih (${formatRupiah(totalNominal)}).`,
            'Multi-Delete Selesai',
            'delete',
            {
              label: 'Urungkan Hapus Semua',
              onClick: async () => {
                try {
                  await restoreSupabaseTransactions(backupDeleted, currentUser);
                  await refreshSupabaseData(currentUser);
                  showToast(
                    'info',
                    `${backupDeleted.length} transaksi telah dipulihkan kembali.`,
                    'Penghapusan Dibatalkan',
                    'tambah'
                  );
                } catch (err: any) {
                  showToast('error', err?.message || 'Gagal memulihkan transaksi.');
                }
              },
            }
          );
        } catch (err: any) {
          showToast('error', err?.message || 'Gagal menghapus data dari Supabase.');
        }
      },
    });
  };

  // Quick edit date directly from table row
  const handleQuickUpdateDate = async (id: string, newDate: string) => {
    if (!currentUser) return;
    try {
      await updateSupabaseTransaction(id, { tanggal: newDate }, currentUser);
      await refreshSupabaseData(currentUser);
      showToast('info', 'Tanggal pengeluaran berhasil diperbarui.', 'Tanggal Diubah');
    } catch (err: any) {
      showToast('error', err?.message || 'Gagal memperbarui tanggal di Supabase.');
    }
  };

  const handleEditItem = (item: ExpenseItem) => {
    setEditingItem(item);
    setIsEditModalOpen(true);
  };

  const handleAddNewManual = () => {
    setEditingItem(null);
    setIsEditModalOpen(true);
  };

  const handleSaveEdit = async (data: Partial<ExpenseItem> & { id?: string }) => {
    if (!currentUser) return;
    if (data.id) {
      try {
        await updateSupabaseTransaction(
          data.id,
          {
            tanggal: data.tanggal,
            kategori: data.kategori,
            keterangan: data.keterangan,
            jumlah: data.jumlah,
          },
          currentUser
        );
        await refreshSupabaseData(currentUser);
        showToast('success', 'Perubahan catatan pengeluaran berhasil disimpan.', 'Data Diperbarui');
      } catch (err: any) {
        showToast('error', err?.message || 'Gagal memperbarui catatan di Supabase.');
      }
    } else {
      const cleanNominal = data.jumlah || 0;
      const cleanDate = data.tanggal || getTodayDateString();
      const cleanKet = data.keterangan || 'Pengeluaran';
      const cleanKat = data.kategori || 'Makanan & Minuman';

      setConfirmDialog({
        isOpen: true,
        title: 'Konfirmasi Tambah Pengeluaran Baru',
        message: `Apakah Anda yakin ingin menambahkan catatan pengeluaran "${cleanKet}" sebesar ${formatRupiah(cleanNominal)} ke dalam sistem?`,
        confirmLabel: 'Ya, Tambahkan Sekarang',
        cancelLabel: 'Batal',
        type: 'tambah',
        singleButton: false,
        details: (
          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className={theme === 'dark' ? 'text-[#94B8A8]' : 'text-[#635A73]'}>
                Keterangan:
              </span>
              <span
                className={`font-semibold ${
                  theme === 'dark' ? 'text-[#ECFDF5]' : 'text-[#1E1926]'
                }`}
              >
                {cleanKet}
              </span>
            </div>
            <div className="flex justify-between">
              <span className={theme === 'dark' ? 'text-[#94B8A8]' : 'text-[#635A73]'}>
                Kategori:
              </span>
              <span
                className={`font-semibold ${
                  theme === 'dark' ? 'text-[#34D399]' : 'text-[#7C3AED]'
                }`}
              >
                {cleanKat}
              </span>
            </div>
            <div className="flex justify-between">
              <span className={theme === 'dark' ? 'text-[#94B8A8]' : 'text-[#635A73]'}>
                Tanggal:
              </span>
              <span
                className={`font-semibold ${
                  theme === 'dark' ? 'text-[#ECFDF5]' : 'text-[#1E1926]'
                }`}
              >
                {formatDateIndonesian(cleanDate)}
              </span>
            </div>
            <div
              className={`flex justify-between border-t pt-1.5 mt-1 font-bold ${
                theme === 'dark'
                  ? 'border-[#234034] text-[#ECFDF5]'
                  : 'border-[#DFD7EB] text-[#1E1926]'
              }`}
            >
              <span
                className={`font-medium ${
                  theme === 'dark' ? 'text-[#94B8A8]' : 'text-[#635A73]'
                }`}
              >
                Total Nominal:
              </span>
              <span
                className={`font-mono text-sm tabular-nums ${
                  theme === 'dark' ? 'text-[#34D399]' : 'text-[#7C3AED]'
                }`}
              >
                {formatRupiah(cleanNominal)}
              </span>
            </div>
          </div>
        ),
        onConfirm: async () => {
          try {
            const added = await addSupabaseTransactionsBatch(
              [
                {
                  tanggal: cleanDate,
                  kategori: cleanKat,
                  keterangan: cleanKet,
                  jumlah: cleanNominal,
                },
              ],
              currentUser
            );
            await refreshSupabaseData(currentUser);
            const created = added[0];
            if (created) {
              showToast(
                'success',
                `Pengeluaran "${created.keterangan}" (${formatRupiah(created.jumlah)}) pada tanggal ${formatDateIndonesian(created.tanggal)} berhasil ditambahkan!`,
                'Pengeluaran Baru Ditambahkan',
                'tambah'
              );
            }
          } catch (err: any) {
            showToast('error', err?.message || 'Gagal menyimpan catatan ke Supabase.');
          }
        },
      });
    }
  };

  const handleClearAll = () => {
    if (!currentUser) return;
    const isTargetAdmin = currentUser.role === 'admin';
    const targetExpenses = isTargetAdmin ? items : currentUserExpenses;
    const targetCount = targetExpenses.length;

    if (targetCount === 0) {
      showToast('info', 'Tidak ada data pengeluaran yang perlu dikosongkan.');
      return;
    }

    setConfirmDialog({
      isOpen: true,
      title: isTargetAdmin
        ? 'Hapus Seluruh Data Pengeluaran Sistem?'
        : 'Hapus Seluruh Riwayat Pengeluaran Anda?',
      message: isTargetAdmin
        ? `Sebagai Administrator, apakah Anda yakin ingin mengosongkan seluruh riwayat pengeluaran sistem (${targetCount} item)?`
        : `Apakah Anda yakin ingin mengosongkan seluruh riwayat catatan pengeluaran akun Anda (${targetCount} item)? Data pengguna lain tidak akan terpengaruh.`,
      confirmLabel: 'Ya, Kosongkan Data',
      cancelLabel: 'Batal',
      type: 'danger',
      onConfirm: async () => {
        const backupTarget = [...targetExpenses];
        const targetIds = targetExpenses.map((t) => t.id);
        try {
          await bulkDeleteSupabaseTransactions(targetIds, currentUser);
          await refreshSupabaseData(currentUser);
          showToast(
            'warning',
            `Riwayat pengeluaran (${backupTarget.length} catatan) telah dikosongkan.`,
            'Data Dikosongkan',
            'delete',
            {
              label: 'Urungkan Pengosongan',
              onClick: async () => {
                try {
                  await restoreSupabaseTransactions(backupTarget, currentUser);
                  await refreshSupabaseData(currentUser);
                  showToast(
                    'info',
                    `${backupTarget.length} catatan pengeluaran telah dipulihkan.`,
                    'Data Dipulihkan',
                    'tambah'
                  );
                } catch (err: any) {
                  showToast('error', err?.message || 'Gagal memulihkan data.');
                }
              },
            }
          );
        } catch (err: any) {
          showToast('error', err?.message || 'Gagal mengosongkan data di Supabase.');
        }
      },
    });
  };

  const handleExportJson = () => {
    const targetExpenses = currentUser?.role === 'admin' ? items : currentUserExpenses;
    if (targetExpenses.length === 0) {
      showToast('warning', 'Tidak ada data pengeluaran untuk diekspor ke JSON.');
      return;
    }

    const cleanData = targetExpenses.map((i) => ({
      tanggal: i.tanggal,
      kategori: i.kategori,
      keterangan: i.keterangan,
      jumlah: i.jumlah,
      pengguna: i.userName || currentUser?.name,
      email: i.userEmail || currentUser?.email,
    }));
    const payload = {
      metadata: {
        totalItem: targetExpenses.length,
        totalPengeluaran: targetExpenses.reduce((acc, curr) => acc + curr.jumlah, 0),
        mataUang: 'IDR',
        tanggalEkspor: new Date().toISOString(),
        pemilikAkun: currentUser ? `${currentUser.name} (${currentUser.email})` : 'Pengguna',
        peran: currentUser?.role || 'user',
      },
      pengeluaran: cleanData,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `catatan-pengeluaran-${
      currentUser?.name.toLowerCase().replace(/\s+/g, '-') || 'user'
    }-${getTodayDateString()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    showToast(
      'info',
      'File JSON data pengeluaran akun Anda berhasil diunduh.',
      'Ekspor JSON Selesai'
    );
  };

  const handleExportPdf = () => {
    const targetExpenses = currentUser?.role === 'admin' ? items : currentUserExpenses;
    if (targetExpenses.length === 0) {
      showToast('warning', 'Tidak ada data pengeluaran untuk diekspor ke PDF.');
      return;
    }
    try {
      exportExpensesToPdf(targetExpenses, currentUser);
      showToast(
        'success',
        'Laporan pengeluaran keuangan format PDF berhasil diunduh.',
        'Ekspor PDF Selesai'
      );
    } catch (e: any) {
      console.error('PDF export error:', e);
      showToast('error', 'Gagal membuat dokumen PDF: ' + (e?.message || 'Error'));
    }
  };

  const handleRestoreData = async (newExpenses: ExpenseItem[]) => {
    if (!currentUser) return;
    await restoreSupabaseTransactions(newExpenses, currentUser);
    await refreshSupabaseData(currentUser);
  };

  const handleUpdateMonthlyBudget = async (newBudget: number) => {
    if (!currentUser) return;
    try {
      const updatedUser = await updateSupabaseMonthlyBudget(currentUser, newBudget);
      setCurrentUser(updatedUser);
      showToast(
        'success',
        `Plafon anggaran bulanan sebesar ${formatRupiah(updatedUser.monthlyBudget ?? 0)} berhasil disimpan.`,
        'Plafon Anggaran Disimpan'
      );
    } catch (err: any) {
      showToast('error', err?.message || 'Gagal menyimpan plafon anggaran ke Supabase.');
    }
  };

  const handleDeleteUserRequest = (target: {
    id: string;
    name: string;
    email: string;
    username?: string;
    txCount: number;
    totalAmount: number;
  }) => {
    if (!currentUser || currentUser.role !== 'admin') return;
    if (target.id === currentUser.id) {
      showToast('error', 'Akun Administrator yang sedang aktif tidak dapat dihapus.');
      return;
    }

    setConfirmDialog({
      isOpen: true,
      title: `Hapus Pengguna "${target.name}"?`,
      message: `Akun pengguna "${target.name}" beserta seluruh data pengeluarannya di admin (${target.txCount} transaksi) akan dihapus secara permanen dan tidak dapat dibatalkan.`,
      confirmLabel: 'Ya, Hapus Pengguna & Data',
      cancelLabel: 'Batal',
      type: 'danger',
      details: (
        <div className="space-y-1.5 text-xs">
          <div className="flex justify-between gap-3">
            <span className={theme === 'dark' ? 'text-[#94B8A8]' : 'text-[#635A73]'}>
              Pengguna:
            </span>
            <span
              className={`font-semibold text-right ${
                theme === 'dark' ? 'text-[#ECFDF5]' : 'text-[#1E1926]'
              }`}
            >
              {target.name} ({target.email || '-'})
            </span>
          </div>
          <div className="flex justify-between gap-3">
            <span className={theme === 'dark' ? 'text-[#94B8A8]' : 'text-[#635A73]'}>
              Transaksi yang ikut dihapus:
            </span>
            <span className="font-mono font-bold text-rose-500 tabular-nums">
              {target.txCount} catatan ({formatRupiah(target.totalAmount)})
            </span>
          </div>
        </div>
      ),
      onConfirm: async () => {
        try {
          const res = await adminDeleteSupabaseUserAndData(target.id, currentUser.id);
          setAccounts(res.accounts);
          setItems(res.expenses);

          if (adminTargetUserId === target.id) {
            setAdminTargetUserId(undefined);
          }

          showToast(
            'success',
            `Akun "${target.name}" dan ${res.deletedExpensesCount} data pengeluarannya berhasil dihapus.`,
            'Pengguna Dihapus',
            'delete'
          );
        } catch (err: any) {
          showToast(
            'error',
            err?.message || 'Gagal menghapus akun pengguna dan datanya.',
            'Penghapusan Gagal'
          );
        }
      },
    });
  };

  // If user is not logged in, always show AuthScreen (Login / Register / Admin / Forgot Password)
  if (!currentUser) {
    return (
      <>
        <AuthScreen
          onLoginSuccess={handleLoginSuccess}
          theme={theme}
          onToggleTheme={handleToggleTheme}
        />
        <ToastAlertContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  return (
    <div
      className={`min-h-screen ${
        theme === 'dark' ? 'bg-[#091712] text-[#ECFDF5]' : 'bg-[#F5F2FA] text-[#1E1926]'
      } flex flex-col font-sans transition-colors duration-300 antialiased relative selection:bg-violet-500/20 selection:text-violet-900 dark:selection:bg-emerald-500/30 dark:selection:text-emerald-200`}
    >
      {/* Subtle Ambient Background */}
      <InteractiveBackgroundCanvas theme={theme} intensity="subtle" />

      {/* Top Navigation */}
      <Navbar
        itemCount={currentUser.role === 'admin' ? items.length : currentUserExpenses.length}
        currentUser={currentUser}
        activeMainView={mainView}
        onChangeMainView={setMainView}
        onClearAll={handleClearAll}
        onExportJson={handleExportJson}
        onExportPdf={handleExportPdf}
        onOpenAdminPanel={handleOpenAdminPanel}
        onOpenBackupModal={() => setIsUserBackupModalOpen(true)}
        onOpenUserResetModal={() => setIsUserResetModalOpen(true)}
        onLogout={handleLogout}
        theme={theme}
        onToggleTheme={handleToggleTheme}
      />

      {/* Main Bento Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 relative z-10">
        {currentUser.role === 'admin' ? (
          <AdminUserDataView
            expenses={items}
            accounts={accounts}
            categories={categories}
            onOpenManageCategories={() => handleOpenAdminPanel('categories')}
            onOpenResetPassword={(userId) => handleOpenAdminPanel('reset-password', userId)}
            onOpenBackupRestore={() => handleOpenAdminPanel('backup-restore')}
            onDeleteUser={handleDeleteUserRequest}
            theme={theme}
          />
        ) : mainView === 'dashboard' ? (
          <div className="space-y-6">
            <ExpenseSummary
              items={currentUserExpenses}
              theme={theme}
              userName={currentUser.name}
              userEmail={currentUser.email}
            />

            <VisualDashboard
              items={currentUserExpenses}
              monthlyBudget={currentUser.monthlyBudget ?? 0}
              onUpdateMonthlyBudget={handleUpdateMonthlyBudget}
              theme={theme}
            />
          </div>
        ) : (
          <>
            {/* Asymmetric Bento Row: Dominant Summary Ledger (7/12) + Quick Composer (5/12) */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              <div className="lg:col-span-7 flex flex-col">
                <ExpenseSummary
                  items={currentUserExpenses}
                  theme={theme}
                  userName={currentUser.name}
                  userEmail={currentUser.email}
                />
              </div>
              <div className="lg:col-span-5 flex flex-col">
                <ExpenseInput
                  onExtract={handleExtract}
                  isLoading={isLoading}
                  statusMessage={statusMessage}
                  theme={theme}
                />
              </div>
            </section>

            {/* Structured View Mode Tabs (Tabel vs JSON) */}
            <div className="space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-3 pt-1">
                <div className="flex items-center gap-2.5">
                  <h3
                    className={`text-base sm:text-lg font-bold tracking-tight ${
                      theme === 'dark' ? 'text-[#ECFDF5]' : 'text-[#1E1926]'
                    }`}
                  >
                    Data Pengeluaran Terstruktur
                  </h3>
                  <span
                    className={`text-xs font-medium tabular-nums ${
                      theme === 'dark' ? 'text-[#94B8A8]' : 'text-[#635A73]'
                    }`}
                  >
                    · {currentUserExpenses.length} transaksi
                  </span>
                </div>

                {/* Toggle Table vs JSON */}
                <div
                  className={`inline-flex p-1 rounded-lg border transition-colors duration-300 ${
                    theme === 'dark'
                      ? 'bg-[#12241D] border-[#234034]'
                      : 'bg-white border-[#DFD7EB]'
                  }`}
                >
                  <button
                    type="button"
                    id="tab-view-table"
                    onClick={() => setStructuredSubView('table')}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-bold transition-colors duration-200 cursor-pointer whitespace-nowrap shrink-0 ${
                      structuredSubView === 'table'
                        ? theme === 'dark'
                          ? 'bg-[#10B981] hover:bg-[#059669] text-[#041F15]'
                          : 'bg-[#7C3AED] hover:bg-[#6D28D9] text-white'
                        : theme === 'dark'
                        ? 'text-[#94B8A8] hover:text-[#ECFDF5] hover:bg-[#182E25]'
                        : 'text-[#635A73] hover:text-[#1E1926] hover:bg-[#FAF8FD]'
                    }`}
                  >
                    <Table className="w-3.5 h-3.5" />
                    <span>Tampilan Tabel</span>
                  </button>
                  <button
                    type="button"
                    id="tab-view-json"
                    onClick={() => setStructuredSubView('json')}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-bold transition-colors duration-200 cursor-pointer whitespace-nowrap shrink-0 ${
                      structuredSubView === 'json'
                        ? theme === 'dark'
                          ? 'bg-[#10B981] hover:bg-[#059669] text-[#041F15]'
                          : 'bg-[#7C3AED] hover:bg-[#6D28D9] text-white'
                        : theme === 'dark'
                        ? 'text-[#94B8A8] hover:text-[#ECFDF5] hover:bg-[#182E25]'
                        : 'text-[#635A73] hover:text-[#1E1926] hover:bg-[#FAF8FD]'
                    }`}
                  >
                    <Code2 className="w-3.5 h-3.5" />
                    <span>Format JSON</span>
                  </button>
                </div>
              </div>

              {structuredSubView === 'table' ? (
                <ExpenseTable
                  items={currentUserExpenses}
                  onDeleteItemRequest={handleDeleteItemRequest}
                  onMultiDeleteRequest={handleMultiDeleteRequest}
                  onEditItem={handleEditItem}
                  onAddNewManual={handleAddNewManual}
                  onQuickUpdateDate={handleQuickUpdateDate}
                  categories={categories.map((c) => c.name)}
                  isAdmin={false}
                  theme={theme}
                />
              ) : (
                <JsonViewer items={currentUserExpenses} theme={theme} />
              )}
            </div>
          </>
        )}
      </main>

      {/* Edit/Add Modal */}
      <EditExpenseModal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        onSave={handleSaveEdit}
        initialData={editingItem}
        categories={categories.map((c) => c.name)}
        theme={theme}
      />

      {/* Admin Panel Modal */}
      {currentUser.role === 'admin' && (
        <AdminPanelModal
          isOpen={isAdminPanelOpen}
          onClose={() => setIsAdminPanelOpen(false)}
          currentUser={currentUser}
          expenses={items}
          accounts={accounts}
          categories={categories}
          initialTab={adminInitialTab}
          targetUserId={adminTargetUserId}
          onRestoreData={handleRestoreData}
          onShowToast={showToast}
          onCategoriesUpdated={() => refreshSupabaseData(currentUser)}
          onDeleteUser={handleDeleteUserRequest}
          theme={theme}
        />
      )}

      {/* User Change Password Modal */}
      <UserResetPasswordModal
        isOpen={isUserResetModalOpen}
        onClose={() => setIsUserResetModalOpen(false)}
        currentUser={currentUser}
        onShowToast={showToast}
        theme={theme}
      />

      {/* User Backup & Restore Modal */}
      <UserBackupModal
        isOpen={isUserBackupModalOpen}
        onClose={() => setIsUserBackupModalOpen(false)}
        currentUser={currentUser}
        expenses={currentUser.role === 'admin' ? items : currentUserExpenses}
        categories={categories}
        onRestoreData={handleRestoreData}
        onShowToast={showToast}
        theme={theme}
      />

      {/* Reusable Confirmation Alert Dialog */}
      <ConfirmAlertModal
        isOpen={confirmDialog.isOpen}
        onClose={() => setConfirmDialog((prev) => ({ ...prev, isOpen: false }))}
        onConfirm={confirmDialog.onConfirm}
        title={confirmDialog.title}
        message={confirmDialog.message}
        confirmLabel={confirmDialog.confirmLabel}
        cancelLabel={confirmDialog.cancelLabel}
        type={confirmDialog.type}
        singleButton={confirmDialog.singleButton}
        details={confirmDialog.details}
        theme={theme}
      />

      {/* Floating Animated Toast Alerts */}
      <ToastAlertContainer toasts={toasts} onDismiss={dismissToast} />

      {/* Footer */}
      <footer
        className={`relative z-10 border-t py-6 mt-12 transition-colors duration-300 ${
          theme === 'dark'
            ? 'border-[#234034] bg-[#091712]/95 text-[#94B8A8]'
            : 'border-[#DFD7EB] bg-white/90 text-[#635A73]'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between text-xs gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2
              className={`w-3.5 h-3.5 ${theme === 'dark' ? 'text-[#34D399]' : 'text-[#7C3AED]'}`}
            />
            <span>Format: Tanggal · Kategori · Keterangan · Jumlah (IDR)</span>
          </div>
          <div className="flex items-center gap-3 text-[11px]">
            <span>
              Masuk sebagai:{' '}
              <strong className={theme === 'dark' ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}>
                {currentUser.name}
              </strong>{' '}
              ({currentUser.role.toUpperCase()})
            </span>
            <span>·</span>
            <span>Terhubung ke Supabase</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
