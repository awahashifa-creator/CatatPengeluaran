import React from 'react';
import {
  ReceiptText,
  BadgeDollarSign,
  PieChart,
  ArrowUpRight,
  ShieldCheck,
} from 'lucide-react';
import { ExpenseItem, ExpenseCategory } from '../types';
import { formatRupiah, CATEGORY_DETAILS } from '../utils/formatters';
import { CategoryIcon } from './CategoryIcon';

interface ExpenseSummaryProps {
  items: ExpenseItem[];
  theme?: 'dark' | 'light';
  userName?: string;
  userEmail?: string;
}

export const ExpenseSummary: React.FC<ExpenseSummaryProps> = ({
  items,
  theme = 'dark',
  userName,
  userEmail,
}) => {
  const isDark = theme === 'dark';
  const totalPengeluaran = items.reduce((sum, item) => sum + item.jumlah, 0);
  const itemCount = items.length;
  const averagePengeluaran = itemCount > 0 ? Math.round(totalPengeluaran / itemCount) : 0;
  const maxPengeluaran = itemCount > 0 ? Math.max(...items.map((i) => i.jumlah)) : 0;

  // Breakdown by category
  const categoryMap: Record<string, { total: number; count: number }> = {};
  for (const item of items) {
    if (!categoryMap[item.kategori]) {
      categoryMap[item.kategori] = { total: 0, count: 0 };
    }
    categoryMap[item.kategori].total += item.jumlah;
    categoryMap[item.kategori].count += 1;
  }

  const categoryList = Object.entries(categoryMap)
    .map(([cat, data]) => ({
      category: cat as ExpenseCategory,
      total: data.total,
      count: data.count,
      percentage: totalPengeluaran > 0 ? (data.total / totalPengeluaran) * 100 : 0,
    }))
    .sort((a, b) => b.total - a.total);

  return (
    <div
      className={`h-full border rounded-xl overflow-hidden flex flex-col justify-between transition-colors duration-300 ${
        isDark
          ? 'bg-[#12241D] border-[#234034] text-[#ECFDF5] fintech-card-dark'
          : 'bg-white border-[#DFD7EB] text-[#1E1926] fintech-card-light'
      }`}
    >
      <div>
        {/* Hairline User Account Scope Strip */}
        {userName && (
          <div
            className={`px-5 sm:px-6 py-3 border-b flex items-center justify-between flex-wrap gap-2 text-xs transition-colors duration-300 ${
              isDark
                ? 'bg-[#182E25]/65 border-[#234034]'
                : 'bg-[#FAF8FD] border-[#DFD7EB]'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`w-6 h-6 rounded-md flex items-center justify-center font-bold text-xs shrink-0 ${
                  isDark ? 'bg-[#10B981] text-[#041F15]' : 'bg-[#7C3AED] text-white'
                }`}
              >
                {userName.charAt(0).toUpperCase()}
              </div>
              <span className={`font-medium truncate ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
                Buku Catatan:{' '}
                <span className={`font-bold ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
                  {userName}
                </span>
                {userEmail && <span className="font-normal"> · {userEmail}</span>}
              </span>
            </div>
            <div
              className={`inline-flex items-center gap-1.5 text-[11px] font-semibold shrink-0 ${
                isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Data Privat Terisolasi</span>
            </div>
          </div>
        )}

        {/* Asymmetric Hero Ledger + Quick Metrics Row (1-Level Hairline Split) */}
        <div
          className={`grid grid-cols-1 md:grid-cols-12 items-stretch ${
            isDark ? 'divide-y md:divide-y-0 md:divide-x divide-[#234034]' : 'divide-y md:divide-y-0 md:divide-x divide-[#DFD7EB]'
          }`}
        >
          {/* Dominant Primary Total Section (7/12) */}
          <div className="md:col-span-7 p-5 sm:p-6 flex flex-col justify-between gap-4">
            <div
              className={`flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider ${
                isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'
              }`}
            >
              <BadgeDollarSign className="w-3.5 h-3.5" />
              <span>Kalkulasi Total Pengeluaran</span>
            </div>

            <div className="space-y-1.5">
              <div
                className={`text-3xl sm:text-4xl font-extrabold tracking-tight font-mono tabular-nums leading-none ${
                  isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'
                }`}
              >
                {formatRupiah(totalPengeluaran)}
              </div>
              <p className={`text-xs font-medium ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
                Akumulasi dari{' '}
                <span className={`font-bold tabular-nums ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
                  {itemCount}
                </span>{' '}
                transaksi yang telah dicatat
              </p>
            </div>
          </div>

          {/* Secondary Hairline-Divided Metrics Column (5/12) */}
          <div
            className={`md:col-span-5 grid grid-cols-2 md:grid-cols-1 ${
              isDark ? 'divide-x md:divide-x-0 md:divide-y divide-[#234034]' : 'divide-x md:divide-x-0 md:divide-y divide-[#DFD7EB]'
            }`}
          >
            <div className="p-4 sm:px-5 sm:py-4 flex flex-col justify-between gap-1">
              <div className="flex items-center justify-between gap-2">
                <span className={`text-xs font-semibold ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
                  Rata-rata
                </span>
                <ReceiptText className={`w-3.5 h-3.5 ${isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'}`} />
              </div>
              <div className="flex items-baseline justify-between gap-2 flex-wrap pt-1">
                <span
                  className={`text-base sm:text-lg font-bold font-mono tabular-nums ${
                    isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'
                  }`}
                >
                  {formatRupiah(averagePengeluaran)}
                </span>
                <span className={`text-[11px] ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
                  per transaksi
                </span>
              </div>
            </div>

            <div className="p-4 sm:px-5 sm:py-4 flex flex-col justify-between gap-1">
              <div className="flex items-center justify-between gap-2">
                <span className={`text-xs font-semibold ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
                  Terbesar
                </span>
                <ArrowUpRight className="w-3.5 h-3.5 text-rose-500" />
              </div>
              <div className="flex items-baseline justify-between gap-2 flex-wrap pt-1">
                <span
                  className={`text-base sm:text-lg font-bold font-mono tabular-nums ${
                    isDark ? 'text-rose-400' : 'text-rose-600'
                  }`}
                >
                  {formatRupiah(maxPengeluaran)}
                </span>
                <span className={`text-[11px] ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
                  nominal puncak
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Category Breakdown Section (Hairline-Separated, Zero Nested Cards) */}
      {categoryList.length > 0 && (
        <div
          className={`px-5 sm:px-6 py-4 border-t space-y-3.5 transition-colors duration-300 ${
            isDark ? 'border-[#234034]' : 'border-[#DFD7EB]'
          }`}
        >
          <div
            className={`flex items-center justify-between text-xs font-bold ${
              isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'
            }`}
          >
            <span className="flex items-center gap-1.5">
              <PieChart className={`w-3.5 h-3.5 ${isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'}`} />
              <span>Rincian Pengeluaran Berdasarkan Kategori</span>
            </span>
            <span className={`text-[11px] font-medium tabular-nums ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
              {categoryList.length} kategori aktif
            </span>
          </div>

          {/* Visual Stacked Proportion Bar */}
          <div
            className={`h-2 w-full rounded-full overflow-hidden flex gap-0.5 ${
              isDark ? 'bg-[#091712]' : 'bg-[#F5F2FA]'
            }`}
          >
            {categoryList.map((catItem) => {
              const details =
                CATEGORY_DETAILS[catItem.category] || CATEGORY_DETAILS['Lainnya'];
              return (
                <div
                  key={catItem.category}
                  style={{ width: `${Math.max(catItem.percentage, 2.5)}%` }}
                  className={`${details.dot} h-full transition-all`}
                  title={`${catItem.category}: ${formatRupiah(catItem.total)} (${catItem.percentage.toFixed(1)}%)`}
                />
              );
            })}
          </div>

          {/* Flat Hairline Category Breakdown List */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5 pt-1">
            {categoryList.map((catItem) => {
              const details =
                CATEGORY_DETAILS[catItem.category] || CATEGORY_DETAILS['Lainnya'];
              return (
                <div
                  key={catItem.category}
                  className={`py-1.5 border-b flex items-center justify-between gap-2.5 ${
                    isDark ? 'border-[#234034]/65' : 'border-[#DFD7EB]/75'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className={`w-2 h-2 rounded-full shrink-0 ${details.dot}`} />
                    <CategoryIcon
                      category={catItem.category}
                      className={`w-3.5 h-3.5 shrink-0 ${details.text}`}
                    />
                    <div className="min-w-0">
                      <div className={`text-xs font-semibold truncate ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
                        {catItem.category}
                      </div>
                      <div className={`text-[11px] font-medium tabular-nums ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
                        {catItem.count} item · {catItem.percentage.toFixed(0)}%
                      </div>
                    </div>
                  </div>
                  <div
                    className={`text-xs font-bold font-mono tabular-nums shrink-0 ${
                      isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'
                    }`}
                  >
                    {formatRupiah(catItem.total)}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
