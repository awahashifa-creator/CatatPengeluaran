import { StoredUserAccount, User, UserRole } from '../types';

export const LOCAL_USERS_KEY = 'catat_pengeluaran_users_v1';
export const LOCAL_CURRENT_USER_KEY = 'catat_pengeluaran_current_user_v1';
export const ADMIN_BOOTSTRAP_EMAIL = 'admin@catatpengeluaran.local';
export const USERNAME_REGEX = /^[a-z0-9_-]{3,30}$/;
const DEFAULT_ADMIN_SALTED_HASH =
  '35f6eb6b16b3adda91a3a98f71d34bf6:8fa390ad79af15b50f57195f88447942a2c8f081052625d52a2077727f09fa38';

export interface AuthActionResult {
  success: boolean;
  user?: User;
  error?: string;
  needsAdminSetup?: boolean;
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
  // Fallback deterministic mixing only if Web Crypto subtle is unavailable (e.g. non-secure context)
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

export async function hashPasswordLocal(password: string): Promise<string> {
  const salt = generateSaltHex(16);
  const digest = await sha256Hex(`${salt}:${password}`);
  return `${salt}:${digest}`;
}

export async function verifyPasswordLocal(password: string, storedHash?: string): Promise<boolean> {
  if (!storedHash || typeof storedHash !== 'string') return false;
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;

  const actualHex = await sha256Hex(`${salt}:${password}`);
  if (actualHex.length !== expectedHex.length) return false;

  let diff = 0;
  for (let i = 0; i < actualHex.length; i++) {
    diff |= actualHex.charCodeAt(i) ^ expectedHex.charCodeAt(i);
  }
  return diff === 0;
}

export function toPublicUser(acc: StoredUserAccount): User {
  return {
    id: acc.id,
    name: acc.name,
    email: acc.email,
    username: acc.username,
    role: acc.role === 'admin' ? 'admin' : 'user',
    createdAt: acc.createdAt,
    lastLogin: acc.lastLogin,
  };
}

export function readStoredAccounts(): StoredUserAccount[] {
  let list: StoredUserAccount[] = [];
  try {
    const raw = localStorage.getItem(LOCAL_USERS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        list = parsed.filter(
          (item): item is StoredUserAccount =>
            Boolean(item && typeof item.id === 'string' && typeof item.email === 'string')
        );
      }
    }
  } catch {
    list = [];
  }

  const hasAdmin = list.some((acc) => acc.role === 'admin' && Boolean(acc.passwordHash));
  if (!hasAdmin) {
    const nowIso = new Date().toISOString();
    const defaultAdmin: StoredUserAccount = {
      id: 'local-admin-1',
      name: 'Administrator',
      username: 'admin',
      email: ADMIN_BOOTSTRAP_EMAIL,
      role: 'admin',
      passwordHash: DEFAULT_ADMIN_SALTED_HASH,
      createdAt: nowIso,
      lastLogin: nowIso,
    };
    list = [defaultAdmin, ...list.filter((acc) => acc.role !== 'admin')];
    try {
      localStorage.setItem(LOCAL_USERS_KEY, JSON.stringify(list));
    } catch {
      // Ignore storage quota errors
    }
  }

  return list;
}

export function writeStoredAccounts(accounts: StoredUserAccount[]): void {
  localStorage.setItem(LOCAL_USERS_KEY, JSON.stringify(accounts));
}

