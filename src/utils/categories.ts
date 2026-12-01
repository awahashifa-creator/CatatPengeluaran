import { CategoryDefinition } from '../types';

export const DEFAULT_CATEGORY_DEFINITIONS: CategoryDefinition[] = [
  {
    id: 'cat-default-1',
    name: 'Makanan & Minuman',
    isDefault: true,
    isActive: true,
    color: 'amber',
    description: 'Makanan pokok, minuman, jajan, restoran, dan kuliner',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'cat-default-2',
    name: 'Transportasi',
    isDefault: true,
    isActive: true,
    color: 'sky',
    description: 'Bensin, ojek online, parkir, tol, dan tiket perjalanan',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'cat-default-3',
    name: 'Belanja',
    isDefault: true,
    isActive: true,
    color: 'pink',
    description: 'Kebutuhan bulanan, pakaian, elektronik, dan keperluan pribadi',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'cat-default-4',
    name: 'Tagihan & Utilitas',
    isDefault: true,
    isActive: true,
    color: 'amber',
    description: 'Listrik, air, internet/wifi, pulsa, dan sewa kos/rumah',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'cat-default-5',
    name: 'Hiburan',
    isDefault: true,
    isActive: true,
    color: 'purple',
    description: 'Bioskop, game, langganan streaming, liburan, dan rekreasi',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'cat-default-6',
    name: 'Kesehatan',
    isDefault: true,
    isActive: true,
    color: 'emerald',
    description: 'Obat, vitamin, dokter, apotek, dan asuransi kesehatan',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'cat-default-7',
    name: 'Pendidikan',
    isDefault: true,
    isActive: true,
    color: 'cyan',
    description: 'Buku, kursus, spp, les pelatihan, dan perlengkapan studi',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'cat-default-8',
    name: 'Lainnya',
    isDefault: true,
    isActive: true,
    color: 'slate',
    description: 'Pengeluaran umum atau yang belum terkategorikan secara spesifik',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
];

export const CATEGORY_COLOR_PRESETS: {
  id: string;
  label: string;
  bg: string;
  text: string;
  border: string;
  dot: string;
}[] = [
  { id: 'purple', label: 'Ungu (Purple)', bg: 'bg-purple-500/10', text: 'text-purple-400', border: 'border-purple-500/30', dot: 'bg-purple-500' },
  { id: 'sky', label: 'Biru Muda (Sky)', bg: 'bg-sky-500/10', text: 'text-sky-400', border: 'border-sky-500/30', dot: 'bg-sky-500' },
  { id: 'emerald', label: 'Hijau (Emerald)', bg: 'bg-emerald-500/10', text: 'text-emerald-400', border: 'border-emerald-500/30', dot: 'bg-emerald-500' },
  { id: 'amber', label: 'Oranye Emas (Amber)', bg: 'bg-amber-500/10', text: 'text-amber-400', border: 'border-amber-500/30', dot: 'bg-amber-500' },
  { id: 'rose', label: 'Merah Muda (Rose)', bg: 'bg-rose-500/10', text: 'text-rose-400', border: 'border-rose-500/30', dot: 'bg-rose-500' },
  { id: 'indigo', label: 'Indigo', bg: 'bg-indigo-500/10', text: 'text-indigo-400', border: 'border-indigo-500/30', dot: 'bg-indigo-500' },
  { id: 'teal', label: 'Teal', bg: 'bg-teal-500/10', text: 'text-teal-400', border: 'border-teal-500/30', dot: 'bg-teal-500' },
  { id: 'pink', label: 'Pink', bg: 'bg-pink-500/10', text: 'text-pink-400', border: 'border-pink-500/30', dot: 'bg-pink-500' },
];

export function getStoredCategories(): CategoryDefinition[] {
  try {
    const raw = localStorage.getItem('catat_pengeluaran_categories_v1');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.filter((c) => c && c.isActive !== false);
      }
    }
  } catch {
    // Fallback to default categories
  }
  return DEFAULT_CATEGORY_DEFINITIONS;
}
