import React, { useState, useMemo, useEffect } from 'react';
import {
  TrendingUp,
  PieChart as PieChartIcon,
  BarChart3,
  Wallet,
  ArrowUpRight,
  Target,
  Layers,
  Check,
  Loader2,
} from 'lucide-react';
import { ExpenseItem, ExpenseCategory } from '../types';
import { formatRupiah, formatDateIndonesian, CATEGORY_DETAILS } from '../utils/formatters';
import { CategoryIcon } from './CategoryIcon';

interface VisualDashboardProps {
  items: ExpenseItem[];
  monthlyBudget?: number;
  onUpdateMonthlyBudget?: (amount: number) => Promise<void> | void;
  theme?: 'dark' | 'light';
}

type PeriodFilter = 'all' | 'today' | '7days' | 'month';

export const VisualDashboard: React.FC<VisualDashboardProps> = ({
  items,
  monthlyBudget = 0,
  onUpdateMonthlyBudget,
  theme = 'dark',
}) => {
  const isDark = theme === 'dark';
  const [period, setPeriod] = useState<PeriodFilter>('all');
  const [budgetLimit, setBudgetLimit] = useState<number>(monthlyBudget);
  const [budgetInput, setBudgetInput] = useState<string>(
    monthlyBudget > 0 ? String(monthlyBudget) : ''
  );
  const [isSavingBudget, setIsSavingBudget] = useState(false);

  useEffect(() => {
    const clean = Math.max(0, Math.round(monthlyBudget || 0));
    setBudgetLimit(clean);
    setBudgetInput(clean > 0 ? String(clean) : '');
  }, [monthlyBudget]);

  const handleApplyBudget = async (nextBudget: number) => {
    const clean = Math.max(0, Math.round(nextBudget || 0));
    setBudgetLimit(clean);
    setBudgetInput(clean > 0 ? String(clean) : '');
    if (!onUpdateMonthlyBudget) return;
    setIsSavingBudget(true);
    try {
      await onUpdateMonthlyBudget(clean);
    } finally {
      setIsSavingBudget(false);
    }
  };

  const handleSubmitCustomBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = parseInt(budgetInput.replace(/[^\d]/g, ''), 10) || 0;
    await handleApplyBudget(numeric);
  };

  const todayStr = new Date().toISOString().split('T')[0];

  const filteredItems = useMemo(() => {
    if (period === 'all') return items;

    if (period === 'today') {
      return items.filter((item) => item.tanggal === todayStr);
    }
    if (period === '7days') {
      const past7 = new Date();
      past7.setDate(past7.getDate() - 7);
      const past7Str = past7.toISOString().split('T')[0];
      return items.filter((item) => item.tanggal >= past7Str && item.tanggal <= todayStr);
    }
    if (period === 'month') {
      const currentMonthStr = todayStr.substring(0, 7);
      return items.filter((item) => item.tanggal.startsWith(currentMonthStr));
    }
    return items;
  }, [items, period, todayStr]);

  const totalPengeluaran = useMemo(
    () => filteredItems.reduce((acc, curr) => acc + curr.jumlah, 0),
    [filteredItems]
  );

  const averagePengeluaran = useMemo(
    () => (filteredItems.length > 0 ? Math.round(totalPengeluaran / filteredItems.length) : 0),
    [totalPengeluaran, filteredItems]
  );

  const maxPengeluaran = useMemo(
    () => (filteredItems.length > 0 ? Math.max(...filteredItems.map((i) => i.jumlah)) : 0),
    [filteredItems]
  );

  const categoryStats = useMemo(() => {
    const map: Record<string, number> = {};
    for (const item of filteredItems) {
      map[item.kategori] = (map[item.kategori] || 0) + item.jumlah;
    }
    return Object.entries(map)
      .map(([kategori, total]) => ({
        kategori: kategori as ExpenseCategory,
        total,
        percentage: totalPengeluaran > 0 ? (total / totalPengeluaran) * 100 : 0,
        count: filteredItems.filter((i) => i.kategori === kategori).length,
      }))
      .sort((a, b) => b.total - a.total);
  }, [filteredItems, totalPengeluaran]);

  const dailyStats = useMemo(() => {
    const map: Record<string, number> = {};
    for (const item of filteredItems) {
      map[item.tanggal] = (map[item.tanggal] || 0) + item.jumlah;
    }

    const sortedDays = Object.keys(map).sort();
    const recentDays = sortedDays.slice(-7);
    const maxDayTotal = Math.max(...recentDays.map((d) => map[d]), 1);

    return recentDays.map((date) => ({
      date,
      total: map[date],
      heightPercentage: Math.max(12, Math.round((map[date] / maxDayTotal) * 100)),
    }));
  }, [filteredItems]);

  const budgetUsagePercent =
    budgetLimit > 0 ? Math.min(100, Math.round((totalPengeluaran / budgetLimit) * 100)) : 0;
  const remainingBudget = Math.max(0, budgetLimit - totalPengeluaran);

  const cardClass = isDark
    ? 'bg-[#12241D] border-[#234034] text-[#ECFDF5] fintech-card-dark'
    : 'bg-white border-[#DFD7EB] text-[#1E1926] fintech-card-light';

  return (
    <div className="space-y-5">
      {/* Header & Filter Controls */}
      <div
        className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 sm:p-5 rounded-xl border transition-colors duration-300 ${cardClass}`}
      >
        <div className="flex items-center gap-3">
          <div
            className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 border ${
              isDark
                ? 'bg-[#182E25] text-[#34D399] border-[#234034]'
                : 'bg-[#FAF8FD] text-[#7C3AED] border-[#DFD7EB]'
            }`}
          >
            <BarChart3 className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className={`text-sm sm:text-base font-bold ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
                Dashboard Visual Finansial
              </h3>
              <span className={`text-[11px] font-semibold ${isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'}`}>
                · Live Otomatis
              </span>
            </div>
            <p className={`text-xs ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
              Analisis grafik transaksi, performa anggaran, dan distribusi kategori
            </p>
          </div>
        </div>

        {/* Period Filter Buttons */}
        <div
          className={`flex items-center gap-1 p-1 rounded-lg border self-start sm:self-auto transition-colors duration-300 ${
            isDark ? 'bg-[#091712] border-[#234034]' : 'bg-[#FAF8FD] border-[#DFD7EB]'
          }`}
        >
          {[
            { id: 'all', label: 'Semua' },
            { id: 'month', label: 'Bulan Ini' },
            { id: '7days', label: '7 Hari' },
            { id: 'today', label: 'Hari Ini' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setPeriod(tab.id as PeriodFilter)}
              className={`px-3 py-1.5 text-xs font-bold rounded-md transition-colors duration-200 cursor-pointer whitespace-nowrap shrink-0 ${
                period === tab.id
                  ? isDark
                    ? 'bg-[#10B981] hover:bg-[#059669] text-[#041F15]'
                    : 'bg-[#7C3AED] hover:bg-[#6D28D9] text-white'
                  : isDark
                  ? 'text-[#94B8A8] hover:text-[#ECFDF5] hover:bg-[#182E25]'
                  : 'text-[#635A73] hover:text-[#1E1926] hover:bg-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Asymmetric Bento KPI Cluster */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Dominant Hero Metric (5/12) */}
        <div
          className={`lg:col-span-5 p-5 sm:p-6 rounded-xl border flex flex-col justify-between gap-4 transition-colors duration-300 ${
            isDark
              ? 'bg-[#182E25] border-[#234034] text-[#ECFDF5] fintech-card-dark'
              : 'bg-white border-[#DFD7EB] text-[#1E1926] fintech-card-light'
          }`}
        >
          <div className="flex items-center justify-between">
            <span
              className={`text-[11px] font-bold uppercase tracking-wider ${
                isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'
              }`}
            >
              Total Pengeluaran Periode
            </span>
            <Wallet className={`w-4 h-4 ${isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'}`} />
          </div>

          <div className="space-y-1.5">
            <div
              className={`text-3xl sm:text-4xl font-extrabold font-mono tracking-tight tabular-nums leading-none ${
                isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'
              }`}
            >
              {formatRupiah(totalPengeluaran)}
            </div>
            <div className={`text-xs font-medium tabular-nums ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
              {filteredItems.length} transaksi tercatat pada filter aktif
            </div>
          </div>
        </div>

        {/* Right Asymmetric Metric Cluster (7/12) */}
        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className={`p-4 sm:p-5 rounded-xl border flex flex-col justify-between transition-colors duration-300 ${cardClass}`}>
            <div
              className={`text-[11px] font-bold flex items-center justify-between mb-2 uppercase tracking-wider ${
                isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'
              }`}
            >
              <span>Rata-Rata / Item</span>
              <TrendingUp className={`w-4 h-4 ${isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'}`} />
            </div>
            <div>
              <div
                className={`text-2xl font-extrabold font-mono tracking-tight tabular-nums ${
                  isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'
                }`}
              >
                {formatRupiah(averagePengeluaran)}
              </div>
              <div className={`text-xs mt-1 font-medium ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
                Estimasi belanja rata-rata
              </div>
            </div>
          </div>

          <div className={`p-4 sm:p-5 rounded-xl border flex flex-col justify-between transition-colors duration-300 ${cardClass}`}>
            <div
              className={`text-[11px] font-bold flex items-center justify-between mb-2 uppercase tracking-wider ${
                isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'
              }`}
            >
              <span>Pengeluaran Terbesar</span>
              <ArrowUpRight className="w-4 h-4 text-rose-500" />
            </div>
            <div>
              <div
                className={`text-2xl font-extrabold font-mono tracking-tight tabular-nums ${
                  isDark ? 'text-rose-400' : 'text-rose-600'
                }`}
              >
                {formatRupiah(maxPengeluaran)}
              </div>
              <div className={`text-xs mt-1 font-medium ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
                Nominal transaksi tertinggi
              </div>
            </div>
          </div>

          <div className={`sm:col-span-2 p-4 sm:p-5 rounded-xl border flex items-center justify-between gap-4 transition-colors duration-300 ${cardClass}`}>
            <div className="min-w-0 space-y-1">
              <div
                className={`text-[11px] font-bold flex items-center gap-1.5 uppercase tracking-wider ${
                  isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'
                }`}
              >
                <Layers className="w-3.5 h-3.5 text-amber-500" />
                <span>Kategori Terbanyak</span>
              </div>
              <div className={`text-lg sm:text-xl font-bold truncate ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
                {categoryStats[0]?.kategori || '-'}
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className={`text-base sm:text-lg font-extrabold font-mono tabular-nums ${isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'}`}>
                {categoryStats[0] ? formatRupiah(categoryStats[0].total) : 'Rp 0'}
              </div>
              <div className={`text-xs font-mono tabular-nums ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
                {categoryStats[0]
                  ? `${categoryStats[0].percentage.toFixed(0)}% dari total · ${categoryStats[0].count} item`
                  : 'Belum ada data'}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Charts Bento Split (8/12 Trend + 4/12 Budget Gauge) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left: Bar Chart of Recent Daily Trend (8 cols) */}
        <div className={`lg:col-span-8 p-5 sm:p-6 rounded-xl border flex flex-col justify-between space-y-4 transition-colors duration-300 ${cardClass}`}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BarChart3 className={`w-4 h-4 ${isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'}`} />
              <h4 className={`text-sm font-bold ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
                Tren Pengeluaran Harian
              </h4>
            </div>
            <span className={`text-xs tabular-nums ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
              {dailyStats.length} hari dengan aktivitas
            </span>
          </div>

          {dailyStats.length === 0 ? (
            <div className={`h-48 flex items-center justify-center text-xs ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
              Belum ada riwayat transaksi pada rentang periode ini.
            </div>
          ) : (
            <div className="space-y-3 pt-2">
              <div
                className={`h-44 flex items-end justify-between gap-2 pt-6 pb-2 px-2 border-b ${
                  isDark ? 'border-[#234034]' : 'border-[#DFD7EB]'
                }`}
              >
                {dailyStats.map((day) => (
                  <div
                    key={day.date}
                    className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end group relative"
                  >
                    <div
                      className={`opacity-0 group-hover:opacity-100 transition-opacity absolute -top-8 px-2.5 py-1 text-[10px] rounded-md font-mono tabular-nums whitespace-nowrap pointer-events-none z-20 border ${
                        isDark
                          ? 'bg-[#091712] border-[#234034] text-[#ECFDF5]'
                          : 'bg-[#1E1926] text-white border-[#1E1926]'
                      }`}
                    >
                      {formatDateIndonesian(day.date)}: {formatRupiah(day.total)}
                    </div>

                    <div
                      style={{ height: `${day.heightPercentage}%` }}
                      className={`w-full max-w-[48px] rounded-t-md transition-colors duration-200 ${
                        isDark
                          ? 'bg-[#10B981] hover:bg-[#34D399]'
                          : 'bg-[#7C3AED] hover:bg-[#8B5CF6]'
                      }`}
                    />

                    <span className={`text-[10px] truncate font-mono tabular-nums ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
                      {day.date.substring(5)}
                    </span>
                  </div>
                ))}
              </div>

              <div className={`flex items-center justify-between text-[11px] px-1 ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
                <span className="flex items-center gap-1.5">
                  <span className={`w-2.5 h-2.5 rounded-xs ${isDark ? 'bg-[#10B981]' : 'bg-[#7C3AED]'}`} />
                  <span>Akumulasi nominal harian (IDR)</span>
                </span>
                <span className="hidden sm:inline">Arahkan kursor pada balok untuk detail</span>
              </div>
            </div>
          )}
        </div>

        {/* Right: Budget Goal & Velocity Gauge (4 cols) */}
        <div className={`lg:col-span-4 p-5 sm:p-6 rounded-xl border flex flex-col justify-between space-y-4 transition-colors duration-300 ${cardClass}`}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Target className={`w-4 h-4 ${isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'}`} />
              <h4 className={`text-sm font-bold ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
                Batas Anggaran Bulanan
              </h4>
            </div>
            <span
              className={`text-[11px] font-bold uppercase tracking-wider ${
                budgetLimit <= 0
                  ? isDark
                    ? 'text-[#94B8A8]'
                    : 'text-[#635A73]'
                  : budgetUsagePercent >= 100
                  ? 'text-rose-500'
                  : budgetUsagePercent >= 75
                  ? isDark
                    ? 'text-amber-400'
                    : 'text-amber-700'
                  : isDark
                  ? 'text-[#34D399]'
                  : 'text-[#7C3AED]'
              }`}
            >
              ·{' '}
              {budgetLimit <= 0
                ? 'Belum Diatur'
                : budgetUsagePercent >= 100
                ? 'Melebihi'
                : budgetUsagePercent >= 75
                ? 'Waspada'
                : 'Aman'}
            </span>
          </div>

          <div className="space-y-3">
            <div className="flex items-baseline justify-between gap-2">
              <div>
                <div className={`text-3xl font-extrabold font-mono tabular-nums ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
                  {budgetUsagePercent}%
                </div>
                <div className={`text-[11px] font-medium ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
                  terpakai dari plafon
                </div>
              </div>
              <div className="text-right">
                <div className={`text-xs font-bold font-mono tabular-nums ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
                  Sisa: {formatRupiah(remainingBudget)}
                </div>
                <div className={`text-[10px] font-mono tabular-nums ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
                  Plafon: {formatRupiah(budgetLimit)}
                </div>
              </div>
            </div>

            <div
              className={`h-2 w-full rounded-full overflow-hidden ${
                isDark ? 'bg-[#091712]' : 'bg-[#F5F2FA]'
              }`}
            >
              <div
                style={{ width: `${budgetUsagePercent}%` }}
                className={`h-full rounded-full transition-all duration-500 ${
                  budgetUsagePercent >= 100
                    ? 'bg-rose-500'
                    : budgetUsagePercent >= 75
                    ? 'bg-amber-500'
                    : isDark
                    ? 'bg-[#10B981]'
                    : 'bg-[#7C3AED]'
                }`}
              />
            </div>

            <div className={`pt-3 border-t space-y-2.5 ${isDark ? 'border-[#234034]' : 'border-[#DFD7EB]'}`}>
              <label className={`text-[11px] flex items-center justify-between font-medium ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
                <span>Atur Plafon Budget:</span>
                <span className={`font-mono font-bold tabular-nums ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
                  {formatRupiah(budgetLimit)}
                </span>
              </label>

              <form onSubmit={handleSubmitCustomBudget} className="flex gap-1.5">
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="Nominal plafon (cth: 5000000)"
                  value={budgetInput}
                  onChange={(e) => setBudgetInput(e.target.value.replace(/[^\d]/g, ''))}
                  className={`flex-1 min-w-0 border rounded-md px-2.5 py-1.5 text-xs font-mono tabular-nums focus:outline-none transition-colors ${
                    isDark
                      ? 'bg-[#091712] border-[#234034] text-[#ECFDF5] placeholder:text-[#94B8A8]/55 focus:border-[#10B981]'
                      : 'bg-[#FAF8FD] border-[#DFD7EB] text-[#1E1926] placeholder:text-[#635A73]/65 focus:bg-white focus:border-[#7C3AED]'
                  }`}
                />
                <button
                  type="submit"
                  disabled={isSavingBudget}
                  className={`px-3 py-1.5 rounded-md text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1 disabled:opacity-60 ${
                    isDark
                      ? 'bg-[#10B981] hover:bg-[#059669] text-[#041F15]'
                      : 'bg-[#7C3AED] hover:bg-[#6D28D9] text-white'
                  }`}
                >
                  {isSavingBudget ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Check className="w-3 h-3" />
                  )}
                  <span>Simpan</span>
                </button>
              </form>

              <div className="flex gap-1.5">
                {[3000000, 5000000, 10000000].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    disabled={isSavingBudget}
                    onClick={() => handleApplyBudget(amt)}
                    className={`flex-1 py-1.5 rounded-md text-[11px] font-bold tabular-nums transition-colors border cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60 ${
                      budgetLimit === amt
                        ? isDark
                          ? 'bg-[#10B981] hover:bg-[#059669] text-[#041F15] border-[#10B981]'
                          : 'bg-[#7C3AED] hover:bg-[#6D28D9] text-white border-[#7C3AED]'
                        : isDark
                        ? 'bg-[#091712] text-[#94B8A8] border-[#234034] hover:text-[#ECFDF5] hover:bg-[#182E25]'
                        : 'bg-[#FAF8FD] text-[#635A73] border-[#DFD7EB] hover:text-[#1E1926] hover:bg-[#F5F2FA]'
                    }`}
                  >
                    {amt / 1000000} Jt
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Category Distribution Breakdown (Single 1px Bordered Panel, Zero Nested Cards) */}
      <div className={`p-5 sm:p-6 rounded-xl border space-y-4 transition-colors duration-300 ${cardClass}`}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <PieChartIcon className={`w-4 h-4 ${isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'}`} />
            <h4 className={`text-sm font-bold ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
              Distribusi Pengeluaran Per Kategori
            </h4>
          </div>
          <span className={`text-xs tabular-nums ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
            {categoryStats.length} kategori aktif
          </span>
        </div>

        {categoryStats.length === 0 ? (
          <div className={`p-8 text-center text-xs ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
            Belum ada data transaksi untuk menampilkan distribusi.
          </div>
        ) : (
          <div className="space-y-4">
            <div
              className={`h-2.5 w-full rounded-full overflow-hidden flex gap-0.5 ${
                isDark ? 'bg-[#091712]' : 'bg-[#F5F2FA]'
              }`}
            >
              {categoryStats.map((item) => {
                const details = CATEGORY_DETAILS[item.kategori] || CATEGORY_DETAILS['Lainnya'];
                return (
                  <div
                    key={item.kategori}
                    style={{ width: `${Math.max(item.percentage, 2)}%` }}
                    className={`${details.dot} h-full transition-all`}
                    title={`${item.kategori}: ${formatRupiah(item.total)} (${item.percentage.toFixed(1)}%)`}
                  />
                );
              })}
            </div>

            {/* Flat Hairline Progress Rows */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-4 pt-1">
              {categoryStats.map((item) => {
                const details = CATEGORY_DETAILS[item.kategori] || CATEGORY_DETAILS['Lainnya'];
                return (
                  <div
                    key={item.kategori}
                    className={`pb-3 border-b space-y-2 ${
                      isDark ? 'border-[#234034]/70' : 'border-[#DFD7EB]/80'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={`w-2 h-2 rounded-full shrink-0 ${details.dot}`} />
                        <CategoryIcon category={item.kategori} className={`w-3.5 h-3.5 shrink-0 ${details.text}`} />
                        <span className={`text-xs font-bold truncate ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
                          {item.kategori}
                        </span>
                      </div>
                      <span className={`text-xs font-bold font-mono tabular-nums shrink-0 ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
                        {formatRupiah(item.total)}
                      </span>
                    </div>

                    <div className="space-y-1">
                      <div
                        className={`h-1.5 w-full rounded-full overflow-hidden ${
                          isDark ? 'bg-[#091712]' : 'bg-[#F5F2FA]'
                        }`}
                      >
                        <div
                          style={{ width: `${item.percentage}%` }}
                          className={`h-full ${details.dot} rounded-full`}
                        />
                      </div>
                      <div className={`flex justify-between text-[10px] font-mono tabular-nums ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
                        <span>{item.count} transaksi</span>
                        <span>{item.percentage.toFixed(1)}%</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
