import { supabase } from '../lib/supabase';
import { StoredUserAccount, User } from '../types';

export const LOCAL_CURRENT_USER_KEY = 'catat_pengeluaran_current_user_v1';
export const ADMIN_BOOTSTRAP_EMAIL = 'admin@catatpengeluaran.local';
export const USERNAME_REGEX = /^[a-z0-9_-]{3,30}$/;
const APP_USERS_TABLE = 'app_users';
const DEFAULT_ADMIN_SALTED_HASH =
  '35f6eb6b16b3adda91a3a98f71d34bf6:8fa390ad79af15b50f57195f88447942a2c8f081052625d52a2077727f09fa38';

export interface AuthActionResult {
  success: boolean;
  user?: User;
  error?: string;
  needsAdminSetup?: boolean;
}

export interface SupabaseAppUserRow {
  id: string | number;
  full_name: string | null;
  email: string;
  password?: string | null;
  role: string | null;
  monthly_budget?: number | string | null;
  created_at?: string | null;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function generateSaltHex(byteLength = 16): string {
  const bytes = new Uint8Array(byteLength);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < byteLength; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return bytesToHex(bytes);
}

async function sha256Hex(input: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    return bytesToHex(new Uint8Array(digest));
  }
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function hashPasswordLocal(password: string): Promise<string> {
  const salt = generateSaltHex(16);
  const digest = await sha256Hex(`${salt}:${password}`);
  return `${salt}:${digest}`;
}

export async function verifyPasswordLocal(password: string, storedHash?: string | null): Promise<boolean> {
  if (!storedHash || typeof storedHash !== 'string') return false;
  const parts = storedHash.split(':');
  if (parts.length !== 2) {
    // Legacy compatibility if a row was inserted directly in SQL without salt:hash formatting
    return constantTimeEqual(password, storedHash);
  }
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;

  const actualHex = await sha256Hex(`${salt}:${password}`);
  return constantTimeEqual(actualHex, expectedHex);
}

function deriveHandle(email: string, role: string): string {
  if (role === 'admin') return 'admin';
  const localPart = (email.split('@')[0] || 'user')
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '');
  return localPart || 'user';
}

export function mapAppUserRowToUser(row: SupabaseAppUserRow): User {
  const email = String(row.email || '').trim().toLowerCase();
  const role = row.role === 'admin' ? 'admin' : 'user';
  const parsedBudget = Number(row.monthly_budget ?? 0);

  return {
    id: String(row.id),
    name: String(row.full_name || '').trim() || email.split('@')[0] || 'Pengguna',
    email,
    username: deriveHandle(email, role),
    role,
    monthlyBudget: Number.isFinite(parsedBudget) && parsedBudget >= 0 ? Math.round(parsedBudget) : 0,
    createdAt: String(row.created_at || new Date().toISOString()),
    lastLogin: new Date().toISOString(),
  };
}

export function toPublicUser(acc: StoredUserAccount): User {
  return {
    id: acc.id,
    name: acc.name,
    email: acc.email,
    username: acc.username,
    role: acc.role === 'admin' ? 'admin' : 'user',
    monthlyBudget: typeof acc.monthlyBudget === 'number' ? acc.monthlyBudget : 0,
    createdAt: acc.createdAt,
    lastLogin: acc.lastLogin,
  };
}

export function setLocalSessionUser(user: User | null): void {
  try {
    if (!user) {
      localStorage.removeItem(LOCAL_CURRENT_USER_KEY);
      return;
    }
    const cleanUser: User = {
      id: String(user.id),
      name: user.name,
      email: user.email.toLowerCase(),
      username: user.username,
      role: user.role === 'admin' ? 'admin' : 'user',
      monthlyBudget: typeof user.monthlyBudget === 'number' ? user.monthlyBudget : 0,
      createdAt: user.createdAt,
      lastLogin: user.lastLogin,
    };
    localStorage.setItem(LOCAL_CURRENT_USER_KEY, JSON.stringify(cleanUser));
  } catch {
    // Ignore storage quota errors
  }
}

