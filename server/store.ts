import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

export type UserRole = 'admin' | 'user';

export interface ServerUserRecord {
  id: string;
  name: string;
  username: string;
  email: string;
  role: UserRole;
  passwordHash: string;
  createdAt: string;
  lastLogin: string;
}

export interface PublicUserRecord {
  id: string;
  name: string;
  username: string;
  email: string;
  role: UserRole;
  createdAt: string;
  lastLogin: string;
}

export interface ServerExpenseRecord {
  id: string;
  tanggal: string;
  kategori: string;
  keterangan: string;
  jumlah: number;
  rawInputSnippet?: string;
  createdAt: string;
  updatedAt: string;
  userId: string;
  userName: string;
  userUsername?: string;
  userEmail?: string;
}

export interface ServerCategoryRecord {
  id: string;
  name: string;
  isDefault: boolean;
  isActive: boolean;
  color: string;
  description?: string;
  createdBy?: string;
  createdAt: string;
}

interface PersistedStore {
  users: ServerUserRecord[];
  expenses: ServerExpenseRecord[];
  categories: ServerCategoryRecord[];
}

export interface VerifiedTokenPayload {
  sub: string;
  email: string;
  role: UserRole;
  name: string;
  username: string;
  iat: number;
  exp: number;
}

export const ADMIN_BOOTSTRAP_EMAIL = 'awahashifa@gmail.com';
export const USERNAME_REGEX = /^[a-z0-9_-]{3,30}$/;

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_FILE = path.resolve(DATA_DIR, 'store.json');

const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export const DEFAULT_CATEGORIES: ServerCategoryRecord[] = [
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

let writeQueue: Promise<unknown> = Promise.resolve();

function ensureStoreFile(): PersistedStore {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(STORE_FILE)) {
    const initial: PersistedStore = {
      users: [],
      expenses: [],
      categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })),
    };
    fs.writeFileSync(STORE_FILE, JSON.stringify(initial, null, 2), 'utf-8');
    return initial;
  }

  try {
    const raw = fs.readFileSync(STORE_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return {
      users: Array.isArray(parsed?.users) ? parsed.users : [],
      expenses: Array.isArray(parsed?.expenses) ? parsed.expenses : [],
      categories:
        Array.isArray(parsed?.categories) && parsed.categories.length > 0
          ? parsed.categories
          : DEFAULT_CATEGORIES.map((c) => ({ ...c })),
    };
  } catch (err) {
    console.error('Failed to read store.json, initializing fresh store:', err);
    return {
      users: [],
      expenses: [],
      categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })),
    };
  }
}

export function readStore(): PersistedStore {
  return ensureStoreFile();
}

export function mutateStore<T>(mutator: (store: PersistedStore) => T): Promise<T> {
  const next = writeQueue.then(() => {
    const store = ensureStoreFile();
    const result = mutator(store);
    const tmpFile = `${STORE_FILE}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(store, null, 2), 'utf-8');
    fs.renameSync(tmpFile, STORE_FILE);
    return result;
  });
  writeQueue = next.catch(() => {});
  return next;
}

export function toPublicUser(u: ServerUserRecord): PublicUserRecord {
  return {
    id: u.id,
    name: u.name,
    username: u.username,
    email: u.email,
    role: u.role,
    createdAt: u.createdAt,
    lastLogin: u.lastLogin,
  };
}

export function hashPassword(password: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16).toString('hex');
    crypto.scrypt(password, salt, 64, (err, derivedKey) => {
      if (err) return reject(err);
      resolve(`${salt}:${derivedKey.toString('hex')}`);
    });
  });
}

export function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  return new Promise((resolve) => {
    const parts = storedHash.split(':');
    if (parts.length !== 2) return resolve(false);
    const [salt, keyHex] = parts;
    if (!salt || !keyHex) return resolve(false);

    crypto.scrypt(password, salt, 64, (err, derivedKey) => {
      if (err) return resolve(false);
      try {
        const expected = Buffer.from(keyHex, 'hex');
        if (expected.length !== derivedKey.length) return resolve(false);
        resolve(crypto.timingSafeEqual(expected, derivedKey));
      } catch {
        resolve(false);
      }
    });
  });
}

export function safeCompareSecret(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function signSessionToken(user: PublicUserRecord): string {
  const now = Date.now();
  const payload: VerifiedTokenPayload = {
    sub: user.id,
    email: user.email,
    role: user.role,
    name: user.name,
    username: user.username,
    iat: now,
    exp: now + TOKEN_TTL_MS,
  };
  const headerB64 = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payloadB64 = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const data = `${headerB64}.${payloadB64}`;
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

export function verifySessionToken(token: string): VerifiedTokenPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [headerB64, payloadB64, sigB64] = parts;
    const data = `${headerB64}.${payloadB64}`;
    const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');

    const sigBuf = Buffer.from(sigB64);
    const expectedBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      return null;
    }

    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf-8')) as VerifiedTokenPayload;
    if (!payload || typeof payload.sub !== 'string' || typeof payload.exp !== 'number') {
      return null;
    }
    if (Date.now() > payload.exp) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export function buildUniqueUsername(email: string, existingUsers: ServerUserRecord[]): string {
  const local = (email.split('@')[0] || 'user').toLowerCase().replace(/[^a-z0-9_-]/g, '');
  const taken = new Set(existingUsers.map((u) => u.username.toLowerCase()));
  taken.add('admin');
  taken.add('administrator');

  let base = local.length >= 3 ? local.slice(0, 22) : `user-${crypto.randomBytes(2).toString('hex')}`;
  if (!USERNAME_REGEX.test(base) || taken.has(base)) {
    base = `user-${crypto.randomBytes(3).toString('hex')}`;
  }

  if (!taken.has(base)) return base;

  for (let i = 0; i < 10; i++) {
    const candidate = `${base.slice(0, 22)}-${crypto.randomBytes(2).toString('hex')}`;
    if (!taken.has(candidate)) return candidate;
  }
  return `u-${Date.now().toString(36)}`;
}

export function sanitizeDateString(raw: unknown): string {
  if (typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) {
    return raw.trim();
  }
  return new Date().toISOString().split('T')[0];
}

export function clampAmount(raw: unknown): number {
  const parsed = typeof raw === 'number' ? Math.round(raw) : parseInt(String(raw ?? '0'), 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return 1;
  return Math.min(1_000_000_000_000, parsed);
}