export function setLocalSessionUser(user: User | null): void {
  try {
    if (!user) {
      localStorage.removeItem(LOCAL_CURRENT_USER_KEY);
      return;
    }
    const cleanUser: User = {
      id: user.id,
      name: user.name,
      email: user.email,
      username: user.username,
      role: user.role === 'admin' ? 'admin' : 'user',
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
    if (!parsed || typeof parsed.id !== 'string' || typeof parsed.email !== 'string') {
      return null;
    }

    const accounts = readStoredAccounts();
    const matched = accounts.find((acc) => acc.id === parsed.id);
    if (!matched) {
      localStorage.removeItem(LOCAL_CURRENT_USER_KEY);
      return null;
    }

    return toPublicUser(matched);
  } catch {
    return null;
  }
}

function deriveUniqueUsername(baseInput: string, existing: StoredUserAccount[]): string {
  const localPart = (baseInput.split('@')[0] || 'user')
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '');
  const taken = new Set(existing.map((u) => (u.username || '').toLowerCase()));
  taken.add('admin');
  taken.add('administrator');

  let candidate = localPart.length >= 3 ? localPart.slice(0, 22) : `user-${generateSaltHex(2)}`;
  if (!USERNAME_REGEX.test(candidate) || taken.has(candidate)) {
    candidate = `user-${generateSaltHex(3)}`;
  }

  for (let i = 0; i < 10 && taken.has(candidate); i++) {
    candidate = `${candidate.slice(0, 22)}-${generateSaltHex(2)}`;
  }
  return candidate;
}

export function checkAdminLocalConfigured(): boolean {
  const accounts = readStoredAccounts();
  return accounts.some((acc) => acc.role === 'admin' && Boolean(acc.passwordHash));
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

  const accounts = readStoredAccounts();

  if (asAdmin) {
    const adminAcc = accounts.find((acc) => acc.role === 'admin');
    if (!adminAcc || !adminAcc.passwordHash) {
      return {
        success: false,
        needsAdminSetup: true,
        error: 'Akun Administrator belum diaktifkan. Silakan buat kata sandi Administrator terlebih dahulu.',
      };
    }

    const matchesAdminId =
      trimmed === 'admin' ||
      trimmed === 'administrator' ||
      trimmed === adminAcc.email.toLowerCase() ||
      (adminAcc.username && trimmed === adminAcc.username.toLowerCase());

    if (!matchesAdminId) {
      return {
        success: false,
        error: 'Username atau email Administrator tidak cocok.',
      };
    }

    const passwordValid = await verifyPasswordLocal(password, adminAcc.passwordHash);
    if (!passwordValid) {
      return {
        success: false,
        error: 'Maaf password salah.',
      };
    }

    const nowIso = new Date().toISOString();
    const updatedAccounts = accounts.map((acc) =>
      acc.id === adminAcc.id ? { ...acc, lastLogin: nowIso } : acc
    );
    writeStoredAccounts(updatedAccounts);

    const publicAdmin = toPublicUser({ ...adminAcc, lastLogin: nowIso });
    setLocalSessionUser(publicAdmin);
    return { success: true, user: publicAdmin };
  }

  const targetAcc = accounts.find(
    (acc) =>
      acc.email.toLowerCase() === trimmed ||
      (acc.username && acc.username.toLowerCase() === trimmed)
  );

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

  const passwordValid = await verifyPasswordLocal(password, targetAcc.passwordHash);
  if (!passwordValid) {
    return {
      success: false,
      error: 'Maaf password salah.',
    };
  }

  const nowIso = new Date().toISOString();
  const updatedAccounts = accounts.map((acc) =>
    acc.id === targetAcc.id ? { ...acc, lastLogin: nowIso } : acc
  );
  writeStoredAccounts(updatedAccounts);

  const publicUser = toPublicUser({ ...targetAcc, lastLogin: nowIso });
  setLocalSessionUser(publicUser);
  return { success: true, user: publicUser };
}

