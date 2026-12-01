import {
  CategoryDefinition,
  ExpenseItem,
  StoredUserAccount,
  User,
} from '../types';
import {
  hashPasswordLocal,
  readStoredAccounts,
  toPublicUser,
  writeStoredAccounts,
} from './auth';
import { DEFAULT_CATEGORY_DEFINITIONS } from './categories';
import { getTodayDateString } from './formatters';

export const LOCAL_EXPENSES_KEY = 'catat_pengeluaran_expenses_v1';
export const LOCAL_CATEGORIES_KEY = 'catat_pengeluaran_categories_v1';

function sanitizeDateString(raw: unknown): string {
  if (typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) {
    return raw.trim();
  }
  return getTodayDateString();
}

function clampAmount(raw: unknown): number {
  const parsed = typeof raw === 'number' ? Math.round(raw) : parseInt(String(raw ?? '0'), 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return 1;
  return Math.min(1_000_000_000_000, parsed);
}

function readAllExpenses(): ExpenseItem[] {
  try {
    const raw = localStorage.getItem(LOCAL_EXPENSES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((it): it is ExpenseItem => Boolean(it && typeof it.id === 'string'))
      .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
  } catch {
    return [];
  }
}

function writeAllExpenses(items: ExpenseItem[]): void {
  localStorage.setItem(LOCAL_EXPENSES_KEY, JSON.stringify(items));
}

export function getLocalExpenses(user: User): ExpenseItem[] {
  const all = readAllExpenses();
  if (user.role === 'admin') {
    return all;
  }
  return all.filter((item) => {
    if (item.userId && item.userId === user.id) return true;
    if (
      item.userEmail &&
      user.email &&
      item.userEmail.toLowerCase() === user.email.toLowerCase()
    ) {
      return true;
    }
    return false;
  });
}

export function addLocalExpensesBatch(
  items: Array<{
    tanggal: string;
    kategori: string;
    keterangan: string;
    jumlah: number;
    rawInputSnippet?: string;
  }>,
  user: User
): ExpenseItem[] {
  const existing = readAllExpenses();
  const nowIso = new Date().toISOString();

  const created: ExpenseItem[] = items.map((item, idx) => ({
    id: `exp-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
    tanggal: sanitizeDateString(item.tanggal),
    kategori: (item.kategori || '').trim().slice(0, 60) || 'Lainnya',
    keterangan: (item.keterangan || '').trim().slice(0, 200) || 'Pengeluaran',
    jumlah: clampAmount(item.jumlah),
    rawInputSnippet: item.rawInputSnippet?.trim().slice(0, 500) || undefined,
    createdAt: nowIso,
    updatedAt: nowIso,
    userId: user.id,
    userName: user.name.slice(0, 80),
    userUsername: user.username,
    userEmail: user.email,
  }));

  writeAllExpenses([...created, ...existing]);
  return created;
}

export function updateLocalExpense(
  expenseId: string,
  patch: Partial<Pick<ExpenseItem, 'tanggal' | 'kategori' | 'keterangan' | 'jumlah'>>,
  user: User
): ExpenseItem | null {
  const all = readAllExpenses();
  const idx = all.findIndex((item) => item.id === expenseId);
  if (idx === -1) return null;

  const current = all[idx];
  const isOwner =
    current.userId === user.id ||
    (current.userEmail &&
      user.email &&
      current.userEmail.toLowerCase() === user.email.toLowerCase());

  if (!isOwner && user.role !== 'admin') {
    throw new Error('Anda tidak memiliki izin mengubah catatan pengeluaran ini.');
  }

  const updated: ExpenseItem = {
    ...current,
    tanggal: patch.tanggal !== undefined ? sanitizeDateString(patch.tanggal) : current.tanggal,
    kategori:
      typeof patch.kategori === 'string' && patch.kategori.trim()
        ? patch.kategori.trim().slice(0, 60)
        : current.kategori,
    keterangan:
      typeof patch.keterangan === 'string' && patch.keterangan.trim()
        ? patch.keterangan.trim().slice(0, 200)
        : current.keterangan,
    jumlah: patch.jumlah !== undefined ? clampAmount(patch.jumlah) : current.jumlah,
    updatedAt: new Date().toISOString(),
  };

  const next = [...all];
  next[idx] = updated;
  writeAllExpenses(next);
  return updated;
}

export function deleteLocalExpense(expenseId: string, user: User): void {
  const all = readAllExpenses();
  const target = all.find((item) => item.id === expenseId);
  if (!target) return;

  const isOwner =
    target.userId === user.id ||
    (target.userEmail &&
      user.email &&
      target.userEmail.toLowerCase() === user.email.toLowerCase());

  if (!isOwner && user.role !== 'admin') {
    throw new Error('Anda tidak memiliki izin menghapus catatan pengeluaran ini.');
  }

  writeAllExpenses(all.filter((item) => item.id !== expenseId));
}

export function bulkDeleteLocalExpenses(ids: string[], user: User): void {
  const idSet = new Set(ids);
  const all = readAllExpenses();
  const next = all.filter((item) => {
    if (!idSet.has(item.id)) return true;
    const isOwner =
      item.userId === user.id ||
      (item.userEmail &&
        user.email &&
        item.userEmail.toLowerCase() === user.email.toLowerCase());
    return !isOwner && user.role !== 'admin';
  });
  writeAllExpenses(next);
}

export function restoreLocalExpenses(
  itemsToRestore: ExpenseItem[],
  user: User
): ExpenseItem[] {
  const existing = readAllExpenses();
  const existingIds = new Set(existing.map((e) => e.id));
  const nowIso = new Date().toISOString();

  const restored: ExpenseItem[] = itemsToRestore.map((raw, idx) => {
    const candidateId =
      typeof raw.id === 'string' && raw.id.trim() && !existingIds.has(raw.id)
        ? raw.id.trim()
        : `exp-restore-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}`;
    existingIds.add(candidateId);

    const isAdminPreservingOwner = user.role === 'admin' && Boolean(raw.userId);
    return {
      id: candidateId,
      tanggal: sanitizeDateString(raw.tanggal),
      kategori: (raw.kategori || '').trim().slice(0, 60) || 'Lainnya',
      keterangan: (raw.keterangan || '').trim().slice(0, 200) || 'Pengeluaran',
      jumlah: clampAmount(raw.jumlah),
      rawInputSnippet: raw.rawInputSnippet?.trim().slice(0, 500) || undefined,
      createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : nowIso,
      updatedAt: nowIso,
      userId: isAdminPreservingOwner ? raw.userId : user.id,
      userName: isAdminPreservingOwner ? raw.userName || user.name : user.name.slice(0, 80),
      userUsername: isAdminPreservingOwner ? raw.userUsername : user.username,
      userEmail: isAdminPreservingOwner ? raw.userEmail || user.email : user.email,
    };
  });

  writeAllExpenses([...restored, ...existing]);
  return restored;
}

// --- Category Storage ---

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

// --- Admin Account Overview & Management ---

export function getLocalAccountsForAdmin(): StoredUserAccount[] {
  return readStoredAccounts().map((acc) => toPublicUser(acc));
}

export async function adminResetLocalUserPassword(
  userId: string,
  newPassword: string
): Promise<{ success: boolean; error?: string }> {
  if (!userId || newPassword.length < 6 || newPassword.length > 128) {
    return {
      success: false,
      error: 'Kata sandi baru minimal 6 karakter.',
    };
  }

  const accounts = readStoredAccounts();
  const idx = accounts.findIndex((acc) => acc.id === userId);
  if (idx === -1) {
    return { success: false, error: 'Akun pengguna tidak ditemukan.' };
  }

  if (accounts[idx].role === 'admin') {
    return {
      success: false,
      error: 'Kata sandi Administrator tidak dapat direset melalui menu ini.',
    };
  }

  const newHash = await hashPasswordLocal(newPassword);
  const next = [...accounts];
  next[idx] = {
    ...next[idx],
    passwordHash: newHash,
  };
  writeStoredAccounts(next);

  return { success: true };
}

export function adminDeleteLocalUserAndData(
  userId: string,
  currentAdminId: string
): {
  deletedExpensesCount: number;
  accounts: StoredUserAccount[];
  expenses: ExpenseItem[];
} {
  if (userId === currentAdminId) {
    throw new Error('Akun Administrator yang sedang aktif tidak dapat dihapus.');
  }

  const accounts = readStoredAccounts();
  const target = accounts.find((acc) => acc.id === userId);
  if (target && target.role === 'admin') {
    throw new Error('Akun Administrator tidak dapat dihapus.');
  }

  const targetEmail = target?.email?.toLowerCase();
  const allExpenses = readAllExpenses();
  const remainingExpenses = allExpenses.filter((exp) => {
    if (exp.userId === userId) return false;
    if (targetEmail && exp.userEmail && exp.userEmail.toLowerCase() === targetEmail) {
      return false;
    }
    return true;
  });

  const deletedExpensesCount = allExpenses.length - remainingExpenses.length;
  writeAllExpenses(remainingExpenses);

  const nextAccounts = accounts.filter((acc) => acc.id !== userId);
  writeStoredAccounts(nextAccounts);

  return {
    deletedExpensesCount,
    accounts: nextAccounts.map((acc) => toPublicUser(acc)),
    expenses: remainingExpenses,
  };
}
