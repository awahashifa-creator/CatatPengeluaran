/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useMemo, useCallback } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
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
  clearLegacyAuthStorage,
  getActiveAuthHeader,
  getCustomSessionUser,
  isAuthOperationInProgress,
  isCustomSessionActive,
  logoutCloud,
  resolveCloudSessionUser,
} from './utils/auth';
import { parseExpensesHeuristically } from './utils/heuristicParser';
import { DEFAULT_CATEGORY_DEFINITIONS } from './utils/categories';
import {
  addExpensesBatch,
  adminDeleteUserAndData,
  bulkDeleteExpenseDocs,
  deleteExpenseDoc,
  restoreDeletedExpenseDoc,
  restoreExpensesToCloud,
  subscribeAllUsersForAdmin,
  subscribeCategories,
  subscribeUserExpenses,
  updateExpenseDoc,
} from './utils/firestoreService';
import {
  addServerExpensesBatch,
  bulkDeleteServerExpenses,
  deleteServerExpense,
  deleteServerUser,
  fetchServerAdminOverview,
  fetchServerCategories,
  fetchServerExpenses,
  restoreServerExpenses,
  updateServerExpense,
} from './utils/serverDataService';
import { exportExpensesToPdf } from './utils/pdfExport';
import { auth } from './lib/firebase';
import { Table, Code2, CheckCircle2, Loader2 } from 'lucide-react';