export async function registerUserLocal(
  rawName: string,
  rawEmail: string,
  password: string,
  rawUsername?: string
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

  const accounts = readStoredAccounts();
  if (accounts.some((u) => u.email.toLowerCase() === cleanEmail)) {
    return {
      success: false,
      error: 'Alamat email ini sudah terdaftar. Silakan masuk melalui Form Login.',
    };
  }

  let cleanUsername = (rawUsername || '').trim().toLowerCase();
  if (cleanUsername) {
    if (cleanUsername === 'admin' || cleanUsername === 'administrator') {
      return {
        success: false,
        error: 'Username tersebut dicadangkan untuk Administrator.',
      };
    }
    if (!USERNAME_REGEX.test(cleanUsername)) {
      return {
        success: false,
        error: 'Username harus 3–30 karakter (huruf kecil, angka, _ atau -).',
      };
    }
    if (accounts.some((u) => (u.username || '').toLowerCase() === cleanUsername)) {
      return {
        success: false,
        error: `Username "@${cleanUsername}" sudah digunakan. Pilih username lain.`,
      };
    }
  } else {
    cleanUsername = deriveUniqueUsername(cleanEmail, accounts);
  }

  const nowIso = new Date().toISOString();
  const passwordHash = await hashPasswordLocal(password);
  const newUser: StoredUserAccount = {
    id: `local-${Date.now()}-${generateSaltHex(3)}`,
    name: cleanName,
    email: cleanEmail,
    username: cleanUsername,
    role: 'user',
    passwordHash,
    createdAt: nowIso,
    lastLogin: nowIso,
  };

  writeStoredAccounts([...accounts, newUser]);
  const publicUser = toPublicUser(newUser);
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

  const accounts = readStoredAccounts();
  const existingAdmin = accounts.find((u) => u.role === 'admin' && Boolean(u.passwordHash));
  if (existingAdmin) {
    return {
      success: false,
      error: 'Akun Administrator sudah diaktifkan sebelumnya. Silakan masuk melalui Login Administrator.',
    };
  }

  const isEmail = cleanIdentifier.includes('@');
  const adminEmail = isEmail ? cleanIdentifier : ADMIN_BOOTSTRAP_EMAIL;
  const adminUsername = isEmail ? 'admin' : cleanIdentifier.replace(/[^a-z0-9_-]/g, '') || 'admin';

  const nowIso = new Date().toISOString();
  const passwordHash = await hashPasswordLocal(password);
  const adminRecord: StoredUserAccount = {
    id: 'local-admin-1',
    name: cleanName,
    email: adminEmail,
    username: adminUsername,
    role: 'admin' as UserRole,
    passwordHash,
    createdAt: nowIso,
    lastLogin: nowIso,
  };

  const filtered = accounts.filter((u) => u.role !== 'admin');
  writeStoredAccounts([adminRecord, ...filtered]);

  const publicAdmin = toPublicUser(adminRecord);
  setLocalSessionUser(publicAdmin);
  return { success: true, user: publicAdmin };
}

export async function resetPasswordLocal(
  identifier: string,
  newPassword: string
): Promise<{ success: boolean; error?: string }> {
  const cleanId = identifier.trim().toLowerCase();
  if (!cleanId) {
    return { success: false, error: 'Masukkan email atau username akun Anda.' };
  }
  if (newPassword.length < 6 || newPassword.length > 128) {
    return { success: false, error: 'Kata sandi baru harus antara 6 hingga 128 karakter.' };
  }

  const accounts = readStoredAccounts();
  const targetIdx = accounts.findIndex(
    (acc) =>
      acc.email.toLowerCase() === cleanId ||
      (acc.username && acc.username.toLowerCase() === cleanId)
  );

  if (targetIdx === -1) {
    return {
      success: false,
      error: 'Akun dengan email atau username tersebut tidak ditemukan di perangkat ini.',
    };
  }

  const newHash = await hashPasswordLocal(newPassword);
  const updated = [...accounts];
  updated[targetIdx] = {
    ...updated[targetIdx],
    passwordHash: newHash,
  };
  writeStoredAccounts(updated);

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

  const accounts = readStoredAccounts();
  const idx = accounts.findIndex((acc) => acc.id === userId);
  if (idx === -1) {
    return { success: false, error: 'Sesi akun tidak ditemukan. Silakan masuk kembali.' };
  }

  const valid = await verifyPasswordLocal(currentPassword, accounts[idx].passwordHash);
  if (!valid) {
    return { success: false, error: 'Kata sandi saat ini tidak cocok.' };
  }

  const newHash = await hashPasswordLocal(newPassword);
  const updated = [...accounts];
  updated[idx] = {
    ...updated[idx],
    passwordHash: newHash,
  };
  writeStoredAccounts(updated);

  return { success: true };
}

export function logoutLocal(): void {
  setLocalSessionUser(null);
}
