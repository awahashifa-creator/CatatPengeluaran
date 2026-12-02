import { CategoryDefinition } from '../types';
import { DEFAULT_CATEGORY_DEFINITIONS } from './categories';

export const LOCAL_CATEGORIES_KEY = 'catat_pengeluaran_categories_v1';

export function getLocalCategories(): CategoryDefinition[] {
  try {
    const raw = localStorage.getItem(LOCAL_CATEGORIES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.filter((c) => c && c.isActive !== false);
      }
    }
  } catch {
    // Fallback to seeding defaults
  }

  const defaults = DEFAULT_CATEGORY_DEFINITIONS.map((c) => ({ ...c }));
  try {
    localStorage.setItem(LOCAL_CATEGORIES_KEY, JSON.stringify(defaults));
  } catch {
    // Ignore quota errors
  }
  return defaults;
}

function saveLocalCategories(categories: CategoryDefinition[]): void {
  localStorage.setItem(LOCAL_CATEGORIES_KEY, JSON.stringify(categories));
}

export function addLocalCategory(
  name: string,
  createdByEmail: string,
  color = 'emerald',
  description = ''
): { success: boolean; message: string; categories: CategoryDefinition[] } {
  const cleanName = name.trim();
  const current = getLocalCategories();

  if (!cleanName || cleanName.length > 30) {
    return {
      success: false,
      message: 'Nama kategori harus antara 1 hingga 30 karakter.',
      categories: current,
    };
  }

  if (current.some((c) => c.name.toLowerCase() === cleanName.toLowerCase())) {
    return {
      success: false,
      message: `Kategori "${cleanName}" sudah ada di sistem.`,
      categories: current,
    };
  }

  const newCat: CategoryDefinition = {
    id: `cat-custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName,
    isDefault: false,
    isActive: true,
    color: color.trim() || 'emerald',
    description: description.trim() || `Kategori ditambahkan oleh ${createdByEmail}`,
    createdBy: createdByEmail,
    createdAt: new Date().toISOString(),
  };

  const next = [...current, newCat];
  saveLocalCategories(next);

  return {
    success: true,
    message: `Kategori "${cleanName}" berhasil ditambahkan!`,
    categories: next,
  };
}

export function deleteLocalCategory(catId: string): {
  success: boolean;
  message: string;
  categories: CategoryDefinition[];
} {
  const current = getLocalCategories();
  if (current.length <= 1) {
    return {
      success: false,
      message: 'Minimal harus ada 1 kategori aktif di sistem.',
      categories: current,
    };
  }

  const target = current.find((c) => c.id === catId);
  if (!target) {
    return {
      success: false,
      message: 'Kategori tidak ditemukan.',
      categories: current,
    };
  }

  const next = current.filter((c) => c.id !== catId);
  saveLocalCategories(next);

  return {
    success: true,
    message: `Kategori "${target.name}" berhasil dihapus.`,
    categories: next,
  };
}

export function resetLocalCategories(): {
  success: boolean;
  message: string;
  categories: CategoryDefinition[];
} {
  const defaults = DEFAULT_CATEGORY_DEFINITIONS.map((c) => ({ ...c }));
  saveLocalCategories(defaults);
  return {
    success: true,
    message: 'Daftar kategori berhasil direset ke standar sistem.',
    categories: defaults,
  };
}