export default function App() {
  // Authentication state - Always starts unauthenticated on page load
  const [authLoading, setAuthLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<User | null>(() => getCustomSessionUser());
  const [authInitialStep, setAuthInitialStep] = useState<'login' | 'setup-username' | 'verify-email'>('login');
  const [authPendingEmail, setAuthPendingEmail] = useState('');
  const [authSuggestedUsername, setAuthSuggestedUsername] = useState('');
  const [authSuggestedName, setAuthSuggestedName] = useState('');

  // Data states (Firestore for Google users, Express Store for custom email+password users)
  const [firestoreItems, setFirestoreItems] = useState<ExpenseItem[]>([]);
  const [serverItems, setServerItems] = useState<ExpenseItem[]>([]);
  const [firestoreAccounts, setFirestoreAccounts] = useState<StoredUserAccount[]>([]);
  const [serverAccounts, setServerAccounts] = useState<StoredUserAccount[]>([]);
  const [categories, setCategories] = useState<CategoryDefinition[]>(DEFAULT_CATEGORY_DEFINITIONS);

  // UI Navigation states
  const [mainView, setMainView] = useState<'expenses' | 'dashboard'>('expenses');
  const [structuredSubView, setStructuredSubView] = useState<'table' | 'json'>('table');
  const [isLoading, setIsLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Theme state: dark / light mode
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

  // Listen to Firebase Auth state changes (for Google Sign-In sessions)
  useEffect(() => {
    clearLegacyAuthStorage();

    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (isCustomSessionActive()) {
        setAuthLoading(false);
        return;
      }

      if (fbUser && isAuthOperationInProgress()) {
        return;
      }

      if (!fbUser) {
        setCurrentUser(null);
        setFirestoreItems([]);
        setServerItems([]);
        setFirestoreAccounts([]);
        setServerAccounts([]);
        setCategories(DEFAULT_CATEGORY_DEFINITIONS);
        setAuthInitialStep('login');
        setAuthPendingEmail('');
        setAuthSuggestedUsername('');
        setAuthSuggestedName('');
        setAuthLoading(false);
        return;
      }

      try {
        const res = await resolveCloudSessionUser(fbUser);
        if (res.success && res.user) {
          setCurrentUser(res.user);
          setAuthInitialStep('login');
        } else if (res.needsEmailVerification) {
          setCurrentUser(null);
          setAuthPendingEmail(res.email || fbUser.email || '');
          setAuthInitialStep('verify-email');
        } else if (res.needsUsernameSetup) {
          setCurrentUser(null);
          setAuthPendingEmail(res.email || fbUser.email || '');
          setAuthSuggestedUsername(res.suggestedUsername || '');
          setAuthSuggestedName(res.suggestedName || '');
          setAuthInitialStep('setup-username');
        } else {
          setCurrentUser(null);
          setAuthInitialStep('login');
        }
      } catch (err) {
        console.error('Auth state resolution error:', err);
        setCurrentUser(null);
        setAuthInitialStep('login');
      } finally {
        setAuthLoading(false);
      }
    });

    return () => unsubscribe();
  }, []);

  const refreshServerData = useCallback(async (user: User) => {
    try {
      if (user.role === 'admin') {
        const overview = await fetchServerAdminOverview();
        setServerAccounts(overview.accounts);
        setServerItems(overview.expenses);
        if (isCustomSessionActive() && overview.categories.length > 0) {
          setCategories(overview.categories);
        }
      } else if (isCustomSessionActive()) {
        const [exps, cats] = await Promise.all([fetchServerExpenses(), fetchServerCategories()]);
        setServerItems(exps);
        if (cats.length > 0) {
          setCategories(cats);
        }
      }
    } catch (err) {
      console.error('Failed to load server data:', err);
    }
  }, []);

  // Subscribe to Firestore / fetch Server data once authenticated
  useEffect(() => {
    if (!currentUser) {
      setFirestoreItems([]);
      setServerItems([]);
      setFirestoreAccounts([]);
      setServerAccounts([]);
      return;
    }

    if (isCustomSessionActive()) {
      setFirestoreItems([]);
      setFirestoreAccounts([]);
      refreshServerData(currentUser);
      return;
    }

    const isAdmin = currentUser.role === 'admin';
    const unsubExpenses = subscribeUserExpenses(currentUser.id, isAdmin, setFirestoreItems);
    const unsubCategories = subscribeCategories(setCategories);
    const unsubUsers = isAdmin ? subscribeAllUsersForAdmin(setFirestoreAccounts) : undefined;

    return () => {
      unsubExpenses();
      unsubCategories();
      if (unsubUsers) unsubUsers();
    };
  }, [currentUser, refreshServerData]);

  // Unified items and accounts views
  const items = useMemo(() => {
    if (!currentUser) return [];
    if (isCustomSessionActive()) return serverItems;
    if (currentUser.role === 'admin') {
      const seen = new Set(firestoreItems.map((i) => i.id));
      const merged = [...firestoreItems];
      serverItems.forEach((s) => {
        if (!seen.has(s.id)) merged.push(s);
      });
      return merged.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }
    return firestoreItems;
  }, [currentUser, firestoreItems, serverItems]);

  const accounts = useMemo(() => {
    if (!currentUser || currentUser.role !== 'admin') return [];
    if (isCustomSessionActive()) return serverAccounts;
    const seen = new Set(firestoreAccounts.map((a) => a.id));
    const merged = [...firestoreAccounts];
    serverAccounts.forEach((s) => {
      if (!seen.has(s.id)) merged.push(s);
    });
    return merged;
  }, [currentUser, firestoreAccounts, serverAccounts]);

  // Separate and isolate expenses per user
  const currentUserExpenses = useMemo(() => {
    if (!currentUser) return [];
    return items.filter((item) => {
      if (item.userId && item.userId === currentUser.id) return true;
      if (
        item.userEmail &&
        currentUser.email &&
        item.userEmail.toLowerCase() === currentUser.email.toLowerCase()
      ) {
        return true;
      }
      return false;
    });
  }, [items, currentUser]);

  // Auth handlers
  const handleLoginSuccess = (user: User) => {
    setCurrentUser(user);
    setAuthInitialStep('login');
    setMainView('expenses');
    showToast(
      'success',
      `Selamat datang, ${user.name}! Anda masuk sebagai peran ${user.role.toUpperCase()}.`,
      'Berhasil Masuk'
    );
  };

  const handleLogout = async () => {
    await logoutCloud();
    setCurrentUser(null);
    setFirestoreItems([]);
    setServerItems([]);
    setFirestoreAccounts([]);
    setServerAccounts([]);
    setIsAdminPanelOpen(false);
    setIsUserBackupModalOpen(false);
    setIsUserResetModalOpen(false);
    setMainView('expenses');
    setAuthInitialStep('login');
    showToast('info', 'Anda telah keluar dari akun.', 'Sampai Jumpa');
  };

  // Extract casual text using server endpoint and save to active store
  const handleExtract = async (text: string, date: string): Promise<boolean> => {
    if (!currentUser) return false;
    setIsLoading(true);
    setStatusMessage(null);

    try {
      const categoryNames = categories.map((c) => c.name);
      let data: any = null;

      try {
        const authHeaders = await getActiveAuthHeader();
        const res = await fetch('/api/extract-expenses', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...authHeaders,
          },
          body: JSON.stringify({
            text,
            referenceDate: date,
            categories: categoryNames,
          }),
        });

        const contentType = res.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          data = await res.json();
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

      let newItems: ExpenseItem[] = [];
      if (isCustomSessionActive()) {
        newItems = await addServerExpensesBatch(rawItems);
        setServerItems((prev) => [...newItems, ...prev]);
      } else {
        newItems = await addExpensesBatch(rawItems, currentUser);
      }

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
        'Gagal menyimpan atau menghubungi server ekstraksi. Silakan periksa koneksi Anda dan coba lagi.';
      setStatusMessage({
        type: 'error',
        message: errMsg,
      });
      showToast('error', errMsg, 'Koneksi Terganggu');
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
        if (isCustomSessionActive()) {
          await deleteServerExpense(item.id);
          setServerItems((prev) => prev.filter((i) => i.id !== item.id));
        } else {
          await deleteExpenseDoc(item.id);
        }
        showToast(
          'success',
          `Pengeluaran "${item.keterangan}" (${formatRupiah(item.jumlah)}) telah dihapus.`,
          'Data Terhapus',
          'delete',
          {
            label: 'Urungkan Hapus',
            onClick: async () => {
              if (isCustomSessionActive()) {
                const restored = await restoreServerExpenses([deletedItem]);
                setServerItems((prev) => [...restored, ...prev]);
              } else {
                await restoreDeletedExpenseDoc(deletedItem, currentUser);
              }
              showToast(
                'info',
                `Catatan "${deletedItem.keterangan}" telah dipulihkan kembali.`,
                'Penghapusan Dibatalkan',
                'tambah'
              );
            },
          }
        );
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
        if (isCustomSessionActive()) {
          await bulkDeleteServerExpenses(selectedIds);
          setServerItems((prev) => prev.filter((i) => !idSet.has(i.id)));
        } else {
          await bulkDeleteExpenseDocs(selectedIds);
        }
        showToast(
          'success',
          `Berhasil menghapus ${selectedIds.length} catatan pengeluaran terpilih (${formatRupiah(totalNominal)}).`,
          'Multi-Delete Selesai',
          'delete',
          {
            label: 'Urungkan Hapus Semua',
            onClick: async () => {
              if (isCustomSessionActive()) {
                const restored = await restoreServerExpenses(backupDeleted);
                setServerItems((prev) => [...restored, ...prev]);
              } else {
                await restoreExpensesToCloud(backupDeleted, currentUser);
              }
              showToast(
                'info',
                `${backupDeleted.length} transaksi telah dipulihkan kembali.`,
                'Penghapusan Dibatalkan',
                'tambah'
              );
            },
          }
        );
      },
    });
  };

  // Quick edit date directly from table row
  const handleQuickUpdateDate = async (id: string, newDate: string) => {
    if (isCustomSessionActive()) {
      const updated = await updateServerExpense(id, { tanggal: newDate });
      setServerItems((prev) => prev.map((it) => (it.id === id ? updated : it)));
    } else {
      await updateExpenseDoc(id, { tanggal: newDate });
    }
    showToast('info', 'Tanggal pengeluaran berhasil diperbarui.', 'Tanggal Diubah');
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
      if (isCustomSessionActive()) {
        const updated = await updateServerExpense(data.id, {
          tanggal: data.tanggal,
          kategori: data.kategori,
          keterangan: data.keterangan,
          jumlah: data.jumlah,
        });
        setServerItems((prev) => prev.map((it) => (it.id === data.id ? updated : it)));
      } else {
        await updateExpenseDoc(data.id, {
          tanggal: data.tanggal,
          kategori: data.kategori,
          keterangan: data.keterangan,
          jumlah: data.jumlah,
        });
      }
      showToast('success', 'Perubahan catatan pengeluaran berhasil disimpan.', 'Data Diperbarui');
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
          const payload = [
            {
              tanggal: cleanDate,
              kategori: cleanKat,
              keterangan: cleanKet,
              jumlah: cleanNominal,
            },
          ];
          let created: ExpenseItem | undefined;
          if (isCustomSessionActive()) {
            const added = await addServerExpensesBatch(payload);
            setServerItems((prev) => [...added, ...prev]);
            created = added[0];
          } else {
            const added = await addExpensesBatch(payload, currentUser);
            created = added[0];
          }
          if (created) {
            showToast(
              'success',
              `Pengeluaran "${created.keterangan}" (${formatRupiah(created.jumlah)}) pada tanggal ${formatDateIndonesian(created.tanggal)} berhasil ditambahkan!`,
              'Pengeluaran Baru Ditambahkan',
              'tambah'
            );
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
        if (isCustomSessionActive()) {
          await bulkDeleteServerExpenses(targetIds);
          const idSet = new Set(targetIds);
          setServerItems((prev) => prev.filter((it) => !idSet.has(it.id)));
        } else {
          await bulkDeleteExpenseDocs(targetIds);
        }
        showToast(
          'warning',
          `Riwayat pengeluaran (${backupTarget.length} catatan) telah dikosongkan.`,
          'Data Dikosongkan',
          'delete',
          {
            label: 'Urungkan Pengosongan',
            onClick: async () => {
              if (isCustomSessionActive()) {
                const restored = await restoreServerExpenses(backupTarget);
                setServerItems((prev) => [...restored, ...prev]);
              } else {
                await restoreExpensesToCloud(backupTarget, currentUser);
              }
              showToast(
                'info',
                `${backupTarget.length} catatan pengeluaran telah dipulihkan.`,
                'Data Dipulihkan',
                'tambah'
              );
            },
          }
        );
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
    if (isCustomSessionActive()) {
      const restored = await restoreServerExpenses(newExpenses);
      setServerItems((prev) => [...restored, ...prev]);
    } else {
      await restoreExpensesToCloud(newExpenses, currentUser);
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
          let deletedTx = target.txCount;
          if (target.id.startsWith('srv-') || isCustomSessionActive()) {
            const res = await deleteServerUser(target.id);
            setServerAccounts(res.accounts);
            setServerItems(res.expenses);
            deletedTx = res.deletedExpensesCount;
          } else {
            const res = await adminDeleteUserAndData(target.id, target.username);
            deletedTx = res.deletedExpensesCount;
          }

          if (adminTargetUserId === target.id) {
            setAdminTargetUserId(undefined);
          }

          showToast(
            'success',
            `Akun "${target.name}" dan ${deletedTx} data pengeluarannya berhasil dihapus.`,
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

  if (authLoading) {
    return (
      <div
        className={`min-h-screen flex items-center justify-center transition-colors duration-300 ${
          theme === 'dark' ? 'bg-[#091712] text-[#ECFDF5]' : 'bg-[#F5F2FA] text-[#1E1926]'
        }`}
      >
        <div className="flex flex-col items-center gap-3">
          <Loader2
            className={`w-8 h-8 animate-spin ${
              theme === 'dark' ? 'text-[#10B981]' : 'text-[#7C3AED]'
            }`}
          />
          <p className={`text-xs font-medium ${theme === 'dark' ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
            Memuat aplikasi CatatPengeluaran...
          </p>
        </div>
      </div>
    );
  }

  // If user is not logged in, always show AuthScreen (Login / Register / Forgot Password)
  if (!currentUser) {
    return (
      <>
        <AuthScreen
          onLoginSuccess={handleLoginSuccess}
          initialStep={authInitialStep}
          pendingEmail={authPendingEmail}
          suggestedUsername={authSuggestedUsername}
          suggestedName={authSuggestedName}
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

            <VisualDashboard items={currentUserExpenses} theme={theme} />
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
          onCategoriesUpdated={() => {
            if (isCustomSessionActive()) {
              refreshServerData(currentUser);
            }
          }}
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
            <span>Tersinkronisasi otomatis</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
