import React, { useState, useMemo, useEffect } from 'react';
import {
  Users,
  Search,
  Filter,
  ArrowUpDown,
  FileSpreadsheet,
  Eye,
  Tag,
  Calendar,
  Wallet,
  ChevronRight,
  KeyRound,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { CategoryDefinition, ExpenseItem, StoredUserAccount } from '../types';
import {
  formatRupiah,
  formatDateIndonesian,
  getCategoryStyle,
} from '../utils/formatters';
import { CategoryIcon } from './CategoryIcon';
import { DEFAULT_CATEGORY_DEFINITIONS } from '../utils/categories';

export interface AdminDeletableUser {
  id: string;
  name: string;
  email: string;
  username?: string;
  txCount: number;
  totalAmount: number;
}

interface AdminUserDataViewProps {
  expenses: ExpenseItem[];
  accounts: StoredUserAccount[];
  categories: CategoryDefinition[];
  onOpenManageCategories: () => void;
  onOpenResetPassword?: (userId?: string) => void;
  onOpenBackupRestore?: () => void;
  onDeleteUser?: (user: AdminDeletableUser) => void;
  theme?: 'dark' | 'light';
}

export const AdminUserDataView: React.FC<AdminUserDataViewProps> = ({
  expenses,
  accounts,
  categories: propCategories,
  onOpenManageCategories,
  onOpenResetPassword,
  onOpenBackupRestore,
  onDeleteUser,
  theme = 'dark',
}) => {
  const isDark = theme === 'dark';
  const [activeTab, setActiveTab] = useState<'transactions' | 'accounts'>('transactions');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedUserFilter, setSelectedUserFilter] = useState<string>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'date-desc' | 'date-asc' | 'amount-desc' | 'amount-asc'>('date-desc');

  const regularUserAccounts = useMemo(
    () => accounts.filter((a) => a.role !== 'admin'),
    [accounts]
  );

  const categories = useMemo(
    () => (propCategories.length > 0 ? propCategories : DEFAULT_CATEGORY_DEFINITIONS),
    [propCategories]
  );

  const accountsMap = useMemo(() => {
    const map = new Map<string, StoredUserAccount>();
    accounts.forEach((acc) => map.set(acc.id, acc));
    return map;
  }, [accounts]);

  const accountsEmailMap = useMemo(() => {
    const map = new Map<string, StoredUserAccount>();
    accounts.forEach((acc) => {
      if (acc.email) {
        map.set(acc.email.toLowerCase(), acc);
      }
    });
    return map;
  }, [accounts]);

  const getItemUser = (item: ExpenseItem) => {
    if (item.userId && accountsMap.has(item.userId)) {
      const acc = accountsMap.get(item.userId)!;
      return { id: acc.id, name: acc.name, email: acc.email, role: acc.role };
    }
    const emailKey = (item.userEmail || '').toLowerCase();
    if (emailKey && accountsEmailMap.has(emailKey)) {
      const acc = accountsEmailMap.get(emailKey)!;
      return { id: acc.id, name: acc.name, email: acc.email, role: acc.role };
    }
    if (item.userName) {
      return { id: item.userId || emailKey || item.userName, name: item.userName, email: item.userEmail || '', role: 'user' };
    }
    return { id: emailKey || 'unknown', name: 'Pengguna', email: item.userEmail || '', role: 'user' };
  };

  const uniqueUsersInExpenses = useMemo(() => {
    const userMap = new Map<string, { id: string; name: string; email: string; count: number; total: number }>();

    regularUserAccounts.forEach((u) => {
      userMap.set(u.id, {
        id: u.id,
        name: u.name,
        email: u.email,
        count: 0,
        total: 0,
      });
    });

    expenses.forEach((item) => {
      const user = getItemUser(item);
      const key = user.id;
      if (!userMap.has(key)) {
        userMap.set(key, {
          id: key,
          name: user.name,
          email: user.email,
          count: 0,
          total: 0,
        });
      }
      const existing = userMap.get(key)!;
      existing.count += 1;
      existing.total += item.jumlah;
    });

    return Array.from(userMap.values());
  }, [expenses, regularUserAccounts, accountsMap, accountsEmailMap]);

  const totalExpenseAmount = useMemo(
    () => expenses.reduce((acc, curr) => acc + curr.jumlah, 0),
    [expenses]
  );

  const filteredExpenses = useMemo(() => {
    return expenses
      .filter((item) => {
        const itemUser = getItemUser(item);
        const matchSearch =
          item.keterangan.toLowerCase().includes(searchTerm.toLowerCase()) ||
          item.kategori.toLowerCase().includes(searchTerm.toLowerCase()) ||
          itemUser.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
          itemUser.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
          item.jumlah.toString().includes(searchTerm);

        const matchUser =
          selectedUserFilter === 'all' ||
          itemUser.id === selectedUserFilter ||
          item.userId === selectedUserFilter ||
          (item.userEmail && item.userEmail.toLowerCase() === selectedUserFilter.toLowerCase()) ||
          itemUser.name === selectedUserFilter;

        const matchCategory =
          selectedCategory === 'all' || item.kategori === selectedCategory;

        return matchSearch && matchUser && matchCategory;
      })
      .sort((a, b) => {
        if (sortBy === 'date-desc') {
          return new Date(b.tanggal).getTime() - new Date(a.tanggal).getTime();
        }
        if (sortBy === 'date-asc') {
          return new Date(a.tanggal).getTime() - new Date(b.tanggal).getTime();
        }
        if (sortBy === 'amount-desc') {
          return b.jumlah - a.jumlah;
        }
        if (sortBy === 'amount-asc') {
          return a.jumlah - b.jumlah;
        }
        return 0;
      });
  }, [expenses, searchTerm, selectedUserFilter, selectedCategory, sortBy, accountsMap, accountsEmailMap]);

  const filteredExpenseAmount = useMemo(
    () => filteredExpenses.reduce((acc, curr) => acc + curr.jumlah, 0),
    [filteredExpenses]
  );

  const userAccountRows = useMemo(() => {
    return uniqueUsersInExpenses.map((u) => {
      const account = accountsMap.get(u.id) || (u.email ? accountsEmailMap.get(u.email.toLowerCase()) : undefined);
      const userTxs = expenses.filter((e) => {
        const resolved = getItemUser(e);
        return (
          resolved.id === u.id ||
          (u.email && e.userEmail && e.userEmail.toLowerCase() === u.email.toLowerCase())
        );
      });
      const totalAmount = userTxs.reduce((sum, curr) => sum + curr.jumlah, 0);
      return {
        ...u,
        username: account?.username,
        isAdmin: account?.role === 'admin',
        txCount: userTxs.length,
        totalAmount,
      };
    });
  }, [uniqueUsersInExpenses, expenses, accountsMap, accountsEmailMap]);

  useEffect(() => {
    if (
      selectedUserFilter !== 'all' &&
      !uniqueUsersInExpenses.some((u) => u.id === selectedUserFilter)
    ) {
      setSelectedUserFilter('all');
    }
  }, [selectedUserFilter, uniqueUsersInExpenses]);

  const handleInspectUserTransactions = (userId: string) => {
    setSelectedUserFilter(userId);
    setActiveTab('transactions');
  };

  return (
    <div className="space-y-5">
      {/* Header Info: Read-Only Admin Mode */}
      <div
        className={`border rounded-xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition-colors duration-300 ${
          isDark
            ? 'bg-[#12241D] border-[#234034] text-[#ECFDF5] fintech-card-dark'
            : 'bg-white border-[#DFD7EB] text-[#1E1926] fintech-card-light'
        }`}
      >
        <div className="flex items-center gap-3.5">
          <div
            className={`w-10 h-10 rounded-lg border flex items-center justify-center shrink-0 ${
              isDark
                ? 'bg-amber-500/15 border-amber-500/30 text-amber-400'
                : 'bg-amber-50 border-amber-200 text-amber-600'
            }`}
          >
            <Eye className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className={`text-base sm:text-lg font-bold ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
                Data Pengguna (Mode Administrator)
              </h2>
              <span
                className={`text-xs font-semibold font-mono ${
                  isDark ? 'text-amber-300' : 'text-amber-700'
                }`}
              >
                · Hanya Lihat Data
              </span>
            </div>
            <p className={`text-xs mt-0.5 ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
              Memantau data seluruh akun dan riwayat transaksi pengguna secara transparan.
            </p>
          </div>
        </div>

        {/* Admin Quick Actions */}
        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <button
            type="button"
            id="btn-admin-view-reset-pw"
            onClick={() => onOpenResetPassword?.()}
            className={`min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              isDark
                ? 'bg-[#182E25] text-[#ECFDF5] hover:bg-[#234034] border-[#234034]'
                : 'bg-[#FAF8FD] text-[#1E1926] hover:bg-[#F5F2FA] border-[#DFD7EB]'
            }`}
            title="Menu Reset Password Pengguna"
          >
            <KeyRound className="w-3.5 h-3.5 text-amber-500" />
            <span>Reset Password</span>
          </button>

          <button
            type="button"
            id="btn-admin-view-backup-restore"
            onClick={() => onOpenBackupRestore?.()}
            className={`min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              isDark
                ? 'bg-[#182E25] text-[#ECFDF5] hover:bg-[#234034] border-[#234034]'
                : 'bg-[#FAF8FD] text-[#1E1926] hover:bg-[#F5F2FA] border-[#DFD7EB]'
            }`}
            title="Fitur Backup dan Restore Database JSON"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'}`} />
            <span>Backup &amp; Restore</span>
          </button>

          <button
            type="button"
            id="btn-admin-view-manage-cat"
            onClick={onOpenManageCategories}
            className={`min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              isDark
                ? 'bg-[#182E25] text-[#ECFDF5] hover:bg-[#234034] border-[#234034]'
                : 'bg-[#FAF8FD] text-[#1E1926] hover:bg-[#F5F2FA] border-[#DFD7EB]'
            }`}
            title="Kelola Daftar Kategori Transaksi"
          >
            <Tag className={`w-3.5 h-3.5 ${isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'}`} />
            <span>Kelola Kategori</span>
          </button>
        </div>
      </div>

      {/* Asymmetric Bento Summary Stat Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-12 gap-4 items-stretch">
        {/* Dominant Nominal Card (5/12) */}
        <div
          className={`col-span-2 lg:col-span-5 border rounded-xl p-5 flex flex-col justify-between transition-colors duration-300 ${
            isDark
              ? 'bg-[#182E25] border-[#234034] text-[#ECFDF5] fintech-card-dark'
              : 'bg-white border-[#DFD7EB] text-[#1E1926] fintech-card-light'
          }`}
        >
          <div className="flex items-center justify-between mb-2">
            <span className={`text-[11px] font-bold uppercase tracking-wider ${isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'}`}>
              Total Nominal Seluruh User
            </span>
            <Wallet className={`w-4 h-4 ${isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'}`} />
          </div>
          <div className={`text-2xl sm:text-3xl font-extrabold font-mono tabular-nums truncate ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
            {formatRupiah(totalExpenseAmount)}
          </div>
          <p className={`text-xs mt-1 font-medium ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
            Akumulasi pengeluaran seluruh akun
          </p>
        </div>

        {/* Total Users (3/12) */}
        <div
          className={`lg:col-span-3 border rounded-xl p-4 sm:p-5 flex flex-col justify-between transition-colors duration-300 ${
            isDark
              ? 'bg-[#12241D] border-[#234034] text-[#ECFDF5] fintech-card-dark'
              : 'bg-white border-[#DFD7EB] text-[#1E1926] fintech-card-light'
          }`}
        >
          <div className="flex items-center justify-between mb-2">
            <span className={`text-xs font-semibold ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>Akun Pengguna</span>
            <Users className={`w-4 h-4 ${isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'}`} />
          </div>
          <div className={`text-2xl font-extrabold font-mono tabular-nums ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
            {uniqueUsersInExpenses.length}
          </div>
          <p className={`text-[11px] mt-1 font-medium ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>Akun terdaftar aktif</p>
        </div>

        {/* Total User Transactions (2/12) */}
        <div
          className={`lg:col-span-2 border rounded-xl p-4 sm:p-5 flex flex-col justify-between transition-colors duration-300 ${
            isDark
              ? 'bg-[#12241D] border-[#234034] text-[#ECFDF5] fintech-card-dark'
              : 'bg-white border-[#DFD7EB] text-[#1E1926] fintech-card-light'
          }`}
        >
          <div className="flex items-center justify-between mb-2">
            <span className={`text-xs font-semibold ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>Transaksi</span>
            <FileSpreadsheet className={`w-4 h-4 ${isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'}`} />
          </div>
          <div className={`text-2xl font-extrabold font-mono tabular-nums ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
            {expenses.length}
          </div>
          <p className={`text-[11px] mt-1 font-medium ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>Total catatan</p>
        </div>

        {/* Categories available (2/12) */}
        <div
          className={`col-span-2 lg:col-span-2 border rounded-xl p-4 sm:p-5 flex flex-col justify-between transition-colors duration-300 ${
            isDark
              ? 'bg-[#12241D] border-[#234034] text-[#ECFDF5] fintech-card-dark'
              : 'bg-white border-[#DFD7EB] text-[#1E1926] fintech-card-light'
          }`}
        >
          <div className="flex items-center justify-between mb-2">
            <span className={`text-xs font-semibold ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>Kategori</span>
            <Tag className={`w-4 h-4 ${isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'}`} />
          </div>
          <div className={`text-2xl font-extrabold font-mono tabular-nums ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
            {categories.length}
          </div>
          <p className={`text-[11px] mt-1 font-medium ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>Kategori aktif</p>
        </div>
      </div>

      {/* Tabs: Transaksi Pengguna vs Akun Pengguna */}
      <div className={`flex items-center justify-between flex-wrap gap-3 border-b pb-3 ${isDark ? 'border-[#234034]' : 'border-[#DFD7EB]'}`}>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            id="tab-admin-transactions"
            onClick={() => setActiveTab('transactions')}
            className={`min-h-[38px] inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'transactions'
                ? isDark
                  ? 'bg-[#10B981] hover:bg-[#059669] text-[#041F15]'
                  : 'bg-[#7C3AED] hover:bg-[#6D28D9] text-white'
                : isDark
                ? 'bg-[#12241D] text-[#94B8A8] hover:text-[#ECFDF5] border border-[#234034]'
                : 'bg-white text-[#635A73] hover:text-[#1E1926] hover:bg-[#FAF8FD] border border-[#DFD7EB]'
            }`}
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Data Transaksi Pengguna ({expenses.length})</span>
          </button>
          <button
            type="button"
            id="tab-admin-accounts"
            onClick={() => setActiveTab('accounts')}
            className={`min-h-[38px] inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'accounts'
                ? isDark
                  ? 'bg-[#10B981] hover:bg-[#059669] text-[#041F15]'
                  : 'bg-[#7C3AED] hover:bg-[#6D28D9] text-white'
                : isDark
                ? 'bg-[#12241D] text-[#94B8A8] hover:text-[#ECFDF5] border border-[#234034]'
                : 'bg-white text-[#635A73] hover:text-[#1E1926] hover:bg-[#FAF8FD] border border-[#DFD7EB]'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Akun Pengguna Terdaftar ({regularUserAccounts.length})</span>
          </button>
        </div>

        {activeTab === 'transactions' && selectedUserFilter !== 'all' && (
          <div className={`inline-flex items-center gap-2 text-xs px-3 py-1.5 rounded-lg font-medium border ${
            isDark
              ? 'text-[#34D399] bg-[#182E25] border-[#234034]'
              : 'text-[#7C3AED] bg-[#FAF8FD] border-[#DFD7EB]'
          }`}>
            <span>Filter Aktif:</span>
            <strong className={isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}>
              {uniqueUsersInExpenses.find((u) => u.id === selectedUserFilter)?.name || selectedUserFilter}
            </strong>
            <button
              type="button"
              onClick={() => setSelectedUserFilter('all')}
              className={`ml-1 text-xs font-bold cursor-pointer ${isDark ? 'text-[#94B8A8] hover:text-rose-400' : 'text-[#635A73] hover:text-rose-600'}`}
              title="Reset filter pengguna"
            >
              &times; Hapus
            </button>
          </div>
        )}
      </div>

      {/* Tab 1: DATA TRANSAKSI PENGGUNA */}
      {activeTab === 'transactions' && (
        <div
          className={`border rounded-xl overflow-hidden transition-colors duration-300 ${
            isDark
              ? 'bg-[#12241D] border-[#234034] fintech-card-dark'
              : 'bg-white border-[#DFD7EB] fintech-card-light'
          }`}
        >
          {/* Unified Controls Strip */}
          <div
            className={`flex flex-col md:flex-row md:items-center justify-between gap-3 p-4 border-b transition-colors duration-300 ${
              isDark ? 'border-[#234034]' : 'border-[#DFD7EB]'
            }`}
          >
            {/* Search Input */}
            <div className="relative flex-1">
              <Search className={`absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`} />
              <input
                id="admin-search-tx"
                type="text"
                placeholder="Cari nama pengguna, email, keterangan, atau nominal..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className={`w-full min-h-[38px] rounded-lg pl-10 pr-3.5 py-2 text-xs sm:text-sm focus:outline-none border transition-colors ${
                  isDark
                    ? 'bg-[#091712] border-[#234034] text-[#ECFDF5] placeholder:text-[#94B8A8]/55 focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/20'
                    : 'bg-[#FAF8FD] border-[#DFD7EB] text-[#1E1926] placeholder:text-[#635A73]/65 focus:border-[#7C3AED] focus:ring-2 focus:ring-[#7C3AED]/15 focus:bg-white'
                }`}
              />
            </div>

            {/* Dropdown Filters */}
            <div className="flex items-center gap-2 flex-wrap">
              <div
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs border min-h-[38px] transition-colors ${
                  isDark
                    ? 'bg-[#182E25] border-[#234034] text-[#ECFDF5]'
                    : 'bg-[#FAF8FD] border-[#DFD7EB] text-[#1E1926]'
                }`}
              >
                <Users className={`w-3.5 h-3.5 shrink-0 ${isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'}`} />
                <select
                  id="admin-select-user"
                  value={selectedUserFilter}
                  onChange={(e) => setSelectedUserFilter(e.target.value)}
                  className={`bg-transparent focus:outline-none cursor-pointer border-none text-xs max-w-[160px] truncate font-medium ${
                    isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'
                  }`}
                >
                  <option value="all" className={isDark ? 'bg-[#12241D] text-[#ECFDF5]' : 'bg-white text-[#1E1926]'}>
                    Semua Pengguna ({uniqueUsersInExpenses.length})
                  </option>
                  {uniqueUsersInExpenses.map((u) => (
                    <option key={u.id} value={u.id} className={isDark ? 'bg-[#12241D] text-[#ECFDF5]' : 'bg-white text-[#1E1926]'}>
                      {u.name}
                    </option>
                  ))}
                </select>
              </div>

              <div
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs border min-h-[38px] transition-colors ${
                  isDark
                    ? 'bg-[#182E25] border-[#234034] text-[#ECFDF5]'
                    : 'bg-[#FAF8FD] border-[#DFD7EB] text-[#1E1926]'
                }`}
              >
                <Filter className={`w-3.5 h-3.5 shrink-0 ${isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'}`} />
                <select
                  id="admin-select-cat"
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                  className={`bg-transparent focus:outline-none cursor-pointer border-none text-xs max-w-[150px] truncate font-medium ${
                    isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'
                  }`}
                >
                  <option value="all" className={isDark ? 'bg-[#12241D] text-[#ECFDF5]' : 'bg-white text-[#1E1926]'}>
                    Semua Kategori
                  </option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.name} className={isDark ? 'bg-[#12241D] text-[#ECFDF5]' : 'bg-white text-[#1E1926]'}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>

              <div
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs border min-h-[38px] transition-colors ${
                  isDark
                    ? 'bg-[#182E25] border-[#234034] text-[#ECFDF5]'
                    : 'bg-[#FAF8FD] border-[#DFD7EB] text-[#1E1926]'
                }`}
              >
                <ArrowUpDown className={`w-3.5 h-3.5 shrink-0 ${isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'}`} />
                <select
                  id="admin-select-sort"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as any)}
                  className={`bg-transparent focus:outline-none cursor-pointer border-none text-xs font-medium ${
                    isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'
                  }`}
                >
                  <option value="date-desc" className={isDark ? 'bg-[#12241D] text-[#ECFDF5]' : 'bg-white text-[#1E1926]'}>
                    Tanggal (Terbaru)
                  </option>
                  <option value="date-asc" className={isDark ? 'bg-[#12241D] text-[#ECFDF5]' : 'bg-white text-[#1E1926]'}>
                    Tanggal (Terlama)
                  </option>
                  <option value="amount-desc" className={isDark ? 'bg-[#12241D] text-[#ECFDF5]' : 'bg-white text-[#1E1926]'}>
                    Nominal (Terbesar)
                  </option>
                  <option value="amount-asc" className={isDark ? 'bg-[#12241D] text-[#ECFDF5]' : 'bg-white text-[#1E1926]'}>
                    Nominal (Terkecil)
                  </option>
                </select>
              </div>
            </div>
          </div>

          <div>
            {filteredExpenses.length === 0 ? (
              <div className={`p-8 sm:p-12 text-center text-xs ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
                Tidak ada data transaksi yang sesuai filter pencarian.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead
                    className={`border-b text-[11px] font-bold uppercase tracking-wider ${
                      isDark
                        ? 'bg-[#182E25] border-[#234034] text-[#94B8A8]'
                        : 'bg-[#FAF8FD] border-[#DFD7EB] text-[#635A73]'
                    }`}
                  >
                    <tr>
                      <th scope="col" className="py-3.5 px-3 text-center w-[44px] font-mono">
                        #
                      </th>
                      <th scope="col" className="py-3.5 px-4 w-[140px]">
                        Tanggal
                      </th>
                      <th scope="col" className="py-3.5 px-4 w-[180px]">
                        Pengguna
                      </th>
                      <th scope="col" className="py-3.5 px-4 w-[160px]">
                        Kategori
                      </th>
                      <th scope="col" className="py-3.5 px-4">
                        Keterangan
                      </th>
                      <th scope="col" className="py-3.5 px-4 text-right w-[150px]">
                        Nominal (IDR)
                      </th>
                    </tr>
                  </thead>
                  <tbody className={`divide-y ${isDark ? 'divide-[#234034]' : 'divide-[#DFD7EB]'}`}>
                    {filteredExpenses.map((item, index) => {
                      const itemUser = getItemUser(item);
                      const catStyle = getCategoryStyle(item.kategori);

                      return (
                        <tr
                          key={item.id}
                          className={`transition-colors ${
                            isDark ? 'hover:bg-[#182E25]/65 text-[#ECFDF5]' : 'hover:bg-[#FAF8FD] text-[#1E1926]'
                          }`}
                        >
                          <td className={`py-3.5 px-3 text-center whitespace-nowrap font-mono text-[11px] tabular-nums ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
                            {index + 1}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap font-medium text-xs tabular-nums">
                            <div className="flex items-center gap-1.5">
                              <Calendar className={`w-3.5 h-3.5 ${isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'}`} />
                              <span>{formatDateIndonesian(item.tanggal)}</span>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <div className={`w-7 h-7 rounded-md border flex items-center justify-center text-xs font-bold shrink-0 ${
                                isDark
                                  ? 'bg-[#182E25] border-[#234034] text-[#34D399]'
                                  : 'bg-[#FAF8FD] border-[#DFD7EB] text-[#7C3AED]'
                              }`}>
                                {itemUser.name.charAt(0).toUpperCase()}
                              </div>
                              <div className="min-w-0">
                                <div className={`font-semibold truncate text-xs ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
                                  {itemUser.name}
                                </div>
                                <div className={`text-[10px] truncate ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
                                  {itemUser.email}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span className={`inline-flex items-center gap-2 text-xs font-semibold ${catStyle.text}`}>
                              <span className={`w-2 h-2 rounded-full shrink-0 ${catStyle.dot}`} />
                              <CategoryIcon category={item.kategori} className="w-3.5 h-3.5 shrink-0" />
                              <span>{item.kategori}</span>
                            </span>
                          </td>
                          <td className={`py-3.5 px-4 font-medium ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
                            <div className="flex flex-col">
                              <span>{item.keterangan}</span>
                              {item.rawInputSnippet && (
                                <span className={`text-[10px] italic truncate max-w-sm font-normal ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
                                  Dari input: &ldquo;{item.rawInputSnippet}&rdquo;
                                </span>
                              )}
                            </div>
                          </td>
                          <td className={`py-3.5 px-4 text-right whitespace-nowrap font-mono tabular-nums font-extrabold text-sm ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
                            {formatRupiah(item.jumlah)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* Table Footer with Summary Stats */}
            {filteredExpenses.length > 0 && (
              <div
                className={`p-4 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs ${
                  isDark
                    ? 'bg-[#182E25] border-[#234034] text-[#94B8A8]'
                    : 'bg-[#FAF8FD] border-[#DFD7EB] text-[#635A73]'
                }`}
              >
                <span className="tabular-nums">
                  Menampilkan <strong className={isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}>{filteredExpenses.length}</strong> transaksi dari{' '}
                  <strong className={isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}>{uniqueUsersInExpenses.length}</strong> pengguna
                </span>
                <div className="flex items-center gap-2">
                  <span>Subtotal Terfilter:</span>
                  <span className={`font-mono tabular-nums font-bold text-sm ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
                    {formatRupiah(filteredExpenseAmount)}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 2: DAFTAR AKUN PENGGUNA */}
      {activeTab === 'accounts' && (
        <div
          className={`border rounded-xl overflow-hidden transition-colors duration-300 ${
            isDark
              ? 'bg-[#12241D] border-[#234034] fintech-card-dark'
              : 'bg-white border-[#DFD7EB] fintech-card-light'
          }`}
        >
          <div className={`p-5 border-b flex items-center justify-between gap-3 ${isDark ? 'border-[#234034]' : 'border-[#DFD7EB]'}`}>
            <div>
              <h3 className={`text-sm font-bold flex items-center gap-2 ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
                <Users className={`w-4 h-4 ${isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'}`} />
                <span>Daftar Seluruh Pengguna Sistem</span>
              </h3>
              <p className={`text-xs ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
                Informasi profil pengguna, riwayat pendaftaran, serta volume transaksi pengeluaran.
              </p>
            </div>
            <span
              className={`text-xs font-mono tabular-nums font-bold shrink-0 ${
                isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'
              }`}
            >
              · {userAccountRows.length} Akun
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead
                className={`border-b text-[11px] font-bold uppercase tracking-wider ${
                  isDark
                    ? 'bg-[#182E25] border-[#234034] text-[#94B8A8]'
                    : 'bg-[#FAF8FD] border-[#DFD7EB] text-[#635A73]'
                }`}
              >
                <tr>
                  <th scope="col" className="py-3.5 px-3 w-[44px] text-center font-mono">
                    #
                  </th>
                  <th scope="col" className="py-3.5 px-4">
                    Nama &amp; Email Pengguna
                  </th>
                  <th scope="col" className="py-3.5 px-4 w-[110px]">
                    Role
                  </th>
                  <th scope="col" className="py-3.5 px-4 text-center w-[130px]">
                    Total Transaksi
                  </th>
                  <th scope="col" className="py-3.5 px-4 text-right w-[170px]">
                    Total Pengeluaran
                  </th>
                  <th scope="col" className="py-3.5 px-4 text-center w-[220px]">
                    Aksi
                  </th>
                </tr>
              </thead>
              <tbody className={`divide-y ${isDark ? 'divide-[#234034]' : 'divide-[#DFD7EB]'}`}>
                {userAccountRows.map((u, idx) => (
                  <tr
                    key={u.id}
                    className={`transition-colors ${
                      isDark ? 'hover:bg-[#182E25]/65 text-[#ECFDF5]' : 'hover:bg-[#FAF8FD] text-[#1E1926]'
                    }`}
                  >
                    <td className={`py-3.5 px-3 text-center whitespace-nowrap font-mono text-[11px] tabular-nums ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
                      {idx + 1}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-3">
                        <div className={`w-8 h-8 rounded-md border flex items-center justify-center font-bold text-xs ${
                          isDark
                            ? 'bg-[#182E25] border-[#234034] text-[#34D399]'
                            : 'bg-[#FAF8FD] border-[#DFD7EB] text-[#7C3AED]'
                        }`}>
                          {u.name.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <div className={`font-semibold text-xs ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>{u.name}</div>
                          <div className={`text-[11px] ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>{u.email}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className={`text-xs font-semibold ${isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'}`}>
                        Pengguna
                      </span>
                    </td>
                    <td className={`py-3.5 px-4 text-center whitespace-nowrap font-mono tabular-nums text-xs font-semibold ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
                      {u.txCount} Catatan
                    </td>
                    <td className={`py-3.5 px-4 text-right whitespace-nowrap font-mono tabular-nums text-xs font-bold ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
                      {formatRupiah(u.totalAmount)}
                    </td>
                    <td className="py-3.5 px-4 text-center whitespace-nowrap">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleInspectUserTransactions(u.id)}
                          className={`min-h-[34px] inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-medium transition-colors border cursor-pointer whitespace-nowrap shrink-0 ${
                            isDark
                              ? 'text-[#ECFDF5] bg-[#182E25] hover:bg-[#234034] border-[#234034]'
                              : 'text-[#1E1926] bg-[#FAF8FD] hover:bg-[#F5F2FA] border-[#DFD7EB]'
                          }`}
                          title="Filter transaksi pengguna ini"
                        >
                          <span>Lihat</span>
                          <ChevronRight className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenResetPassword?.(u.id)}
                          className={`min-h-[34px] inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-medium transition-colors border cursor-pointer whitespace-nowrap shrink-0 ${
                            isDark
                              ? 'text-amber-300 bg-amber-500/15 hover:bg-amber-500/25 border-amber-500/30'
                              : 'text-amber-800 bg-amber-50 hover:bg-amber-100 border-amber-200'
                          }`}
                          title={`Reset password akun ${u.name}`}
                        >
                          <KeyRound className="w-3 h-3" />
                          <span>Reset</span>
                        </button>
                        {!u.isAdmin && onDeleteUser && (
                          <button
                            type="button"
                            onClick={() =>
                              onDeleteUser({
                                id: u.id,
                                name: u.name,
                                email: u.email,
                                username: u.username,
                                txCount: u.txCount,
                                totalAmount: u.totalAmount,
                              })
                            }
                            className={`min-h-[34px] inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-medium transition-colors border cursor-pointer whitespace-nowrap shrink-0 ${
                              isDark
                                ? 'text-rose-300 bg-rose-500/15 hover:bg-rose-500/25 border-rose-500/30'
                                : 'text-rose-700 bg-rose-50 hover:bg-rose-100 border-rose-200'
                            }`}
                            title={`Hapus akun dan seluruh data ${u.name}`}
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Hapus</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
