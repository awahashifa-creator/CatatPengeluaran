import { CategoryDefinition, ExpenseItem, StoredUserAccount } from '../types';
import { getActiveAuthHeader } from './auth';

async function authFetch(url: string, options: RequestInit = {}) {
  const authHeaders = await getActiveAuthHeader();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...authHeaders,
    ...((options.headers as Record<string, string>) || {}),
  };

  const res = await fetch(url, { ...options, headers });
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error(
      res.status === 404
        ? 'Endpoint server tidak tersedia pada deployment statis.'
        : 'Respons server bukan format JSON yang valid.'
    );
  }
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || data?.message || 'Gagal memproses permintaan ke server.');
  }
  return data;
}

export async function fetchServerExpenses(): Promise<ExpenseItem[]> {
  const data = await authFetch('/api/expenses');
  return Array.isArray(data.items) ? data.items : [];
}

export async function fetchServerCategories(): Promise<CategoryDefinition[]> {
  const data = await authFetch('/api/categories');
  return Array.isArray(data.categories) ? data.categories : [];
}

export async function fetchServerAdminOverview(): Promise<{
  accounts: StoredUserAccount[];
  expenses: ExpenseItem[];
  categories: CategoryDefinition[];
}> {
  const data = await authFetch('/api/admin/overview');
  return {
    accounts: Array.isArray(data.accounts) ? data.accounts : [],
    expenses: Array.isArray(data.expenses) ? data.expenses : [],
    categories: Array.isArray(data.categories) ? data.categories : [],
  };
}

export async function addServerExpensesBatch(
  rawItems: Array<{
    tanggal?: string;
    kategori?: string;
    keterangan?: string;
    jumlah?: number;
    rawInputSnippet?: string;
  }>
): Promise<ExpenseItem[]> {
  const data = await authFetch('/api/expenses/batch', {
    method: 'POST',
    body: JSON.stringify({ items: rawItems }),
  });
  return Array.isArray(data.items) ? data.items : [];
}

export async function updateServerExpense(
  expenseId: string,
  updates: {
    tanggal?: string;
    kategori?: string;
    keterangan?: string;
    jumlah?: number;
  }
): Promise<ExpenseItem> {
  const data = await authFetch(`/api/expenses/${encodeURIComponent(expenseId)}`, {
    method: 'PATCH',
    body: JSON.stringify(updates),
  });
  return data.item;
}

export async function deleteServerExpense(expenseId: string): Promise<void> {
  await authFetch(`/api/expenses/${encodeURIComponent(expenseId)}`, {
    method: 'DELETE',
  });
}

export async function bulkDeleteServerExpenses(ids: string[]): Promise<void> {
  await authFetch('/api/expenses/bulk-delete', {
    method: 'POST',
    body: JSON.stringify({ ids }),
  });
}

export async function restoreServerExpenses(items: ExpenseItem[]): Promise<ExpenseItem[]> {
  const data = await authFetch('/api/expenses/restore', {
    method: 'POST',
    body: JSON.stringify({ items }),
  });
  return Array.isArray(data.items) ? data.items : [];
}

export async function addServerCategory(
  name: string,
  color: string,
  description: string
): Promise<{ success: boolean; message: string; categories?: CategoryDefinition[] }> {
  try {
    const data = await authFetch('/api/categories', {
      method: 'POST',
      body: JSON.stringify({ name, color, description }),
    });
    return {
      success: true,
      message: data.message || `Kategori "${name}" berhasil ditambahkan!`,
      categories: data.categories,
    };
  } catch (err: any) {
    return {
      success: false,
      message: err?.message || 'Gagal menambahkan kategori.',
    };
  }
}

export async function deleteServerCategory(
  categoryId: string
): Promise<{ success: boolean; message: string; categories?: CategoryDefinition[] }> {
  try {
    const data = await authFetch(`/api/categories/${encodeURIComponent(categoryId)}`, {
      method: 'DELETE',
    });
    return {
      success: true,
      message: data.message || 'Kategori berhasil dihapus.',
      categories: data.categories,
    };
  } catch (err: any) {
    return {
      success: false,
      message: err?.message || 'Gagal menghapus kategori.',
    };
  }
}

export async function resetServerCategories(): Promise<{
  success: boolean;
  message: string;
  categories?: CategoryDefinition[];
}> {
  try {
    const data = await authFetch('/api/categories/reset', {
      method: 'POST',
    });
    return {
      success: true,
      message: data.message || 'Daftar kategori berhasil direset.',
      categories: data.categories,
    };
  } catch (err: any) {
    return {
      success: false,
      message: err?.message || 'Gagal mereset kategori.',
    };
  }
}

export async function resetServerUserPassword(
  userId: string,
  newPassword: string
): Promise<{ success: boolean; error?: string }> {
  try {
    await authFetch('/api/admin/reset-user-password', {
      method: 'POST',
      body: JSON.stringify({ userId, newPassword }),
    });
    return { success: true };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'Gagal mereset kata sandi pengguna.',
    };
  }
}

export async function deleteServerUser(userId: string): Promise<{
  success: boolean;
  deletedUserId: string;
  deletedExpensesCount: number;
  accounts: StoredUserAccount[];
  expenses: ExpenseItem[];
}> {
  return authFetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
    method: 'DELETE',
  });
}
