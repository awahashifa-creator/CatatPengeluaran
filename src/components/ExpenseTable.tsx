import React, { useState, useMemo } from 'react';
import {
  Calendar,
  Trash2,
  Edit2,
  Search,
  Filter,
  ArrowUpDown,
  FileSpreadsheet,
  Plus,
  CheckSquare,
  Square,
  Users,
  ShieldCheck,
  Eye,
} from 'lucide-react';
import { ExpenseItem, StoredUserAccount } from '../types';
import {
  formatRupiah,
  formatDateIndonesian,
  getCategoryStyle,
} from '../utils/formatters';
import { CategoryIcon } from './CategoryIcon';
import { DEFAULT_CATEGORY_DEFINITIONS } from '../utils/categories';

interface ExpenseTableProps {
  items: ExpenseItem[];
  onDeleteItemRequest: (item: ExpenseItem) => void;
  onMultiDeleteRequest: (selectedIds: string[], totalNominal: number) => void;
  onEditItem: (item: ExpenseItem) => void;
  onAddNewManual: () => void;
  onQuickUpdateDate: (id: string, newDate: string) => void;
  categories?: string[];
  accounts?: StoredUserAccount[];
  isAdmin?: boolean;
  theme?: 'dark' | 'light';
}

export const ExpenseTable: React.FC<ExpenseTableProps> = ({
  items,
  onDeleteItemRequest,
  onMultiDeleteRequest,
  onEditItem,
  onAddNewManual,
  onQuickUpdateDate,
  categories: customCategories,
  accounts = [],
  isAdmin = false,
  theme = 'dark',
}) => {
  const isDark = theme === 'dark';
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedUserFilter, setSelectedUserFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'date-desc' | 'date-asc' | 'amount-desc' | 'amount-asc'>(
    'date-desc'
  );

  // Multi-delete selection state (only active when !isAdmin)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Inline editing date state (only active when !isAdmin)
  const [editingDateId, setEditingDateId] = useState<string | null>(null);

  // Available categories
  const categories = useMemo(() => {
    if (customCategories && customCategories.length > 0) {
      return customCategories;
    }
    return DEFAULT_CATEGORY_DEFINITIONS.map((c) => c.name);
  }, [customCategories]);

  // Accounts mapping to resolve user names for admin inspection
  const accountsMap = useMemo(() => {
    const map = new Map<string, { name: string; email: string; role: string }>();
    accounts.forEach((acc) => {
      map.set(acc.id, { name: acc.name, email: acc.email, role: acc.role });
    });
    return map;
  }, [accounts]);

  // Helper to get user display details for an item
  const getItemUser = (item: ExpenseItem) => {
    if (item.userId && accountsMap.has(item.userId)) {
      return accountsMap.get(item.userId)!;
    }
    if (item.userName) {
      return { name: item.userName, email: item.userEmail || '', role: 'user' };
    }
    return { name: 'Pengguna', email: item.userEmail || '', role: 'user' };
  };

  // Distinct list of users present in items for admin filter dropdown
  const uniqueUsersInItems = useMemo(() => {
    const userSet = new Map<string, { id: string; name: string; email: string }>();
    items.forEach((it) => {
      const u = getItemUser(it);
      const key = it.userId || u.name;
      if (!userSet.has(key)) {
        userSet.set(key, { id: it.userId || key, name: u.name, email: u.email });
      }
    });
    return Array.from(userSet.values());
  }, [items, accountsMap]);

  // Filter and sort items
  const filteredItems = useMemo(() => {
    return items
      .filter((item) => {
        const matchSearch =
          item.keterangan.toLowerCase().includes(searchTerm.toLowerCase()) ||
          item.kategori.toLowerCase().includes(searchTerm.toLowerCase()) ||
          item.jumlah.toString().includes(searchTerm) ||
          (item.rawInputSnippet &&
            item.rawInputSnippet.toLowerCase().includes(searchTerm.toLowerCase())) ||
          (isAdmin &&
            getItemUser(item).name.toLowerCase().includes(searchTerm.toLowerCase()));

        const matchCategory =
          selectedCategory === 'all' || item.kategori === selectedCategory;

        const matchUser =
          !isAdmin ||
          selectedUserFilter === 'all' ||
          item.userId === selectedUserFilter ||
          getItemUser(item).name === selectedUserFilter;

        return matchSearch && matchCategory && matchUser;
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
  }, [items, searchTerm, selectedCategory, selectedUserFilter, sortBy, isAdmin, accountsMap]);

  const selectedTotalNominal = useMemo(() => {
    return items
      .filter((i) => selectedIds.has(i.id))
      .reduce((sum, curr) => sum + curr.jumlah, 0);
  }, [items, selectedIds]);

  const handleToggleItemSelect = (id: string) => {
    const next = new Set(selectedIds);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    setSelectedIds(next);
  };

  const handleToggleSelectAll = () => {
    if (selectedIds.size === filteredItems.length && filteredItems.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredItems.map((i) => i.id)));
    }
  };

  const isAllSelected =
    filteredItems.length > 0 && selectedIds.size === filteredItems.length;

  const handleTriggerMultiDelete = () => {
    if (selectedIds.size === 0) return;
    onMultiDeleteRequest(Array.from(selectedIds), selectedTotalNominal);
  };

  const handleClearSelection = () => {
    setSelectedIds(new Set());
  };

  return (
    <div className="space-y-4">
      {/* Admin Inspection Banner */}
      {isAdmin && (
        <div
          className={`flex items-center justify-between p-4 rounded-xl border text-xs sm:text-sm font-medium ${
            isDark
              ? 'bg-[#12241D] border-[#234034] text-amber-200'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0">
              <Eye className="w-4 h-4 text-amber-500" />
            </div>
            <div>
              <span className="font-bold block sm:inline">Mode Monitoring Administrator:</span>{' '}
              <span className="opacity-85">
                Melihat seluruh data transaksi pengguna secara transparan (Read-Only).
              </span>
            </div>
          </div>
          <span
            className={`hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold font-mono shrink-0 border ${
              isDark
                ? 'bg-amber-500/10 text-amber-400 border-amber-500/25'
                : 'bg-amber-100 text-amber-900 border-amber-300'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Lihat Saja</span>
          </span>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div
        className={`flex flex-col lg:flex-row lg:items-center justify-between gap-3 p-4 rounded-xl border transition-colors duration-300 ${
          isDark
            ? 'bg-[#12241D] border-[#234034] text-[#ECFDF5] fintech-card-dark'
            : 'bg-white border-[#DFD7EB] text-[#1E1926] fintech-card-light'
        }`}
      >
        {/* Search Input */}
        <div className="relative flex-1">
          <Search
            className={`absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 ${
              isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'
            }`}
          />
          <input
            id="input-search-expenses"
            type="text"
            placeholder={
              isAdmin
                ? 'Cari nama pengguna, keterangan, kategori, atau nominal...'
                : 'Cari keterangan, kategori, atau nominal...'
            }
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className={`w-full min-h-[40px] rounded-lg pl-10 pr-14 py-2 text-xs sm:text-sm font-medium transition-colors duration-200 focus:outline-none border ${
              isDark
                ? 'bg-[#091712] border-[#234034] text-[#ECFDF5] placeholder-[#94B8A8]/55 focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/20'
                : 'bg-[#FAF8FD] border-[#DFD7EB] text-[#1E1926] placeholder-[#635A73]/65 focus:bg-white focus:border-[#7C3AED] focus:ring-2 focus:ring-[#7C3AED]/15'
            }`}
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              className={`absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold cursor-pointer ${
                isDark ? 'text-[#94B8A8] hover:text-[#ECFDF5]' : 'text-[#635A73] hover:text-[#1E1926]'
              }`}
            >
              Hapus
            </button>
          )}
        </div>

        {/* Filters and Actions */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* User Filter (for Admin) */}
          {isAdmin && (
            <div
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs border min-h-[40px] transition-colors duration-200 ${
                isDark
                  ? 'bg-[#182E25] border-[#234034] text-[#ECFDF5]'
                  : 'bg-[#FAF8FD] border-[#DFD7EB] text-[#1E1926]'
              }`}
            >
              <Users className={`w-3.5 h-3.5 shrink-0 ${isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'}`} />
              <select
                id="select-user-filter"
                value={selectedUserFilter}
                onChange={(e) => setSelectedUserFilter(e.target.value)}
                className={`bg-transparent focus:outline-none cursor-pointer border-none text-xs max-w-[150px] truncate font-medium ${
                  isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'
                }`}
              >
                <option value="all" className={isDark ? 'bg-[#12241D] text-[#ECFDF5]' : 'bg-white text-[#1E1926]'}>
                  Semua Pengguna ({uniqueUsersInItems.length})
                </option>
                {uniqueUsersInItems.map((u) => (
                  <option key={u.id} value={u.id} className={isDark ? 'bg-[#12241D] text-[#ECFDF5]' : 'bg-white text-[#1E1926]'}>
                    {u.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Category Filter */}
          <div
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs border min-h-[40px] transition-colors duration-200 ${
              isDark
                ? 'bg-[#182E25] border-[#234034] text-[#ECFDF5]'
                : 'bg-[#FAF8FD] border-[#DFD7EB] text-[#1E1926]'
            }`}
          >
            <Filter className={`w-3.5 h-3.5 shrink-0 ${isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'}`} />
            <select
              id="select-category-filter"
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
                <option key={cat} value={cat} className={isDark ? 'bg-[#12241D] text-[#ECFDF5]' : 'bg-white text-[#1E1926]'}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          {/* Sort By */}
          <div
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs border min-h-[40px] transition-colors duration-200 ${
              isDark
                ? 'bg-[#182E25] border-[#234034] text-[#ECFDF5]'
                : 'bg-[#FAF8FD] border-[#DFD7EB] text-[#1E1926]'
            }`}
          >
            <ArrowUpDown className={`w-3.5 h-3.5 shrink-0 ${isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'}`} />
            <select
              id="select-sort-by"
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

          {/* Add Manual Button (Only for regular users) */}
          {!isAdmin && (
            <button
              id="btn-add-manual-expense"
              type="button"
              onClick={onAddNewManual}
              className={`min-h-[40px] inline-flex items-center gap-1.5 px-4 py-1.5 text-xs sm:text-sm font-bold rounded-lg transition-colors duration-200 cursor-pointer whitespace-nowrap shrink-0 ${
                isDark
                  ? 'bg-[#10B981] hover:bg-[#059669] text-[#041F15]'
                  : 'bg-[#7C3AED] hover:bg-[#6D28D9] text-white'
              }`}
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Manual</span>
            </button>
          )}
        </div>
      </div>

      {/* Multi-Delete Floating Action Bar (User Only) */}
      {!isAdmin && selectedIds.size > 0 && (
        <div
          className={`flex items-center justify-between p-3.5 sm:p-4 rounded-xl border text-xs sm:text-sm flex-wrap gap-2 transition-colors duration-200 ${
            isDark
              ? 'bg-rose-950/70 border-rose-800 text-rose-100'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <span
              className={`font-bold px-2.5 py-0.5 rounded-md border tabular-nums ${
                isDark
                  ? 'bg-rose-500/20 text-rose-300 border-rose-500/30'
                  : 'bg-rose-100 text-rose-700 border-rose-200'
              }`}
            >
              {selectedIds.size} Transaksi Terpilih
            </span>
            <span>
              Total:{' '}
              <strong className={`font-mono text-sm tabular-nums ${isDark ? 'text-rose-200' : 'text-rose-700'}`}>
                {formatRupiah(selectedTotalNominal)}
              </strong>
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleClearSelection}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
                isDark
                  ? 'text-rose-200 hover:text-white hover:bg-rose-900/60'
                  : 'text-rose-700 hover:text-rose-950 hover:bg-rose-100'
              }`}
            >
              Batalkan
            </button>
            <button
              type="button"
              onClick={handleTriggerMultiDelete}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-4 py-1.5 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-lg transition-colors active:scale-[0.99] cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>Hapus {selectedIds.size} Terpilih</span>
            </button>
          </div>
        </div>
      )}

      {/* Main Table & Mobile Cards Container */}
      <div
        className={`border rounded-xl overflow-hidden transition-colors duration-300 ${
          isDark
            ? 'bg-[#12241D] border-[#234034] text-[#ECFDF5] fintech-card-dark'
            : 'bg-white border-[#DFD7EB] text-[#1E1926] fintech-card-light'
        }`}
      >
        {filteredItems.length === 0 ? (
          <div className="p-8 sm:p-14 text-center">
            <div
              className={`w-12 h-12 rounded-xl flex items-center justify-center mx-auto mb-4 border ${
                isDark
                  ? 'bg-[#182E25] border-[#234034] text-[#34D399]'
                  : 'bg-[#FAF8FD] border-[#DFD7EB] text-[#7C3AED]'
              }`}
            >
              <FileSpreadsheet className="w-6 h-6" />
            </div>
            <h3 className={`text-base font-bold mb-1.5 ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
              {items.length === 0 ? 'Belum Ada Catatan Pengeluaran' : 'Tidak Ada Data Yang Sesuai'}
            </h3>
            <p className={`text-xs sm:text-sm max-w-sm mx-auto leading-relaxed ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
              {items.length === 0
                ? isAdmin
                  ? 'Belum ada pengguna yang mencatat transaksi pengeluaran di sistem.'
                  : 'Ketik kalimat seperti "beli kopi 25rb, bensin 50rb" di form atas untuk mulai mencatat pengeluaran Anda.'
                : 'Coba ubah kata kunci pencarian atau sesuaikan pilihan filter kategori.'}
            </p>
          </div>
        ) : (
          <>
            {/* MOBILE-FIRST CARD LIST (Visible on screen < 640px) */}
            <div className={`block sm:hidden divide-y ${isDark ? 'divide-[#234034]' : 'divide-[#DFD7EB]'}`}>
              {/* Mobile Select-All Row */}
              {!isAdmin && (
                <div
                  className={`p-3.5 flex items-center justify-between text-xs font-semibold ${
                    isDark ? 'bg-[#182E25] text-[#ECFDF5]' : 'bg-[#FAF8FD] text-[#1E1926]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={handleToggleSelectAll}
                    className="flex items-center gap-2 min-h-[40px] py-1 px-2 cursor-pointer"
                  >
                    {isAllSelected ? (
                      <CheckSquare className={`w-5 h-5 ${isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'}`} />
                    ) : (
                      <Square className={`w-5 h-5 ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`} />
                    )}
                    <span>{isAllSelected ? 'Batalkan Pilih Semua' : 'Pilih Semua Transaksi'}</span>
                  </button>
                  <span className={`text-xs font-mono tabular-nums ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
                    {filteredItems.length} transaksi
                  </span>
                </div>
              )}

              {filteredItems.map((item, index) => {
                const isSelected = selectedIds.has(item.id);
                const catStyle = getCategoryStyle(item.kategori);

                return (
                  <div
                    key={item.id}
                    className={`p-4 transition-colors space-y-3 ${
                      isSelected
                        ? isDark
                          ? 'bg-[#10B981]/15'
                          : 'bg-[#7C3AED]/10'
                        : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5 flex-1 min-w-0">
                        {!isAdmin ? (
                          <button
                            type="button"
                            onClick={() => handleToggleItemSelect(item.id)}
                            className="p-1 min-w-[38px] min-h-[38px] flex items-center justify-center shrink-0 cursor-pointer"
                          >
                            {isSelected ? (
                              <CheckSquare className={`w-5 h-5 ${isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'}`} />
                            ) : (
                              <Square className={`w-5 h-5 ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`} />
                            )}
                          </button>
                        ) : (
                          <span className={`font-mono text-xs font-bold tabular-nums shrink-0 pt-0.5 ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
                            #{index + 1}
                          </span>
                        )}

                        <div className="min-w-0">
                          <h4 className={`font-bold text-sm leading-snug break-words ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
                            {item.keterangan}
                          </h4>
                          {item.rawInputSnippet && (
                            <p className={`text-[11px] italic truncate max-w-[200px] ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
                              &ldquo;{item.rawInputSnippet}&rdquo;
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Nominal Amount */}
                      <div className="text-right shrink-0">
                        <span className={`font-mono font-extrabold text-base tabular-nums ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
                          {formatRupiah(item.jumlah)}
                        </span>
                      </div>
                    </div>

                    {/* Metadata & Actions Row */}
                    <div className="flex items-center justify-between flex-wrap gap-2 pt-1 text-xs">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold border ${catStyle.bg} ${catStyle.text} ${catStyle.border}`}
                        >
                          <CategoryIcon category={item.kategori} className="w-3 h-3" />
                          <span>{item.kategori}</span>
                        </span>

                        <span className={`flex items-center gap-1 text-[11px] font-medium tabular-nums ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
                          <Calendar className={`w-3 h-3 ${isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'}`} />
                          <span>{formatDateIndonesian(item.tanggal)}</span>
                        </span>
                      </div>

                      {/* Action buttons */}
                      {!isAdmin && (
                        <div className="flex items-center gap-1 shrink-0 ml-auto">
                          <button
                            type="button"
                            onClick={() => onEditItem(item)}
                            className={`min-w-[40px] min-h-[40px] flex items-center justify-center p-2 rounded-lg transition-colors cursor-pointer ${
                              isDark
                                ? 'text-[#94B8A8] hover:text-[#34D399] hover:bg-[#182E25]'
                                : 'text-[#635A73] hover:text-[#7C3AED] hover:bg-[#FAF8FD]'
                            }`}
                            title="Edit"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteItemRequest(item)}
                            className={`min-w-[40px] min-h-[40px] flex items-center justify-center p-2 rounded-lg text-rose-500 hover:text-rose-600 transition-colors cursor-pointer ${
                              isDark ? 'hover:bg-rose-950/40' : 'hover:bg-rose-50'
                            }`}
                            title="Hapus"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* DESKTOP TABULAR VIEW (Visible on screen >= 640px) */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead
                  className={`border-b text-[11px] font-bold uppercase tracking-wider transition-colors duration-300 ${
                    isDark
                      ? 'bg-[#182E25] border-[#234034] text-[#94B8A8]'
                      : 'bg-[#FAF8FD] border-[#DFD7EB] text-[#635A73]'
                  }`}
                >
                  <tr>
                    {/* Checkbox column */}
                    {!isAdmin ? (
                      <th scope="col" className="py-3 px-4 w-[48px] text-center">
                        <button
                          type="button"
                          onClick={handleToggleSelectAll}
                          className="p-1 rounded transition-colors cursor-pointer"
                          title={isAllSelected ? 'Batalkan pilih semua' : 'Pilih semua'}
                        >
                          {isAllSelected ? (
                            <CheckSquare className={`w-4 h-4 ${isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'}`} />
                          ) : (
                            <Square className={`w-4 h-4 ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`} />
                          )}
                        </button>
                      </th>
                    ) : (
                      <th scope="col" className="py-3 px-4 w-[50px] text-center font-mono">
                        #
                      </th>
                    )}

                    <th scope="col" className="py-3 px-4 w-[160px]">
                      Tanggal
                    </th>

                    {isAdmin && (
                      <th scope="col" className="py-3 px-4 w-[180px]">
                        Pemilik Data
                      </th>
                    )}

                    <th scope="col" className="py-3 px-4 w-[175px]">
                      Kategori
                    </th>

                    <th scope="col" className="py-3 px-4">
                      Keterangan
                    </th>

                    <th scope="col" className="py-3 px-4 text-right w-[160px]">
                      Jumlah (IDR)
                    </th>

                    <th scope="col" className="py-3 px-4 text-center w-[110px]">
                      {isAdmin ? 'Hak Akses' : 'Aksi'}
                    </th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${isDark ? 'divide-[#234034]' : 'divide-[#DFD7EB]'}`}>
                  {filteredItems.map((item, index) => {
                    const isSelected = selectedIds.has(item.id);
                    const isEditingDate = editingDateId === item.id;
                    const catStyle = getCategoryStyle(item.kategori);
                    const itemUser = getItemUser(item);

                    return (
                      <tr
                        key={item.id}
                        className={`transition-colors group ${
                          isSelected
                            ? isDark
                              ? 'bg-[#10B981]/15 text-[#ECFDF5]'
                              : 'bg-[#7C3AED]/10 text-[#1E1926]'
                            : isDark
                            ? 'hover:bg-[#182E25]/65'
                            : 'hover:bg-[#FAF8FD]'
                        }`}
                      >
                        {/* Checkbox */}
                        {!isAdmin ? (
                          <td className="py-3.5 px-4 text-center whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => handleToggleItemSelect(item.id)}
                              className="p-1 rounded transition-colors cursor-pointer"
                            >
                              {isSelected ? (
                                <CheckSquare className={`w-4 h-4 ${isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'}`} />
                              ) : (
                                <Square className={`w-4 h-4 ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`} />
                              )}
                            </button>
                          </td>
                        ) : (
                          <td className={`py-3.5 px-4 text-center whitespace-nowrap font-mono text-xs font-bold tabular-nums ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
                            {index + 1}
                          </td>
                        )}

                        {/* Tanggal */}
                        <td className="py-3.5 px-4 whitespace-nowrap font-medium text-xs tabular-nums">
                          {!isAdmin && isEditingDate ? (
                            <div className="flex items-center gap-1.5">
                              <input
                                type="date"
                                defaultValue={item.tanggal}
                                autoFocus
                                onChange={(e) => {
                                  if (e.target.value) {
                                    onQuickUpdateDate(item.id, e.target.value);
                                    setEditingDateId(null);
                                  }
                                }}
                                onBlur={() => setEditingDateId(null)}
                                onClick={(e) => {
                                  try {
                                    (e.currentTarget as any).showPicker?.();
                                  } catch {}
                                }}
                                style={{ colorScheme: isDark ? 'dark' : 'light' }}
                                className={`border rounded-md px-2 py-1 text-xs focus:outline-none ${
                                  isDark
                                    ? 'bg-[#091712] border-[#234034] text-[#ECFDF5]'
                                    : 'bg-white border-[#DFD7EB] text-[#1E1926]'
                                }`}
                              />
                            </div>
                          ) : !isAdmin ? (
                            <button
                              type="button"
                              onClick={() => setEditingDateId(item.id)}
                              className={`flex items-center gap-1.5 transition-colors text-left group/date cursor-pointer ${
                                isDark ? 'text-[#ECFDF5] hover:text-[#34D399]' : 'text-[#1E1926] hover:text-[#7C3AED]'
                              }`}
                              title="Klik untuk ubah tanggal"
                            >
                              <Calendar className={`w-3.5 h-3.5 transition-transform ${isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'}`} />
                              <span>{formatDateIndonesian(item.tanggal)}</span>
                              <span className={`opacity-0 group-hover/date:opacity-100 text-[10px] font-semibold ${isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'}`}>
                                (ubah)
                              </span>
                            </button>
                          ) : (
                            <div className="flex items-center gap-1.5">
                              <Calendar className={`w-3.5 h-3.5 ${isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'}`} />
                              <span>{formatDateIndonesian(item.tanggal)}</span>
                            </div>
                          )}
                        </td>

                        {/* User column (Admin only) */}
                        {isAdmin && (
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
                                <div className={`font-bold text-xs truncate ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
                                  {itemUser.name}
                                </div>
                                <div className={`text-[10px] truncate ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
                                  {itemUser.email}
                                </div>
                              </div>
                            </div>
                          </td>
                        )}

                        {/* Kategori */}
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold border ${catStyle.bg} ${catStyle.text} ${catStyle.border}`}
                          >
                            <CategoryIcon
                              category={item.kategori}
                              className="w-3.5 h-3.5 shrink-0"
                            />
                            <span>{item.kategori}</span>
                          </span>
                        </td>

                        {/* Keterangan */}
                        <td className={`py-3.5 px-4 font-semibold ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
                          <div className="flex flex-col">
                            <span>{item.keterangan}</span>
                            {item.rawInputSnippet && (
                              <span className={`text-[10px] italic truncate max-w-xs font-normal ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
                                Dari: &ldquo;{item.rawInputSnippet}&rdquo;
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Jumlah */}
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <span
                            className={`font-mono font-extrabold text-sm sm:text-base tabular-nums ${
                              isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'
                            }`}
                          >
                            {formatRupiah(item.jumlah)}
                          </span>
                        </td>

                        {/* Aksi */}
                        <td className="py-3.5 px-4 text-center whitespace-nowrap">
                          {isAdmin ? (
                            <span className={`inline-flex items-center gap-1 text-[11px] font-semibold ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
                              <Eye className="w-3.5 h-3.5" />
                              <span>Lihat</span>
                            </span>
                          ) : (
                            <div className="flex items-center justify-center gap-1">
                              <button
                                type="button"
                                id={`btn-edit-expense-${item.id}`}
                                onClick={() => onEditItem(item)}
                                className={`min-w-[32px] min-h-[32px] flex items-center justify-center p-1.5 rounded-md transition-colors cursor-pointer ${
                                  isDark
                                    ? 'text-[#94B8A8] hover:text-[#34D399] hover:bg-[#182E25]'
                                    : 'text-[#635A73] hover:text-[#7C3AED] hover:bg-[#F5F2FA]'
                                }`}
                                title="Edit pengeluaran"
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                id={`btn-delete-expense-${item.id}`}
                                onClick={() => onDeleteItemRequest(item)}
                                className={`min-w-[32px] min-h-[32px] flex items-center justify-center p-1.5 rounded-md text-rose-500 hover:text-rose-600 transition-colors cursor-pointer ${
                                  isDark ? 'hover:bg-rose-950/40' : 'hover:bg-rose-50'
                                }`}
                                title="Hapus pengeluaran"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
