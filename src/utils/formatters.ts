import { ExpenseCategory } from '../types';

export function formatRupiah(amount: number): string {
  if (isNaN(amount)) return 'Rp 0';
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
    minimumFractionDigits: 0,
  }).format(amount);
}

export function getTodayDateString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatDateIndonesian(dateStr: string): string {
  if (!dateStr) return '-';
  try {
    const [year, month, day] = dateStr.split('-').map(Number);
    if (!year || !month || !day) return dateStr;
    const date = new Date(year, month - 1, day);
    
    const today = new Date();
    const isToday = 
      today.getFullYear() === date.getFullYear() &&
      today.getMonth() === date.getMonth() &&
      today.getDate() === date.getDate();

    const formatted = new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(date);

    return isToday ? `Hari Ini (${formatted})` : formatted;
  } catch {
    return dateStr;
  }
}

export const CATEGORY_DETAILS: Record<
  string,
  {
    bg: string;
    text: string;
    border: string;
    dot: string;
    iconName: string;
    bsBadge: string;
  }
> = {
  'Makanan & Minuman': {
    bg: 'bg-amber-500/10 dark:bg-amber-500/15',
    text: 'text-amber-800 dark:text-amber-300',
    border: 'border-amber-400/40 dark:border-amber-500/30',
    dot: 'bg-amber-500',
    iconName: 'Utensils',
    bsBadge: 'bg-amber-500/15 text-amber-700 border-amber-300 dark:text-amber-300 dark:border-amber-500/30',
  },
  'Transportasi': {
    bg: 'bg-blue-500/10 dark:bg-blue-500/15',
    text: 'text-blue-800 dark:text-blue-300',
    border: 'border-blue-400/40 dark:border-blue-500/30',
    dot: 'bg-blue-600',
    iconName: 'Car',
    bsBadge: 'bg-blue-500/15 text-blue-700 border-blue-300 dark:text-blue-300 dark:border-blue-500/30',
  },
  'Belanja': {
    bg: 'bg-pink-500/10 dark:bg-pink-500/15',
    text: 'text-pink-800 dark:text-pink-300',
    border: 'border-pink-400/40 dark:border-pink-500/30',
    dot: 'bg-pink-500',
    iconName: 'ShoppingBag',
    bsBadge: 'bg-pink-500/15 text-pink-700 border-pink-300 dark:text-pink-300 dark:border-pink-500/30',
  },
  'Tagihan & Utilitas': {
    bg: 'bg-orange-500/10 dark:bg-orange-500/15',
    text: 'text-orange-800 dark:text-orange-300',
    border: 'border-orange-400/40 dark:border-orange-500/30',
    dot: 'bg-orange-500',
    iconName: 'Receipt',
    bsBadge: 'bg-orange-500/15 text-orange-700 border-orange-300 dark:text-orange-300 dark:border-orange-500/30',
  },
  'Hiburan': {
    bg: 'bg-purple-500/10 dark:bg-purple-500/15',
    text: 'text-purple-800 dark:text-purple-300',
    border: 'border-purple-400/40 dark:border-purple-500/30',
    dot: 'bg-purple-500',
    iconName: 'Gamepad2',
    bsBadge: 'bg-purple-500/15 text-purple-700 border-purple-300 dark:text-purple-300 dark:border-purple-500/30',
  },
  'Kesehatan': {
    bg: 'bg-emerald-500/10 dark:bg-emerald-500/15',
    text: 'text-emerald-800 dark:text-emerald-300',
    border: 'border-emerald-400/40 dark:border-emerald-500/30',
    dot: 'bg-emerald-500',
    iconName: 'HeartPulse',
    bsBadge: 'bg-emerald-500/15 text-emerald-700 border-emerald-300 dark:text-emerald-300 dark:border-emerald-500/30',
  },
  'Pendidikan': {
    bg: 'bg-cyan-500/10 dark:bg-cyan-500/15',
    text: 'text-cyan-800 dark:text-cyan-300',
    border: 'border-cyan-400/40 dark:border-cyan-500/30',
    dot: 'bg-cyan-500',
    iconName: 'GraduationCap',
    bsBadge: 'bg-cyan-500/15 text-cyan-700 border-cyan-300 dark:text-cyan-300 dark:border-cyan-500/30',
  },
  'Lainnya': {
    bg: 'bg-[#635A73]/10 dark:bg-[#94B8A8]/15',
    text: 'text-[#635A73] dark:text-[#94B8A8]',
    border: 'border-[#DFD7EB] dark:border-[#234034]',
    dot: 'bg-[#635A73] dark:bg-[#94B8A8]',
    iconName: 'CircleEllipsis',
    bsBadge: 'bg-[#635A73]/15 text-[#635A73] border-[#DFD7EB] dark:text-[#94B8A8] dark:border-[#234034]',
  },
};

const DYNAMIC_CATEGORY_PALETTES = [
  { bg: 'bg-indigo-500/10 dark:bg-indigo-500/15', text: 'text-indigo-800 dark:text-indigo-300', border: 'border-indigo-400/40 dark:border-indigo-500/30', dot: 'bg-indigo-500', bsBadge: 'bg-indigo-500/15 text-indigo-700 border-indigo-300 dark:text-indigo-300' },
  { bg: 'bg-sky-500/10 dark:bg-sky-500/15', text: 'text-sky-800 dark:text-sky-300', border: 'border-sky-400/40 dark:border-sky-500/30', dot: 'bg-sky-500', bsBadge: 'bg-sky-500/15 text-sky-700 border-sky-300 dark:text-sky-300' },
  { bg: 'bg-teal-500/10 dark:bg-teal-500/15', text: 'text-teal-800 dark:text-teal-300', border: 'border-teal-400/40 dark:border-teal-500/30', dot: 'bg-teal-500', bsBadge: 'bg-teal-500/15 text-teal-700 border-teal-300 dark:text-teal-300' },
  { bg: 'bg-rose-500/10 dark:bg-rose-500/15', text: 'text-rose-800 dark:text-rose-300', border: 'border-rose-400/40 dark:border-rose-500/30', dot: 'bg-rose-500', bsBadge: 'bg-rose-500/15 text-rose-700 border-rose-300 dark:text-rose-300' },
  { bg: 'bg-violet-500/10 dark:bg-violet-500/15', text: 'text-violet-800 dark:text-violet-300', border: 'border-violet-400/40 dark:border-violet-500/30', dot: 'bg-violet-500', bsBadge: 'bg-violet-500/15 text-violet-700 border-violet-300 dark:text-violet-300' },
];

export function getCategoryStyle(categoryName: string) {
  if (CATEGORY_DETAILS[categoryName]) {
    return CATEGORY_DETAILS[categoryName];
  }
  // Generate consistent color based on name hash
  let hash = 0;
  for (let i = 0; i < categoryName.length; i++) {
    hash = (hash << 5) - hash + categoryName.charCodeAt(i);
    hash |= 0;
  }
  const index = Math.abs(hash) % DYNAMIC_CATEGORY_PALETTES.length;
  const palette = DYNAMIC_CATEGORY_PALETTES[index];

  return {
    ...palette,
    iconName: 'Tag',
  };
}