export function getLocalSessionUser(): User | null {
  try {
    const raw = localStorage.getItem(LOCAL_CURRENT_USER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.id || typeof parsed.email !== 'string') {
      return null;
    }
    return {
      id: String(parsed.id),
      name: String(parsed.name || parsed.email),
      email: String(parsed.email).toLowerCase(),
      username: typeof parsed.username === 'string' ? parsed.username : undefined,
      role: parsed.role === 'admin' ? 'admin' : 'user',
      monthlyBudget: typeof parsed.monthlyBudget === 'number' ? parsed.monthlyBudget : 0,
      createdAt: String(parsed.createdAt || new Date().toISOString()),
      lastLogin: typeof parsed.lastLogin === 'string' ? parsed.lastLogin : undefined,
    };
  } catch {
    return null;
  }
}

export function checkAdminLocalConfigured(): boolean {
  return true;
}

async function ensureAdminRowsInSupabase(): Promise<SupabaseAppUserRow[]> {
  const { data: existingAdmins, error: fetchError } = await supabase
    .from(APP_USERS_TABLE)
    .select('id, full_name, email, password, role, monthly_budget, created_at')
    .eq('role', 'admin');

  if (fetchError) {
    throw new Error(`Gagal menghubungi database Supabase: ${fetchError.message}`);
  }

  if (existingAdmins && existingAdmins.length > 0) {
    return existingAdmins as SupabaseAppUserRow[];
  }

  const { data: insertedAdmin, error: insertError } = await supabase
    .from(APP_USERS_TABLE)
    .insert([
      {
        full_name: 'Administrator',
        email: ADMIN_BOOTSTRAP_EMAIL,
        password: DEFAULT_ADMIN_SALTED_HASH,
        role: 'admin',
        monthly_budget: 0,
      },
    ])
    .select('id, full_name, email, password, role, monthly_budget, created_at')
    .single();

  if (insertError || !insertedAdmin) {
    throw new Error(
      `Gagal menyiapkan akun Administrator di Supabase: ${insertError?.message || 'Error'}`
    );
  }

  return [insertedAdmin as SupabaseAppUserRow];
}

export async function refreshSessionUserFromSupabase(): Promise<User | null> {
  const cached = getLocalSessionUser();
  if (!cached || !cached.email) return null;

  const { data, error } = await supabase
    .from(APP_USERS_TABLE)
    .select('id, full_name, email, role, monthly_budget, created_at')
    .ilike('email', cached.email)
    .limit(1);

  if (error) {
    // Keep cached user temporarily if transient network issue occurs
    return cached;
  }

  if (!data || data.length === 0) {
    setLocalSessionUser(null);
    return null;
  }

  const freshUser = mapAppUserRowToUser(data[0] as SupabaseAppUserRow);
  setLocalSessionUser(freshUser);
  return freshUser;
}

export async function loginLocal(
  identifier: string,
  password: string,
  asAdmin = false
): Promise<AuthActionResult> {
  const trimmed = identifier.trim().toLowerCase();
  if (!trimmed || !password) {
    return {
      success: false,
      error: 'Email atau username dan kata sandi wajib diisi.',
    };
  }

  if (asAdmin) {
    const admins = await ensureAdminRowsInSupabase();
    if (!admins.length) {
      return {
        success: false,
        needsAdminSetup: true,
        error: 'Akun Administrator belum diaktifkan.',
      };
    }

    const matchedAdmin =
      admins.find((a) => String(a.email || '').toLowerCase() === trimmed) ||
      (trimmed === 'admin' || trimmed === 'administrator' ? admins[0] : undefined);

    if (!matchedAdmin) {
      return {
        success: false,
        error: 'Username atau email Administrator tidak cocok.',
      };
    }

    const passwordValid = await verifyPasswordLocal(password, matchedAdmin.password);
    if (!passwordValid) {
      return {
        success: false,
        error: 'Maaf password salah.',
      };
    }

    // Upgrade legacy un-salted DB password to salted SHA-256 seamlessly
    if (matchedAdmin.password && !matchedAdmin.password.includes(':')) {
      const upgradedHash = await hashPasswordLocal(password);
      await supabase
        .from(APP_USERS_TABLE)
        .update({ password: upgradedHash })
        .eq('id', matchedAdmin.id);
    }

    const publicAdmin = mapAppUserRowToUser(matchedAdmin);
    setLocalSessionUser(publicAdmin);
    return { success: true, user: publicAdmin };
  }

  const { data: matchedUsers, error: queryError } = await supabase
    .from(APP_USERS_TABLE)
    .select('id, full_name, email, password, role, monthly_budget, created_at')
    .ilike('email', trimmed)
    .limit(1);

  if (queryError) {
    return {
      success: false,
      error: `Gagal memeriksa akun di Supabase: ${queryError.message}`,
    };
  }

  const targetAcc = matchedUsers?.[0] as SupabaseAppUserRow | undefined;

  if (!targetAcc) {
    return {
      success: false,
      error: 'Alamat email belum terdaftar. Silakan periksa kembali atau daftar akun baru.',
    };
  }

  if (targetAcc.role === 'admin') {
    return {
      success: false,
      error: 'Akun Administrator bersifat privat. Silakan masuk melalui menu Login Administrator.',
    };
  }

  const passwordValid = await verifyPasswordLocal(password, targetAcc.password);
  if (!passwordValid) {
    return {
      success: false,
      error: 'Maaf password salah.',
    };
  }

  if (targetAcc.password && !targetAcc.password.includes(':')) {
    const upgradedHash = await hashPasswordLocal(password);
    await supabase
      .from(APP_USERS_TABLE)
      .update({ password: upgradedHash })
      .eq('id', targetAcc.id);
  }

  const publicUser = mapAppUserRowToUser(targetAcc);
  setLocalSessionUser(publicUser);
  return { success: true, user: publicUser };
}

