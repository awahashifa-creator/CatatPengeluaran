import { CategoryDefinition, ExpenseItem, StoredUserAccount, User } from '../types';
import { DEFAULT_CATEGORY_DEFINITIONS } from './categories';
import { getTodayDateString } from './formatters';

export interface BackupPayload {
  version: string;
  exportedAt: string;
  exportedBy: {
    name: string;
    email: string;
    role: string;
  };
  totalNominal: number;
  itemCount: number;
  categories: CategoryDefinition[];
  expenses: ExpenseItem[];
  users?: Partial<StoredUserAccount>[];
}

/**
 * Download a full JSON backup file to the user's computer (excluding any sensitive password hashes)
 */
export function downloadSystemBackup(
  currentUser: User,
  expenses: ExpenseItem[],
  categories?: CategoryDefinition[],
  accounts?: StoredUserAccount[]
): { success: boolean; itemCount: number; totalNominal: number } {
  try {
    const cats = categories || DEFAULT_CATEGORY_DEFINITIONS;
    const accs = accounts || [];

    const safeAccounts = accs.map((acc) => ({
      id: acc.id,
      name: acc.name,
      email: acc.email,
      username: acc.username,
      role: acc.role,
      createdAt: acc.createdAt,
      lastLogin: acc.lastLogin,
    }));

    const userExpenses =
      currentUser.role === 'admin'
        ? expenses
        : expenses.filter((it) => it.userId === currentUser.id || !it.userId);

    const totalNominal = userExpenses.reduce((s, it) => s + it.jumlah, 0);

    const backupPayload: BackupPayload = {
      version: '1.2.0',
      exportedAt: new Date().toISOString(),
      exportedBy: {
        name: currentUser.name,
        email: currentUser.email,
        role: currentUser.role,
      },
      totalNominal,
      itemCount: userExpenses.length,
      categories: cats,
      expenses: userExpenses,
      users: currentUser.role === 'admin' && safeAccounts.length > 0 ? safeAccounts : undefined,
    };

    const jsonStr = JSON.stringify(backupPayload, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const safeName = currentUser.name.toLowerCase().replace(/[^a-z0-9]/g, '-');
    link.download = `backup-catatpengeluaran-${safeName}-${getTodayDateString()}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    return {
      success: true,
      itemCount: userExpenses.length,
      totalNominal,
    };
  } catch (error) {
    console.error('Failed to export backup:', error);
    throw error;
  }
}

/**
 * Validate and parse a backup file string
 */
export function validateAndParseBackup(content: string): {
  expenses: ExpenseItem[];
  users?: StoredUserAccount[];
  categories?: CategoryDefinition[];
  metadata?: {
    version?: string;
    exportedAt?: string;
    exportedBy?: { name: string; email: string; role: string };
    totalNominal?: number;
    itemCount?: number;
  };
} {
  const parsed = JSON.parse(content);

  let restoredExpenses: ExpenseItem[] = [];
  let metadata: any = undefined;

  if (Array.isArray(parsed)) {
    restoredExpenses = parsed;
  } else if (parsed && typeof parsed === 'object') {
    if (Array.isArray(parsed.expenses)) {
      restoredExpenses = parsed.expenses;
    }
    metadata = {
      version: parsed.version,
      exportedAt: parsed.exportedAt,
      exportedBy: parsed.exportedBy,
      totalNominal: parsed.totalNominal,
      itemCount: parsed.itemCount,
    };
  } else {
    throw new Error(
      'Format data backup tidak valid. Harus berupa JSON array atau objek dengan properti "expenses".'
    );
  }

  const valid = restoredExpenses.every(
    (it: any) =>
      it &&
      typeof it.keterangan === 'string' &&
      typeof it.jumlah === 'number' &&
      typeof it.kategori === 'string'
  );

  if (!valid && restoredExpenses.length > 0) {
    throw new Error('Struktur data pengeluaran dalam file backup tidak lengkap atau rusak.');
  }

  let restoredUsers: StoredUserAccount[] | undefined = undefined;
  if (parsed && Array.isArray(parsed.users) && parsed.users.length > 0) {
    restoredUsers = parsed.users;
  }

  let restoredCategories: CategoryDefinition[] | undefined = undefined;
  if (parsed && Array.isArray(parsed.categories) && parsed.categories.length > 0) {
    restoredCategories = parsed.categories;
  }

  return {
    expenses: restoredExpenses,
    users: restoredUsers,
    categories: restoredCategories,
    metadata,
  };
}
