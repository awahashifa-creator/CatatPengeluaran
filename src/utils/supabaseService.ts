import { supabase } from '../lib/supabase';
import { ExpenseItem, StoredUserAccount, User } from '../types';
import {
  hashPasswordLocal,
  mapAppUserRowToUser,
  setLocalSessionUser,
  SupabaseAppUserRow,
} from './auth';
import { getTodayDateString } from './formatters';

const TRANSACTIONS_TABLE = 'transactions';
const APP_USERS_TABLE = 'app_users';

interface SupabaseTransactionRow {
  id: string | number;
  user_email: string;
  title: string;
  category: string;
  amount: number | string;
  tx_date: string;
  created_at?: string | null;
}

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

function mapTransactionRowToExpense(
  row: SupabaseTransactionRow,
  userLookupByEmail?: Map<string, StoredUserAccount>
): ExpenseItem {
  const userEmail = String(row.user_email || '').trim().toLowerCase();
  const matchedAccount = userLookupByEmail?.get(userEmail);
  const parsedDate = sanitizeDateString(row.tx_date);

  return {
    id: String(row.id),
    tanggal: parsedDate,
    kategori: String(row.category || '').trim() || 'Lainnya',
    keterangan: String(row.title || '').trim() || 'Pengeluaran',
    jumlah: Math.max(0, Number(row.amount ?? 0) || 0),
    createdAt: String(row.created_at || `${parsedDate}T00:00:00.000Z`),
    userEmail,
    userId: matchedAccount?.id,
    userName: matchedAccount?.name || userEmail.split('@')[0] || 'Pengguna',
    userUsername: matchedAccount?.username,
  };
}

export async function fetchSupabaseAccountsForAdmin(): Promise<StoredUserAccount[]> {
  const { data, error } = await supabase
    .from(APP_USERS_TABLE)
    .select('id, full_name, email, role, monthly_budget, created_at')
    .order('id', { ascending: true });

  if (error) {
    throw new Error(`Gagal memuat daftar pengguna dari Supabase: ${error.message}`);
  }

  return (data || []).map((row) => mapAppUserRowToUser(row as SupabaseAppUserRow));
}

export async function fetchSupabaseTransactions(
  user: User,
  knownAccounts?: StoredUserAccount[]
): Promise<ExpenseItem[]> {
  const userLookup = new Map<string, StoredUserAccount>();
  if (knownAccounts) {
    knownAccounts.forEach((acc) => {
      if (acc.email) {
        userLookup.set(acc.email.toLowerCase(), acc);
      }
    });
  }
  if (user.email && !userLookup.has(user.email.toLowerCase())) {
    userLookup.set(user.email.toLowerCase(), user);
  }

  let query = supabase
    .from(TRANSACTIONS_TABLE)
    .select('id, user_email, title, category, amount, tx_date, created_at')
    .order('tx_date', { ascending: false })
    .order('id', { ascending: false });

  if (user.role !== 'admin') {
    query = query.ilike('user_email', user.email.toLowerCase());
  }

  const { data, error } = await query;

  if (error) {
    throw new Error(`Gagal memuat data transaksi dari Supabase: ${error.message}`);
  }

  return (data || []).map((row) =>
    mapTransactionRowToExpense(row as SupabaseTransactionRow, userLookup)
  );
}

export async function addSupabaseTransactionsBatch(
  items: Array<{
    tanggal: string;
    kategori: string;
    keterangan: string;
    jumlah: number;
  }>,
  user: User
): Promise<ExpenseItem[]> {
  const cleanEmail = user.email.trim().toLowerCase();
  const payload = items.map((item) => ({
    user_email: cleanEmail,
    title: (item.keterangan || '').trim().slice(0, 200) || 'Pengeluaran',
    category: (item.kategori || '').trim().slice(0, 60) || 'Lainnya',
    amount: clampAmount(item.jumlah),
    tx_date: sanitizeDateString(item.tanggal),
  }));

  const { data, error } = await supabase
    .from(TRANSACTIONS_TABLE)
    .insert(payload)
    .select('id, user_email, title, category, amount, tx_date, created_at');

  if (error) {
    throw new Error(`Gagal menyimpan transaksi ke Supabase: ${error.message}`);
  }

  const lookup = new Map<string, StoredUserAccount>([[cleanEmail, user]]);
  return (data || []).map((row) =>
    mapTransactionRowToExpense(row as SupabaseTransactionRow, lookup)
  );
}