export async function registerUserLocal(
  rawName: string,
  rawEmail: string,
  password: string
): Promise<AuthActionResult> {
  const cleanName = rawName.trim().slice(0, 80);
  const cleanEmail = rawEmail.trim().toLowerCase();

  if (!cleanName) {
    return { success: false, error: 'Nama lengkap wajib diisi.' };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || cleanEmail.length > 120) {
    return { success: false, error: 'Masukkan alamat email yang valid.' };
  }
  if (cleanEmail === ADMIN_BOOTSTRAP_EMAIL.toLowerCase()) {
    return {
      success: false,
      error: 'Email tersebut khusus untuk Administrator. Silakan masuk melalui Login Administrator.',
    };
  }
  if (password.length < 6 || password.length > 128) {
    return { success: false, error: 'Kata sandi harus antara 6 hingga 128 karakter.' };
  }

  const { data: existingRows, error: checkError } = await supabase
    .from(APP_USERS_TABLE)
    .select('id')
    .ilike('email', cleanEmail)
    .limit(1);

  if (checkError) {
    return {
      success: false,
      error: `Gagal memeriksa ketersediaan email di Supabase: ${checkError.message}`,
    };
  }

  if (existingRows && existingRows.length > 0) {
    return {
      success: false,
      error: 'Alamat email ini sudah terdaftar. Silakan masuk melalui Form Login.',
    };
  }

  const passwordHash = await hashPasswordLocal(password);
  const { data: insertedRow, error: insertError } = await supabase
    .from(APP_USERS_TABLE)
    .insert([
      {
        full_name: cleanName,
        email: cleanEmail,
        password: passwordHash,
        role: 'user',
        monthly_budget: 0,
      },
    ])
    .select('id, full_name, email, role, monthly_budget, created_at')
    .single();

  if (insertError || !insertedRow) {
    return {
      success: false,
      error: `Gagal mendaftarkan akun ke Supabase: ${insertError?.message || 'Error'}`,
    };
  }

  const publicUser = mapAppUserRowToUser(insertedRow as SupabaseAppUserRow);
  setLocalSessionUser(publicUser);
  return { success: true, user: publicUser };
}

