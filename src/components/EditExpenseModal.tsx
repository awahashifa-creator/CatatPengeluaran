import React, { useState, useEffect, useRef } from 'react';
import { X, Save, Plus, Calendar } from 'lucide-react';
import { ExpenseItem, ExpenseCategory } from '../types';
import { getTodayDateString, formatDateIndonesian } from '../utils/formatters';
import { DEFAULT_CATEGORY_DEFINITIONS } from '../utils/categories';

interface EditExpenseModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (item: Partial<ExpenseItem> & { id?: string }) => void;
  initialData?: ExpenseItem | null;
  categories?: string[];
  theme?: 'dark' | 'light';
}

export const EditExpenseModal: React.FC<EditExpenseModalProps> = ({
  isOpen,
  onClose,
  onSave,
  initialData,
  categories: customCategories,
  theme = 'dark',
}) => {
  const isDark = theme === 'dark';
  const activeCategories =
    customCategories && customCategories.length > 0
      ? customCategories
      : DEFAULT_CATEGORY_DEFINITIONS.map((c) => c.name);

  const [tanggal, setTanggal] = useState(getTodayDateString());
  const [kategori, setKategori] = useState<ExpenseCategory>(
    () => activeCategories[0] || 'Makanan & Minuman'
  );
  const [keterangan, setKeterangan] = useState('');
  const [jumlah, setJumlah] = useState('');
  const dateInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (initialData) {
      setTanggal(initialData.tanggal || getTodayDateString());
      setKategori(initialData.kategori || 'Makanan & Minuman');
      setKeterangan(initialData.keterangan || '');
      setJumlah(initialData.jumlah ? String(initialData.jumlah) : '');
    } else {
      setTanggal(getTodayDateString());
      setKategori('Makanan & Minuman');
      setKeterangan('');
      setJumlah('');
    }
  }, [initialData, isOpen]);

  if (!isOpen) return null;

  const getPastDateString = (daysAgo: number): string => {
    const d = new Date();
    d.setDate(d.getDate() - daysAgo);
    return d.toISOString().split('T')[0];
  };

  const handleOpenCalendar = () => {
    try {
      dateInputRef.current?.showPicker?.();
    } catch {
      dateInputRef.current?.focus();
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanAmount = parseInt(jumlah.replace(/\D/g, ''), 10);
    if (!keterangan.trim() || isNaN(cleanAmount) || cleanAmount <= 0) return;

    onSave({
      id: initialData?.id,
      tanggal,
      kategori,
      keterangan: keterangan.trim(),
      jumlah: cleanAmount,
    });
    onClose();
  };

  const categories = activeCategories;

  const inputClass = isDark
    ? 'w-full border rounded-lg px-3.5 py-2.5 text-xs sm:text-sm focus:outline-none transition-colors bg-[#091712] border-[#234034] text-[#ECFDF5] placeholder:text-[#94B8A8]/55 focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/20'
    : 'w-full border rounded-lg px-3.5 py-2.5 text-xs sm:text-sm focus:outline-none transition-colors bg-[#FAF8FD] border-[#DFD7EB] text-[#1E1926] placeholder:text-[#635A73]/65 focus:bg-white focus:border-[#7C3AED] focus:ring-2 focus:ring-[#7C3AED]/15';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-150">
      <div
        className={`border rounded-xl w-full max-w-md overflow-hidden shadow-xl transition-colors duration-300 ${
          isDark
            ? 'bg-[#12241D] border-[#234034] text-[#ECFDF5] fintech-card-dark'
            : 'bg-white border-[#DFD7EB] text-[#1E1926] fintech-card-light'
        }`}
      >
        {/* Modal Header */}
        <div
          className={`flex items-center justify-between px-6 py-4 border-b transition-colors duration-300 ${
            isDark ? 'border-[#234034] bg-[#182E25]' : 'border-[#DFD7EB] bg-[#FAF8FD]'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <div
              className={`w-8 h-8 rounded-lg flex items-center justify-center border ${
                isDark
                  ? 'bg-[#12241D] text-[#34D399] border-[#234034]'
                  : 'bg-white text-[#7C3AED] border-[#DFD7EB]'
              }`}
            >
              {initialData ? <Save className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            </div>
            <h3 className={`text-sm sm:text-base font-bold ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
              {initialData ? 'Edit Pengeluaran' : 'Tambah Pengeluaran Manual'}
            </h3>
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

        {/* Modal Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {/* Tanggal */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className={`text-xs font-semibold ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
                Tanggal Pengeluaran
              </label>
              <span className={`text-[11px] font-medium tabular-nums ${isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'}`}>
                {tanggal ? formatDateIndonesian(tanggal) : ''}
              </span>
            </div>

            <div className="relative flex items-center">
              <input
                ref={dateInputRef}
                type="date"
                value={tanggal}
                onChange={(e) => setTanggal(e.target.value)}
                onClick={handleOpenCalendar}
                required
                style={{ colorScheme: isDark ? 'dark' : 'light' }}
                className={`${inputClass} pr-10 cursor-pointer font-mono tabular-nums`}
              />
              <button
                type="button"
                onClick={handleOpenCalendar}
                className={`absolute right-2.5 p-1.5 rounded-md transition-colors cursor-pointer ${
                  isDark ? 'text-[#34D399] hover:text-[#10B981]' : 'text-[#7C3AED] hover:text-[#6D28D9]'
                }`}
                title="Buka Kalender Pemilih Tanggal"
              >
                <Calendar className="w-4 h-4" />
              </button>
            </div>

            {/* Tombol Pilihan Tanggal Cepat */}
            <div className="flex items-center gap-1.5 pt-1 flex-wrap">
              <span className={`text-[10px] font-medium mr-0.5 ${isDark ? 'text-[#94B8A8]' : 'text-[#635A73]'}`}>
                Pilihan Cepat:
              </span>
              {[
                { label: 'Hari Ini', value: getTodayDateString() },
                { label: 'Kemarin', value: getPastDateString(1) },
                { label: '2 Hari Lalu', value: getPastDateString(2) },
              ].map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => setTanggal(opt.value)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border transition-colors cursor-pointer ${
                    tanggal === opt.value
                      ? isDark
                        ? 'bg-[#182E25] text-[#34D399] border-[#34D399]/50'
                        : 'bg-[#FAF8FD] text-[#7C3AED] border-[#7C3AED]/50'
                      : isDark
                      ? 'bg-[#091712] text-[#94B8A8] border-[#234034] hover:text-[#ECFDF5]'
                      : 'bg-[#FAF8FD] text-[#635A73] border-[#DFD7EB] hover:text-[#1E1926]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Kategori */}
          <div className="space-y-1.5">
            <label className={`text-xs font-semibold ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
              Kategori
            </label>
            <select
              value={kategori}
              onChange={(e) => setKategori(e.target.value as ExpenseCategory)}
              className={inputClass}
            >
              {categories.map((cat) => (
                <option
                  key={cat}
                  value={cat}
                  className={isDark ? 'bg-[#12241D] text-[#ECFDF5]' : 'bg-white text-[#1E1926]'}
                >
                  {cat}
                </option>
              ))}
            </select>
          </div>

          {/* Keterangan */}
          <div className="space-y-1.5">
            <label className={`text-xs font-semibold ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
              Keterangan
            </label>
            <input
              type="text"
              placeholder="Masukkan keterangan pengeluaran"
              value={keterangan}
              onChange={(e) => setKeterangan(e.target.value)}
              required
              className={inputClass}
            />
          </div>

          {/* Nominal */}
          <div className="space-y-1.5">
            <label className={`text-xs font-semibold ${isDark ? 'text-[#ECFDF5]' : 'text-[#1E1926]'}`}>
              Jumlah Pengeluaran (Rupiah)
            </label>
            <div className="relative">
              <span
                className={`absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold ${
                  isDark ? 'text-[#34D399]' : 'text-[#7C3AED]'
                }`}
              >
                Rp
              </span>
              <input
                type="number"
                placeholder="25000"
                value={jumlah}
                onChange={(e) => setJumlah(e.target.value)}
                required
                min="1"
                className={`${inputClass} pl-10 font-mono tabular-nums`}
              />
            </div>
          </div>

          {/* Modal Actions */}
          <div className={`flex items-center justify-end gap-2.5 pt-4 border-t ${isDark ? 'border-[#234034]' : 'border-[#DFD7EB]'}`}>
            <button
              type="button"
              onClick={onClose}
              className={`min-h-[38px] px-4 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                isDark
                  ? 'text-[#94B8A8] hover:text-[#ECFDF5] bg-[#182E25] border-[#234034] hover:bg-[#234034]'
                  : 'text-[#635A73] hover:text-[#1E1926] bg-[#FAF8FD] border-[#DFD7EB] hover:bg-[#F5F2FA]'
              }`}
            >
              Batal
            </button>
            <button
              type="submit"
              className={`min-h-[38px] px-5 py-2 rounded-lg text-xs font-bold transition-colors duration-200 cursor-pointer active:scale-[0.99] ${
                isDark
                  ? 'bg-[#10B981] hover:bg-[#059669] text-[#041F15]'
                  : 'bg-[#7C3AED] hover:bg-[#6D28D9] text-white'
              }`}
            >
              {initialData ? 'Simpan Perubahan' : 'Tambah Pengeluaran'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