export async function updateSupabaseTransaction(
  expenseId: string,
  patch: Partial<Pick<ExpenseItem, 'tanggal' | 'kategori' | 'keterangan' | 'jumlah'>>,
  user: User
): Promise<ExpenseItem | null> {
  const { data: existingRows, error: fetchError } = await supabase
    .from(TRANSACTIONS_TABLE)
    .select('id, user_email')
    .eq('id', expenseId)
    .limit(1);

  if (fetchError) {
    throw new Error(`Gagal memeriksa data transaksi: ${fetchError.message}`);
  }

  const existing = existingRows?.[0] as { id: string | number; user_email: string } | undefined;
  if (!existing) return null;

  const isOwner =
    String(existing.user_email || '').toLowerCase() === user.email.toLowerCase();

  if (!isOwner && user.role !== 'admin') {
    throw new Error('Anda tidak memiliki izin mengubah catatan pengeluaran ini.');
  }

  const updateFields: Record<string, string | number> = {};
  if (patch.tanggal !== undefined) {
    updateFields.tx_date = sanitizeDateString(patch.tanggal);
  }
  if (typeof patch.kategori === 'string' && patch.kategori.trim()) {
    updateFields.category = patch.kategori.trim().slice(0, 60);
  }
  if (typeof patch.keterangan === 'string' && patch.keterangan.trim()) {
    updateFields.title = patch.keterangan.trim().slice(0, 200);
  }
  if (patch.jumlah !== undefined) {
    updateFields.amount = clampAmount(patch.jumlah);
  }

  const { data: updatedRow, error: updateError } = await supabase
    .from(TRANSACTIONS_TABLE)
    .update(updateFields)
    .eq('id', existing.id)
    .select('id, user_email, title, category, amount, tx_date, created_at')
    .single();

  if (updateError || !updatedRow) {
    throw new Error(
      `Gagal memperbarui transaksi di Supabase: ${updateError?.message || 'Error'}`
    );
  }

  const lookup = new Map<string, StoredUserAccount>([
    [user.email.toLowerCase(), user],
  ]);
  return mapTransactionRowToExpense(updatedRow as SupabaseTransactionRow, lookup);
}

export async function deleteSupabaseTransaction(expenseId: string, user: User): Promise<void> {
  const { data: existingRows, error: fetchError } = await supabase
    .from(TRANSACTIONS_TABLE)
    .select('id, user_email')
    .eq('id', expenseId)
    .limit(1);

  if (fetchError) {
    throw new Error(`Gagal memeriksa data transaksi: ${fetchError.message}`);
  }

  const existing = existingRows?.[0] as { id: string | number; user_email: string } | undefined;
  if (!existing) return;

  const isOwner =
    String(existing.user_email || '').toLowerCase() === user.email.toLowerCase();

  if (!isOwner && user.role !== 'admin') {
    throw new Error('Anda tidak memiliki izin menghapus catatan pengeluaran ini.');
  }

  const { error: deleteError } = await supabase
    .from(TRANSACTIONS_TABLE)
    .delete()
    .eq('id', existing.id);

  if (deleteError) {
    throw new Error(`Gagal menghapus transaksi di Supabase: ${deleteError.message}`);
  }
}

export async function bulkDeleteSupabaseTransactions(ids: string[], user: User): Promise<void> {
  if (ids.length === 0) return;

  let query = supabase.from(TRANSACTIONS_TABLE).delete().in('id', ids);
  if (user.role !== 'admin') {
    query = query.ilike('user_email', user.email.toLowerCase());
  }

  const { error } = await query;
  if (error) {
    throw new Error(`Gagal menghapus beberapa transaksi di Supabase: ${error.message}`);
  }
}

export async function restoreSupabaseTransactions(
  itemsToRestore: ExpenseItem[],
  user: User
): Promise<ExpenseItem[]> {
  if (itemsToRestore.length === 0) return [];

  const payload = itemsToRestore.map((raw) => {
    const ownerEmail =
      user.role === 'admin' && raw.userEmail
        ? raw.userEmail.trim().toLowerCase()
        : user.email.trim().toLowerCase();

    return {
      user_email: ownerEmail,
      title: (raw.keterangan || '').trim().slice(0, 200) || 'Pengeluaran',
      category: (raw.kategori || '').trim().slice(0, 60) || 'Lainnya',
      amount: clampAmount(raw.jumlah),
      tx_date: sanitizeDateString(raw.tanggal),
    };
  });

  const { data, error } = await supabase
    .from(TRANSACTIONS_TABLE)
    .insert(payload)
    .select('id, user_email, title, category, amount, tx_date, created_at');

  if (error) {
    throw new Error(`Gagal memulihkan transaksi ke Supabase: ${error.message}`);
  }

  const lookup = new Map<string, StoredUserAccount>([[user.email.toLowerCase(), user]]);
  return (data || []).map((row) =>
    mapTransactionRowToExpense(row as SupabaseTransactionRow, lookup)
  );
}