export async function activateAdminLocal(
  rawName: string,
  rawIdentifier: string,
  password: string
): Promise<AuthActionResult> {
  const cleanName = (rawName || 'Administrator').trim().slice(0, 80) || 'Administrator';
  const cleanIdentifier = (rawIdentifier || 'admin').trim().toLowerCase();

  if (!cleanIdentifier) {
    return { success: false, error: 'Username atau email Administrator wajib diisi.' };
  }
  if (password.length < 6 || password.length > 128) {
    return { success: false, error: 'Kata sandi Administrator minimal 6 karakter.' };
  }

  const { data: existingAdmins, error: checkError } = await supabase
    .from(APP_USERS_TABLE)
    .select('id')
    .eq('role', 'admin')
    .limit(1);

  if (checkError) {
    return { success: false, error: `Gagal memeriksa akun admin: ${checkError.message}` };
  }

  if (existingAdmins && existingAdmins.length > 0) {
    return {
      success: false,
      error: 'Akun Administrator sudah ada di database. Silakan masuk melalui Login Administrator.',
    };
  }

  const adminEmail = cleanIdentifier.includes('@') ? cleanIdentifier : ADMIN_BOOTSTRAP_EMAIL;
  const passwordHash = await hashPasswordLocal(password);

  const { data: created, error: insertError } = await supabase
    .from(APP_USERS_TABLE)
    .insert([
      {
        full_name: cleanName,
        email: adminEmail,
        password: passwordHash,
        role: 'admin',
        monthly_budget: 0,
      },
    ])
    .select('id, full_name, email, role, monthly_budget, created_at')
    .single();

  if (insertError || !created) {
    return {
      success: false,
      error: `Gagal mengaktifkan akun Administrator: ${insertError?.message || 'Error'}`,
    };
  }

  const publicAdmin = mapAppUserRowToUser(created as SupabaseAppUserRow);
  setLocalSessionUser(publicAdmin);
  return { success: true, user: publicAdmin };
}

export async function resetPasswordLocal(
  identifier: string,
  newPassword: string
): Promise<{ success: boolean; error?: string }> {
  const cleanId = identifier.trim().toLowerCase();
  if (!cleanId) {
    return { success: false, error: 'Masukkan alamat email akun Anda.' };
  }
  if (newPassword.length < 6 || newPassword.length > 128) {
    return { success: false, error: 'Kata sandi baru harus antara 6 hingga 128 karakter.' };
  }

  let targetRow: { id: string | number } | undefined;

  if (cleanId === 'admin' || cleanId === 'administrator') {
    const admins = await ensureAdminRowsInSupabase();
    targetRow = admins[0];
  } else {
    const { data, error } = await supabase
      .from(APP_USERS_TABLE)
      .select('id')
      .ilike('email', cleanId)
      .limit(1);

    if (error) {
      return { success: false, error: `Gagal mencari akun di Supabase: ${error.message}` };
    }
    targetRow = data?.[0];
  }

  if (!targetRow) {
    return {
      success: false,
      error: 'Akun dengan alamat email tersebut tidak ditemukan di database.',
    };
  }

  const newHash = await hashPasswordLocal(newPassword);
  const { error: updateError } = await supabase
    .from(APP_USERS_TABLE)
    .update({ password: newHash })
    .eq('id', targetRow.id);

  if (updateError) {
    return { success: false, error: `Gagal memperbarui kata sandi: ${updateError.message}` };
  }

  return { success: true };
}

export async function changeOwnPasswordLocal(
  userId: string,
  currentPassword: string,
  newPassword: string
): Promise<{ success: boolean; error?: string }> {
  if (!currentPassword) {
    return { success: false, error: 'Kata sandi saat ini wajib diisi.' };
  }
  if (newPassword.length < 6 || newPassword.length > 128) {
    return { success: false, error: 'Kata sandi baru minimal 6 karakter.' };
  }

  const cached = getLocalSessionUser();
  let query = supabase
    .from(APP_USERS_TABLE)
    .select('id, password, email');

  if (cached?.email) {
    query = query.ilike('email', cached.email);
  } else {
    query = query.eq('id', userId);
  }

  const { data, error } = await query.limit(1);
  if (error) {
    return { success: false, error: `Gagal memverifikasi akun di Supabase: ${error.message}` };
  }

  const row = data?.[0] as { id: string | number; password?: string | null } | undefined;
  if (!row) {
    return { success: false, error: 'Sesi akun tidak ditemukan. Silakan masuk kembali.' };
  }

  const valid = await verifyPasswordLocal(currentPassword, row.password);
  if (!valid) {
    return { success: false, error: 'Kata sandi saat ini tidak cocok.' };
  }

  const newHash = await hashPasswordLocal(newPassword);
  const { error: updateError } = await supabase
    .from(APP_USERS_TABLE)
    .update({ password: newHash })
    .eq('id', row.id);

  if (updateError) {
    return { success: false, error: `Gagal memperbarui kata sandi: ${updateError.message}` };
  }

  return { success: true };
}

export function logoutLocal(): void {
  setLocalSessionUser(null);
}