export async function updateSupabaseMonthlyBudget(
  user: User,
  monthlyBudget: number
): Promise<User> {
  const cleanBudget = Math.max(0, Math.min(1_000_000_000_000, Math.round(monthlyBudget || 0)));

  const { data, error } = await supabase
    .from(APP_USERS_TABLE)
    .update({ monthly_budget: cleanBudget })
    .ilike('email', user.email.toLowerCase())
    .select('id, full_name, email, role, monthly_budget, created_at')
    .single();

  if (error || !data) {
    throw new Error(
      `Gagal menyimpan Plafon Anggaran Bulanan ke Supabase: ${error?.message || 'Error'}`
    );
  }

  const updatedUser = mapAppUserRowToUser(data as SupabaseAppUserRow);
  setLocalSessionUser(updatedUser);
  return updatedUser;
}

export async function adminResetSupabaseUserPassword(
  userId: string,
  newPassword: string
): Promise<{ success: boolean; error?: string }> {
  if (!userId || newPassword.length < 6 || newPassword.length > 128) {
    return {
      success: false,
      error: 'Kata sandi baru minimal 6 karakter.',
    };
  }

  const { data: targetRows, error: fetchError } = await supabase
    .from(APP_USERS_TABLE)
    .select('id, role')
    .eq('id', userId)
    .limit(1);

  if (fetchError) {
    return {
      success: false,
      error: `Gagal memeriksa akun di Supabase: ${fetchError.message}`,
    };
  }

  const target = targetRows?.[0] as { id: string | number; role: string } | undefined;
  if (!target) {
    return { success: false, error: 'Akun pengguna tidak ditemukan.' };
  }
  if (target.role === 'admin') {
    return {
      success: false,
      error: 'Kata sandi Administrator tidak dapat direset melalui menu ini.',
    };
  }

  const newHash = await hashPasswordLocal(newPassword);
  const { error: updateError } = await supabase
    .from(APP_USERS_TABLE)
    .update({ password: newHash })
    .eq('id', target.id);

  if (updateError) {
    return {
      success: false,
      error: `Gagal menyimpan kata sandi baru: ${updateError.message}`,
    };
  }

  return { success: true };
}

export async function adminDeleteSupabaseUserAndData(
  userId: string,
  currentAdminId: string
): Promise<{
  deletedExpensesCount: number;
  accounts: StoredUserAccount[];
  expenses: ExpenseItem[];
}> {
  if (userId === currentAdminId) {
    throw new Error('Akun Administrator yang sedang aktif tidak dapat dihapus.');
  }

  const { data: targetRows, error: fetchError } = await supabase
    .from(APP_USERS_TABLE)
    .select('id, email, role')
    .eq('id', userId)
    .limit(1);

  if (fetchError) {
    throw new Error(`Gagal memeriksa akun pengguna: ${fetchError.message}`);
  }

  const target = targetRows?.[0] as
    | { id: string | number; email: string; role: string }
    | undefined;

  if (!target) {
    throw new Error('Akun pengguna tidak ditemukan di database.');
  }
  if (target.role === 'admin') {
    throw new Error('Akun Administrator tidak dapat dihapus.');
  }

  const targetEmail = String(target.email || '').trim().toLowerCase();
  let deletedExpensesCount = 0;

  if (targetEmail) {
    const { data: deletedTxs, error: delTxError } = await supabase
      .from(TRANSACTIONS_TABLE)
      .delete()
      .ilike('user_email', targetEmail)
      .select('id');

    if (delTxError) {
      throw new Error(`Gagal menghapus transaksi pengguna: ${delTxError.message}`);
    }
    deletedExpensesCount = deletedTxs?.length || 0;
  }

  const { error: delUserError } = await supabase
    .from(APP_USERS_TABLE)
    .delete()
    .eq('id', target.id);

  if (delUserError) {
    throw new Error(`Gagal menghapus akun pengguna dari Supabase: ${delUserError.message}`);
  }

  const nextAccounts = await fetchSupabaseAccountsForAdmin();
  const lookup = new Map<string, StoredUserAccount>();
  nextAccounts.forEach((acc) => {
    if (acc.email) lookup.set(acc.email.toLowerCase(), acc);
  });

  const { data: remainingRows, error: remError } = await supabase
    .from(TRANSACTIONS_TABLE)
    .select('id, user_email, title, category, amount, tx_date, created_at')
    .order('tx_date', { ascending: false })
    .order('id', { ascending: false });

  if (remError) {
    throw new Error(`Gagal memuat sisa data transaksi: ${remError.message}`);
  }

  const remainingExpenses = (remainingRows || []).map((row) =>
    mapTransactionRowToExpense(row as SupabaseTransactionRow, lookup)
  );

  return {
    deletedExpensesCount,
    accounts: nextAccounts,
    expenses: remainingExpenses,
  };
}
