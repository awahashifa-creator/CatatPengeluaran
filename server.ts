import express from 'express';
import crypto from 'crypto';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type } from '@google/genai';
import dotenv from 'dotenv';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import firebaseConfig from './firebase-applet-config.json';
import {
  ADMIN_BOOTSTRAP_EMAIL,
  buildUniqueUsername,
  clampAmount,
  DEFAULT_CATEGORIES,
  hashPassword,
  mutateStore,
  readStore,
  safeCompareSecret,
  sanitizeDateString,
  ServerCategoryRecord,
  ServerExpenseRecord,
  ServerUserRecord,
  signSessionToken,
  toPublicUser,
  UserRole,
  verifyPassword,
  verifySessionToken,
} from './server/store';

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '2mb' }));

// Initialize Firebase Admin solely for stateless ID token verification (no IAM required)
const projectId =
  firebaseConfig?.projectId && firebaseConfig.projectId !== 'remixed-project-id'
    ? firebaseConfig.projectId
    : undefined;

const firebaseAdminApp = projectId
  ? getApps().length
    ? getApp()
    : initializeApp({ projectId })
  : null;

interface AuthContext {
  id: string;
  email: string;
  name: string;
  username?: string;
  role: UserRole;
  source: 'custom' | 'firebase';
}

interface AuthenticatedRequest extends express.Request {
  authUser?: AuthContext;
}

function extractBearerToken(req: express.Request): string | null {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string') return null;
  if (!header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token || null;
}

async function resolveBearerAuth(token: string): Promise<AuthContext | null> {
  // 1. Check custom HMAC session token
  const customPayload = verifySessionToken(token);
  if (customPayload) {
    const store = readStore();
    const user = store.users.find((u) => u.id === customPayload.sub);
    if (!user) return null;
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      username: user.username,
      role: user.role,
      source: 'custom',
    };
  }

  // 2. Fallback to Firebase ID Token verification
  if (firebaseAdminApp) {
    try {
      const decoded = await getAdminAuth(firebaseAdminApp).verifyIdToken(token);
      const email = (decoded.email || '').toLowerCase();
      const isBootstrapAdmin =
        email === ADMIN_BOOTSTRAP_EMAIL.toLowerCase() && decoded.email_verified === true;
      return {
        id: decoded.uid,
        email: decoded.email || '',
        name: decoded.name || 'Pengguna',
        role: isBootstrapAdmin ? 'admin' : 'user',
        source: 'firebase',
      };
    } catch {
      return null;
    }
  }

  return null;
}

async function requireAnyAuth(
  req: AuthenticatedRequest,
  res: express.Response,
  next: express.NextFunction
) {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({
      success: false,
      error: 'Sesi login diperlukan. Silakan masuk terlebih dahulu.',
    });
    return;
  }

  const resolved = await resolveBearerAuth(token);
  if (!resolved) {
    res.status(401).json({
      success: false,
      error: 'Sesi Anda telah berakhir atau tidak valid. Silakan masuk kembali.',
    });
    return;
  }

  req.authUser = resolved;
  next();
}

async function requireAdminAuth(
  req: AuthenticatedRequest,
  res: express.Response,
  next: express.NextFunction
) {
  await requireAnyAuth(req, res, () => {
    if (req.authUser?.role !== 'admin') {
      res.status(403).json({
        success: false,
        error: 'Akses ditolak. Hanya Administrator yang diizinkan.',
      });
      return;
    }
    next();
  });
}

// Initialize GenAI client lazily
let aiClient: GoogleGenAI | null = null;
function getAIClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  if (!aiClient) {
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return aiClient;
}

// Fallback Indonesian Heuristic Parser
function parseExpensesHeuristically(
  text: string,
  referenceDate: string,
  customCategories: string[] = []
) {
  const items: Array<{
    tanggal: string;
    kategori: string;
    keterangan: string;
    jumlah: number;
  }> = [];

  const cleaned = text.replace(/(\r\n|\n|\r)/g, ', ');
  const clauses = cleaned.split(/,|\bdan\b|\bsama\b|\bterus\b|\blalu\b|;/gi);

  for (let clause of clauses) {
    clause = clause.trim();
    if (!clause) continue;

    let amount = 0;
    let matchedRaw = '';

    const slangMap: Record<string, number> = {
      goceng: 5000,
      ceban: 10000,
      noceng: 2000,
      gocap: 50000,
      cepek: 100000,
      seceng: 1000,
    };

    let foundSlang = false;
    for (const [slang, val] of Object.entries(slangMap)) {
      const slangRegex = new RegExp(`\\b${slang}\\b`, 'i');
      if (slangRegex.test(clause)) {
        amount = val;
        matchedRaw = slang;
        clause = clause.replace(slangRegex, '');
        foundSlang = true;
        break;
      }
    }

    if (!foundSlang) {
      const numMatch = clause.match(/(?:rp\.?\s*)?(\d+(?:[.,]\d+)?)\s*(rb|k|ribu|jt|juta)?\b/i);
      if (numMatch) {
        matchedRaw = numMatch[0];
        let baseNumStr = numMatch[1].replace(',', '.');
        let multiplier = 1;
        const unit = (numMatch[2] || '').toLowerCase();

        if (unit === 'rb' || unit === 'k' || unit === 'ribu') {
          multiplier = 1000;
        } else if (unit === 'jt' || unit === 'juta') {
          multiplier = 1000000;
        } else if (numMatch[1].includes('.') && numMatch[1].split('.')[1].length === 3) {
          baseNumStr = numMatch[1].replace(/\./g, '');
          multiplier = 1;
        }

        const parsed = parseFloat(baseNumStr) * multiplier;
        if (!isNaN(parsed) && parsed > 0) {
          amount = Math.round(parsed);
          clause = clause.replace(matchedRaw, '');
        }
      }
    }

    if (amount > 0) {
      let desc = clause
        .replace(/\b(tadi|beli|habis|bayar|buat|ongkos|biaya|ngopi|makan|pesan)\b/gi, '')
        .replace(/^[^\w\s]+|[^\w\s]+$/g, '')
        .replace(/\s+/g, ' ')
        .trim();

      if (!desc) {
        desc = 'Pengeluaran';
      } else {
        desc = desc.charAt(0).toUpperCase() + desc.slice(1);
      }

      const lowerClause = (clause + ' ' + desc).toLowerCase();
      let category = 'Lainnya';

      for (const customCat of customCategories) {
        const catLower = customCat.toLowerCase();
        if (lowerClause.includes(catLower)) {
          category = customCat;
          break;
        }
      }

      if (category === 'Lainnya') {
        if (
          /kopi|makan|nasi|siang|malam|pagi|ayam|sarapan|es|minum|snack|camilan|bakso|mie|martabak|gofood|grabfood|shopeefood/i.test(
            lowerClause
          )
        ) {
          category = 'Makanan & Minuman';
        } else if (
          /bensin|pertalite|pertamax|parkir|ojol|gojek|grab|maxim|taksi|tol|kereta|krl|mrt|bus|angkot/i.test(
            lowerClause
          )
        ) {
          category = 'Transportasi';
        } else if (
          /pulsa|kuota|data|listrik|token|pdam|air|wifi|indihome|iuran|kos|kost|kontrakan/i.test(
            lowerClause
          )
        ) {
          category = 'Tagihan & Utilitas';
        } else if (
          /belanja|baju|celana|sepatu|tas|skincare|supermarket|pasar|indomaret|alfamart/i.test(
            lowerClause
          )
        ) {
          category = 'Belanja';
        } else if (/nonton|bioskop|game|steam|netflix|spotify|hiburan|jalan/i.test(lowerClause)) {
          category = 'Hiburan';
        } else if (/obat|dokter|apotek|vitamin|klinik|periksa|sakit/i.test(lowerClause)) {
          category = 'Kesehatan';
        } else if (/buku|kursus|les|spp|sekolah|kuliah/i.test(lowerClause)) {
          category = 'Pendidikan';
        }
      }

      items.push({
        tanggal: referenceDate,
        kategori: category,
        keterangan: desc,
        jumlah: amount,
      });
    }
  }

  return items;
}

// Extract endpoint (authenticated via custom session or Firebase ID Token)
app.post('/api/extract-expenses', requireAnyAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { text, referenceDate, categories } = req.body;

    if (!text || typeof text !== 'string' || !text.trim()) {
      res.status(400).json({
        success: false,
        error: 'Teks pengeluaran wajib diisi.',
        items: [],
        rawText: text || '',
      });
      return;
    }

    const todayDate = referenceDate || new Date().toISOString().split('T')[0];
    const activeCategories: string[] =
      Array.isArray(categories) && categories.length > 0
        ? categories
        : [
            'Makanan & Minuman',
            'Transportasi',
            'Belanja',
            'Tagihan & Utilitas',
            'Hiburan',
            'Kesehatan',
            'Pendidikan',
            'Lainnya',
          ];

    const ai = getAIClient();

    if (ai) {
      try {
        const categoryListStr = activeCategories.map((c, idx) => `${idx + 1}. "${c}"`).join('\n');
        const prompt = `Anda adalah asisten pencatat keuangan Indonesia yang sangat ahli dalam mengenali gaya bahasa santai dan informal sehari-hari.
Tugas Anda: Ekstrak setiap item pengeluaran dari kalimat pengguna ke dalam daftar terstruktur.

Kalimat pengguna: "${text}"
Tanggal hari ini sebagai acuan: ${todayDate}

Panduan Konversi Satuan & Angka Indonesia:
- "rb" atau "k" atau "ribu" = dikalikan 1.000 (contoh: "25rb" -> 25000, "50k" -> 50000, "150 ribu" -> 150000)
- "jt" atau "juta" = dikalikan 1.000.000 (contoh: "1.5jt" -> 1500000, "2jt" -> 2000000)
- Bahasa slang/sebutan: "goceng" = 5000, "ceban" = 10000, "noceng" = 2000, "gocap" = 50000, "cepek" = 100000
- Format angka biasa: "30.000" -> 30000, "10000" -> 10000

Panduan Kategori (pilih persis satu dari kategori yang tersedia berikut):
${categoryListStr}

Keterangan:
- Buat nama keterangan singkat, jelas, dan rapi dengan huruf kapital di awal (contoh: "Kopi", "Bensin", "Makan siang").
- Hilangkan kata-kata pengantar seperti "tadi beli", "habis", "buat bayar", dll.

Tanggal:
- Default adalah "${todayDate}". Jika teks menyatakan "kemarin", sesuaikan mundur 1 hari. Jika menyatakan tanggal spesifik, gunakan format YYYY-MM-DD.`;

        const response = await ai.models.generateContent({
          model: 'gemini-3.8-flash',
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                items: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      tanggal: {
                        type: Type.STRING,
                        description: 'Format YYYY-MM-DD',
                      },
                      kategori: {
                        type: Type.STRING,
                        description: `Pilih persis satu dari: ${activeCategories.join(', ')}`,
                      },
                      keterangan: {
                        type: Type.STRING,
                        description: 'Nama pengeluaran yang rapi',
                      },
                      jumlah: {
                        type: Type.INTEGER,
                        description: 'Nominal dalam Rupiah (integer positif)',
                      },
                    },
                    required: ['tanggal', 'kategori', 'keterangan', 'jumlah'],
                  },
                },
              },
              required: ['items'],
            },
          },
        });

        const rawJson = response.text?.trim();
        if (rawJson) {
          const parsed = JSON.parse(rawJson);
          if (Array.isArray(parsed.items) && parsed.items.length > 0) {
            res.json({
              success: true,
              items: parsed.items,
              rawText: text,
              source: 'gemini',
            });
            return;
          }
        }
      } catch (geminiError) {
        console.warn('Gemini extraction error, falling back to heuristic parser:', geminiError);
      }
    }

    const fallbackItems = parseExpensesHeuristically(text, todayDate, activeCategories);
    res.json({
      success: fallbackItems.length > 0,
      items: fallbackItems,
      rawText: text,
      source: 'heuristic',
    });
  } catch (error: any) {
    console.error('Server error in /api/extract-expenses:', error);
    res.status(500).json({
      success: false,
      error: error?.message || 'Terjadi kesalahan saat mengekstrak teks.',
      items: [],
      rawText: req.body?.text || '',
    });
  }
});

// --- Custom Email & Password Authentication Routes ---

app.post('/api/auth/register', async (req, res) => {
  try {
    const rawName = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!rawName || rawName.length > 80) {
      res.status(400).json({ success: false, error: 'Nama lengkap wajib diisi (maksimal 80 karakter).' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail) || rawEmail.length > 120) {
      res.status(400).json({ success: false, error: 'Masukkan alamat email yang valid.' });
      return;
    }
    if (rawEmail === ADMIN_BOOTSTRAP_EMAIL.toLowerCase()) {
      res.status(403).json({
        success: false,
        error: 'Email tersebut khusus untuk Administrator. Silakan masuk melalui Login Administrator.',
      });
      return;
    }
    if (rawPassword.length < 6 || rawPassword.length > 128) {
      res.status(400).json({ success: false, error: 'Kata sandi harus antara 6 hingga 128 karakter.' });
      return;
    }

    const passwordHash = await hashPassword(rawPassword);

    const created = await mutateStore((store) => {
      if (store.users.some((u) => u.email.toLowerCase() === rawEmail)) {
        return { conflict: true as const };
      }

      const now = new Date().toISOString();
      const newUser: ServerUserRecord = {
        id: `srv-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
        name: rawName,
        username: buildUniqueUsername(rawEmail, store.users),
        email: rawEmail,
        role: 'user',
        passwordHash,
        createdAt: now,
        lastLogin: now,
      };
      store.users.push(newUser);
      return { conflict: false as const, user: toPublicUser(newUser) };
    });

    if (created.conflict) {
      res.status(409).json({
        success: false,
        error: 'Alamat email ini sudah terdaftar. Silakan masuk melalui Form Login.',
      });
      return;
    }

    const token = signSessionToken(created.user);
    res.status(201).json({
      success: true,
      token,
      user: created.user,
    });
  } catch (err: any) {
    console.error('Register error:', err);
    res.status(500).json({ success: false, error: 'Gagal mendaftarkan akun. Silakan coba lagi.' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const rawIdentifier =
      typeof req.body?.identifier === 'string' ? req.body.identifier.trim().toLowerCase() : '';
    const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';
    const asAdmin = Boolean(req.body?.asAdmin);

    if (!rawIdentifier || !rawPassword) {
      res.status(400).json({ success: false, error: 'Email/username dan kata sandi wajib diisi.' });
      return;
    }

    const store = readStore();

    if (asAdmin) {
      const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
      const envAdminUsername = (process.env.ADMIN_USERNAME || 'admin').trim().toLowerCase();
      const isValidAdminIdentifier =
        rawIdentifier === envAdminUsername ||
        rawIdentifier === 'admin' ||
        rawIdentifier === 'administrator' ||
        rawIdentifier === ADMIN_BOOTSTRAP_EMAIL.toLowerCase();

      if (envPasscode) {
        if (!isValidAdminIdentifier || !safeCompareSecret(rawPassword, envPasscode)) {
          res.status(401).json({ success: false, error: 'Username/email atau kata sandi Administrator salah.' });
          return;
        }

        const adminUser = await mutateStore((s) => {
          const now = new Date().toISOString();
          let existingAdmin = s.users.find((u) => u.role === 'admin');
          if (!existingAdmin) {
            existingAdmin = {
              id: 'srv-admin-1',
              name: 'Administrator',
              username: envAdminUsername || 'admin',
              email: ADMIN_BOOTSTRAP_EMAIL.toLowerCase(),
              role: 'admin',
              passwordHash: '',
              createdAt: now,
              lastLogin: now,
            };
            s.users.unshift(existingAdmin);
          } else {
            existingAdmin.lastLogin = now;
          }
          return toPublicUser(existingAdmin);
        });

        const token = signSessionToken(adminUser);
        res.json({ success: true, token, user: adminUser });
        return;
      }

      const existingAdmin = store.users.find((u) => u.role === 'admin');
      if (!existingAdmin || !existingAdmin.passwordHash) {
        res.status(404).json({
          success: false,
          needsAdminSetup: true,
          error: 'Kata sandi Administrator belum diatur. Silakan buat kata sandi Admin terlebih dahulu.',
        });
        return;
      }

      const matchesIdentifier =
        isValidAdminIdentifier ||
        existingAdmin.email.toLowerCase() === rawIdentifier ||
        existingAdmin.username.toLowerCase() === rawIdentifier;

      if (!matchesIdentifier || !(await verifyPassword(rawPassword, existingAdmin.passwordHash))) {
        res.status(401).json({ success: false, error: 'Username/email atau kata sandi Administrator salah.' });
        return;
      }

      const updatedAdmin = await mutateStore((s) => {
        const found = s.users.find((u) => u.id === existingAdmin.id)!;
        found.lastLogin = new Date().toISOString();
        return toPublicUser(found);
      });

      const token = signSessionToken(updatedAdmin);
      res.json({ success: true, token, user: updatedAdmin });
      return;
    }

    // Regular user login
    const targetUser = store.users.find(
      (u) =>
        u.email.toLowerCase() === rawIdentifier ||
        (u.username && u.username.toLowerCase() === rawIdentifier)
    );

    if (!targetUser) {
      res.status(401).json({
        success: false,
        error: 'Email atau username belum terdaftar. Silakan periksa kembali atau daftar akun baru.',
      });
      return;
    }

    if (targetUser.role === 'admin') {
      res.status(403).json({
        success: false,
        error: 'Akun Administrator bersifat privat. Silakan masuk melalui menu Login Administrator.',
      });
      return;
    }

    const passwordValid = await verifyPassword(rawPassword, targetUser.passwordHash);
    if (!passwordValid) {
      res.status(401).json({
        success: false,
        error: 'Kata sandi salah. Pastikan Anda memasukkan kata sandi yang benar.',
      });
      return;
    }

    const updatedUser = await mutateStore((s) => {
      const found = s.users.find((u) => u.id === targetUser.id)!;
      found.lastLogin = new Date().toISOString();
      return toPublicUser(found);
    });

    const token = signSessionToken(updatedUser);
    res.json({ success: true, token, user: updatedUser });
  } catch (err: any) {
    console.error('Login error:', err);
    res.status(500).json({ success: false, error: 'Gagal memproses login. Silakan coba lagi.' });
  }
});

app.get('/api/auth/admin-status', (_req, res) => {
  const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
  const store = readStore();
  const existingAdmin = store.users.find((u) => u.role === 'admin' && u.passwordHash);
  res.json({
    configured: Boolean(envPasscode || existingAdmin),
  });
});

app.post('/api/auth/admin-claim', async (req, res) => {
  try {
    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    if (envPasscode) {
      res.status(409).json({
        success: false,
        error: 'Kata sandi Administrator telah dikonfigurasi di server. Silakan masuk melalui Login Administrator.',
      });
      return;
    }

    const envAdminUsername = (process.env.ADMIN_USERNAME || 'admin').trim().toLowerCase();
    const rawName = typeof req.body?.name === 'string' ? req.body.name.trim() : 'Administrator';
    const rawIdentifier =
      typeof req.body?.identifier === 'string'
        ? req.body.identifier.trim().toLowerCase()
        : typeof req.body?.email === 'string'
        ? req.body.email.trim().toLowerCase()
        : 'admin';
    const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';

    const isAllowedAdminIdentifier =
      rawIdentifier === envAdminUsername ||
      rawIdentifier === 'admin' ||
      rawIdentifier === 'administrator' ||
      rawIdentifier === ADMIN_BOOTSTRAP_EMAIL.toLowerCase();

    if (!isAllowedAdminIdentifier) {
      res.status(403).json({
        success: false,
        error: 'Gunakan username "admin" atau email Administrator resmi sistem.',
      });
      return;
    }
    if (rawPassword.length < 6 || rawPassword.length > 128) {
      res.status(400).json({ success: false, error: 'Kata sandi Administrator minimal 6 karakter.' });
      return;
    }

    const chosenUsername =
      rawIdentifier.includes('@') ? envAdminUsername || 'admin' : rawIdentifier;

    const passwordHash = await hashPassword(rawPassword);
    const result = await mutateStore((store) => {
      const existingAdmin = store.users.find((u) => u.role === 'admin' && u.passwordHash);
      if (existingAdmin) {
        return { alreadyClaimed: true as const };
      }

      const now = new Date().toISOString();
      const adminRecord: ServerUserRecord = {
        id: 'srv-admin-1',
        name: rawName.slice(0, 80) || 'Administrator',
        username: chosenUsername,
        email: ADMIN_BOOTSTRAP_EMAIL.toLowerCase(),
        role: 'admin',
        passwordHash,
        createdAt: now,
        lastLogin: now,
      };
      store.users = store.users.filter((u) => u.role !== 'admin');
      store.users.unshift(adminRecord);
      return { alreadyClaimed: false as const, user: toPublicUser(adminRecord) };
    });

    if (result.alreadyClaimed) {
      res.status(409).json({
        success: false,
        error: 'Akun Administrator sudah diaktifkan sebelumnya. Silakan masuk melalui Login Administrator.',
      });
      return;
    }

    const token = signSessionToken(result.user);
    res.status(201).json({ success: true, token, user: result.user });
  } catch (err: any) {
    console.error('Admin claim error:', err);
    res.status(500).json({ success: false, error: 'Gagal mengaktifkan akun Administrator.' });
  }
});

app.post('/api/auth/change-password', requireAnyAuth, async (req: AuthenticatedRequest, res) => {
  try {
    if (req.authUser?.source !== 'custom') {
      res.status(400).json({
        success: false,
        error: 'Perubahan kata sandi untuk akun Google dilakukan melalui pengaturan akun Google Anda.',
      });
      return;
    }

    const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    if (!currentPassword || newPassword.length < 6 || newPassword.length > 128) {
      res.status(400).json({ success: false, error: 'Kata sandi baru minimal 6 karakter.' });
      return;
    }

    const store = readStore();
    const user = store.users.find((u) => u.id === req.authUser!.id);
    if (!user) {
      res.status(404).json({ success: false, error: 'Akun tidak ditemukan.' });
      return;
    }

    const ok = await verifyPassword(currentPassword, user.passwordHash);
    if (!ok) {
      res.status(401).json({ success: false, error: 'Kata sandi saat ini tidak cocok.' });
      return;
    }

    const newHash = await hashPassword(newPassword);
    await mutateStore((s) => {
      const target = s.users.find((u) => u.id === user.id);
      if (target) target.passwordHash = newHash;
    });

    res.json({ success: true });
  } catch (err: any) {
    console.error('Change password error:', err);
    res.status(500).json({ success: false, error: 'Gagal memperbarui kata sandi.' });
  }
});

// --- Server Expense CRUD Routes ---

app.get('/api/expenses', requireAnyAuth, (req: AuthenticatedRequest, res) => {
  const store = readStore();
  const isAdmin = req.authUser?.role === 'admin';
  const items = isAdmin
    ? store.expenses
    : store.expenses.filter((e) => e.userId === req.authUser!.id);
  const sorted = [...items].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  res.json({ success: true, items: sorted });
});

app.post('/api/expenses/batch', requireAnyAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
    if (rawItems.length === 0 || rawItems.length > 500) {
      res.status(400).json({ success: false, error: 'Daftar pengeluaran tidak valid.' });
      return;
    }

    const owner = req.authUser!;
    const nowIso = new Date().toISOString();

    const createdItems = await mutateStore((store) => {
      const list: ServerExpenseRecord[] = [];
      rawItems.forEach((raw: any, index: number) => {
        const id = `exp-${Date.now()}-${index}-${crypto.randomBytes(3).toString('hex')}`;
        const item: ServerExpenseRecord = {
          id,
          tanggal: sanitizeDateString(raw?.tanggal),
          kategori:
            (typeof raw?.kategori === 'string' ? raw.kategori.trim().slice(0, 60) : '') || 'Lainnya',
          keterangan:
            (typeof raw?.keterangan === 'string' ? raw.keterangan.trim().slice(0, 200) : '') ||
            'Pengeluaran',
          jumlah: clampAmount(raw?.jumlah),
          rawInputSnippet:
            typeof raw?.rawInputSnippet === 'string' && raw.rawInputSnippet.trim()
              ? raw.rawInputSnippet.trim().slice(0, 500)
              : undefined,
          createdAt: nowIso,
          updatedAt: nowIso,
          userId: owner.id,
          userName: owner.name.slice(0, 80),
          userUsername: owner.username,
          userEmail: owner.email,
        };
        store.expenses.unshift(item);
        list.push(item);
      });
      return list;
    });

    res.status(201).json({ success: true, items: createdItems });
  } catch (err: any) {
    console.error('Batch expense error:', err);
    res.status(500).json({ success: false, error: 'Gagal menyimpan pengeluaran.' });
  }
});

app.patch('/api/expenses/:id', requireAnyAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const expenseId = String(req.params.id || '');
    const owner = req.authUser!;

    const outcome = await mutateStore((store) => {
      const idx = store.expenses.findIndex((e) => e.id === expenseId);
      if (idx === -1) return { status: 404 as const };
      const existing = store.expenses[idx];
      if (existing.userId !== owner.id && owner.role !== 'admin') {
        return { status: 403 as const };
      }

      if (req.body?.tanggal !== undefined) {
        existing.tanggal = sanitizeDateString(req.body.tanggal);
      }
      if (typeof req.body?.kategori === 'string' && req.body.kategori.trim()) {
        existing.kategori = req.body.kategori.trim().slice(0, 60);
      }
      if (typeof req.body?.keterangan === 'string' && req.body.keterangan.trim()) {
        existing.keterangan = req.body.keterangan.trim().slice(0, 200);
      }
      if (req.body?.jumlah !== undefined) {
        existing.jumlah = clampAmount(req.body.jumlah);
      }
      existing.updatedAt = new Date().toISOString();
      return { status: 200 as const, item: existing };
    });

    if (outcome.status === 404) {
      res.status(404).json({ success: false, error: 'Catatan tidak ditemukan.' });
      return;
    }
    if (outcome.status === 403) {
      res.status(403).json({ success: false, error: 'Tidak memiliki izin mengubah catatan ini.' });
      return;
    }
    res.json({ success: true, item: outcome.item });
  } catch (err: any) {
    console.error('Update expense error:', err);
    res.status(500).json({ success: false, error: 'Gagal memperbarui catatan.' });
  }
});

app.delete('/api/expenses/:id', requireAnyAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const expenseId = String(req.params.id || '');
    const owner = req.authUser!;

    const outcome = await mutateStore((store) => {
      const idx = store.expenses.findIndex((e) => e.id === expenseId);
      if (idx === -1) return { status: 404 as const };
      if (store.expenses[idx].userId !== owner.id && owner.role !== 'admin') {
        return { status: 403 as const };
      }
      store.expenses.splice(idx, 1);
      return { status: 200 as const };
    });

    if (outcome.status === 404) {
      res.status(404).json({ success: false, error: 'Catatan tidak ditemukan.' });
      return;
    }
    if (outcome.status === 403) {
      res.status(403).json({ success: false, error: 'Tidak memiliki izin menghapus catatan ini.' });
      return;
    }
    res.json({ success: true });
  } catch (err: any) {
    console.error('Delete expense error:', err);
    res.status(500).json({ success: false, error: 'Gagal menghapus catatan.' });
  }
});

app.post('/api/expenses/bulk-delete', requireAnyAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(String) : [];
    const idSet = new Set(ids);
    const owner = req.authUser!;

    await mutateStore((store) => {
      store.expenses = store.expenses.filter((e) => {
        if (!idSet.has(e.id)) return true;
        return e.userId !== owner.id && owner.role !== 'admin';
      });
    });

    res.json({ success: true });
  } catch (err: any) {
    console.error('Bulk delete error:', err);
    res.status(500).json({ success: false, error: 'Gagal menghapus beberapa catatan.' });
  }
});

app.post('/api/expenses/restore', requireAnyAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
    if (rawItems.length === 0 || rawItems.length > 1000) {
      res.status(400).json({ success: false, error: 'Data pemulihan kosong atau terlalu besar.' });
      return;
    }

    const owner = req.authUser!;
    const nowIso = new Date().toISOString();

    const restored = await mutateStore((store) => {
      const existingIds = new Set(store.expenses.map((e) => e.id));
      const added: ServerExpenseRecord[] = [];
      rawItems.forEach((raw: any, index: number) => {
        const candidateId =
          typeof raw?.id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(raw.id) && !existingIds.has(raw.id)
            ? raw.id
            : `exp-restore-${Date.now()}-${index}-${crypto.randomBytes(3).toString('hex')}`;
        existingIds.add(candidateId);

        const record: ServerExpenseRecord = {
          id: candidateId,
          tanggal: sanitizeDateString(raw?.tanggal),
          kategori:
            (typeof raw?.kategori === 'string' ? raw.kategori.trim().slice(0, 60) : '') || 'Lainnya',
          keterangan:
            (typeof raw?.keterangan === 'string' ? raw.keterangan.trim().slice(0, 200) : '') ||
            'Pengeluaran',
          jumlah: clampAmount(raw?.jumlah),
          rawInputSnippet:
            typeof raw?.rawInputSnippet === 'string' && raw.rawInputSnippet.trim()
              ? raw.rawInputSnippet.trim().slice(0, 500)
              : undefined,
          createdAt: typeof raw?.createdAt === 'string' ? raw.createdAt : nowIso,
          updatedAt: nowIso,
          userId: owner.id,
          userName: owner.name.slice(0, 80),
          userUsername: owner.username,
          userEmail: owner.email,
        };
        store.expenses.unshift(record);
        added.push(record);
      });
      return added;
    });

    res.status(201).json({ success: true, items: restored });
  } catch (err: any) {
    console.error('Restore expenses error:', err);
    res.status(500).json({ success: false, error: 'Gagal memulihkan data pengeluaran.' });
  }
});

// --- Server Categories & Admin Routes ---

app.get('/api/categories', requireAnyAuth, (_req, res) => {
  const store = readStore();
  res.json({
    success: true,
    categories: store.categories.filter((c) => c.isActive !== false),
  });
});

app.post('/api/categories', requireAdminAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const color = typeof req.body?.color === 'string' ? req.body.color.trim().slice(0, 20) : 'emerald';
    const description =
      typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 200) : '';

    if (!name || name.length > 30) {
      res.status(400).json({ success: false, message: 'Nama kategori wajib 1–30 karakter.' });
      return;
    }

    const result = await mutateStore((store) => {
      if (store.categories.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
        return { duplicate: true as const };
      }
      const newCat: ServerCategoryRecord = {
        id: `cat-custom-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        name,
        isDefault: false,
        isActive: true,
        color: color || 'emerald',
        description: description || `Kategori ditambahkan oleh ${req.authUser!.email}`,
        createdBy: req.authUser!.email,
        createdAt: new Date().toISOString(),
      };
      store.categories.push(newCat);
      return { duplicate: false as const, categories: store.categories };
    });

    if (result.duplicate) {
      res.status(409).json({ success: false, message: `Kategori "${name}" sudah ada di sistem.` });
      return;
    }
    res.status(201).json({
      success: true,
      message: `Kategori "${name}" berhasil ditambahkan!`,
      categories: result.categories,
    });
  } catch (err: any) {
    console.error('Add category error:', err);
    res.status(500).json({ success: false, message: 'Gagal menambahkan kategori.' });
  }
});

app.delete('/api/categories/:id', requireAdminAuth, async (req, res) => {
  try {
    const catId = String(req.params.id || '');
    const result = await mutateStore((store) => {
      if (store.categories.length <= 1) {
        return { error: 'Minimal harus ada 1 kategori aktif di sistem.' };
      }
      const target = store.categories.find((c) => c.id === catId);
      if (!target) {
        return { error: 'Kategori tidak ditemukan.' };
      }
      store.categories = store.categories.filter((c) => c.id !== catId);
      return { name: target.name, categories: store.categories };
    });

    if ('error' in result) {
      res.status(400).json({ success: false, message: result.error });
      return;
    }
    res.json({
      success: true,
      message: `Kategori "${result.name}" berhasil dihapus.`,
      categories: result.categories,
    });
  } catch (err: any) {
    console.error('Delete category error:', err);
    res.status(500).json({ success: false, message: 'Gagal menghapus kategori.' });
  }
});

app.post('/api/categories/reset', requireAdminAuth, async (_req, res) => {
  try {
    const categories = await mutateStore((store) => {
      store.categories = DEFAULT_CATEGORIES.map((c) => ({ ...c }));
      return store.categories;
    });
    res.json({
      success: true,
      message: 'Daftar kategori berhasil direset ke standar sistem.',
      categories,
    });
  } catch (err: any) {
    console.error('Reset categories error:', err);
    res.status(500).json({ success: false, message: 'Gagal mereset kategori.' });
  }
});

app.get('/api/admin/overview', requireAdminAuth, (_req, res) => {
  const store = readStore();
  res.json({
    success: true,
    accounts: store.users.map(toPublicUser),
    expenses: store.expenses,
    categories: store.categories.filter((c) => c.isActive !== false),
  });
});

app.post('/api/admin/reset-user-password', requireAdminAuth, async (req, res) => {
  try {
    const userId = typeof req.body?.userId === 'string' ? req.body.userId : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    if (!userId || newPassword.length < 6 || newPassword.length > 128) {
      res.status(400).json({ success: false, error: 'Kata sandi baru minimal 6 karakter.' });
      return;
    }

    const newHash = await hashPassword(newPassword);
    const updated = await mutateStore((store) => {
      const target = store.users.find((u) => u.id === userId);
      if (!target) return null;
      if (target.role === 'admin') return 'admin-blocked' as const;
      target.passwordHash = newHash;
      return toPublicUser(target);
    });

    if (!updated) {
      res.status(404).json({ success: false, error: 'Akun pengguna tidak ditemukan di server.' });
      return;
    }
    if (updated === 'admin-blocked') {
      res.status(403).json({ success: false, error: 'Tidak dapat mereset kata sandi Administrator di sini.' });
      return;
    }
    res.json({ success: true, user: updated });
  } catch (err: any) {
    console.error('Admin reset password error:', err);
    res.status(500).json({ success: false, error: 'Gagal mereset kata sandi pengguna.' });
  }
});

app.delete('/api/admin/users/:userId', requireAdminAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = String(req.params.userId || '').trim();
    if (!userId || !/^[a-zA-Z0-9_-]{1,128}$/.test(userId)) {
      res.status(400).json({ success: false, error: 'ID pengguna tidak valid.' });
      return;
    }

    if (req.authUser?.id === userId) {
      res.status(403).json({
        success: false,
        error: 'Tidak dapat menghapus akun Administrator yang sedang aktif.',
      });
      return;
    }

    const result = await mutateStore((store) => {
      const targetIdx = store.users.findIndex((u) => u.id === userId);
      const target = targetIdx !== -1 ? store.users[targetIdx] : null;

      if (target && target.role === 'admin') {
        return { status: 403 as const };
      }

      const targetEmail = target?.email?.toLowerCase();
      const beforeExpensesCount = store.expenses.length;
      store.expenses = store.expenses.filter((e) => {
        if (e.userId === userId) return false;
        if (targetEmail && e.userEmail && e.userEmail.toLowerCase() === targetEmail) return false;
        return true;
      });
      const deletedExpensesCount = beforeExpensesCount - store.expenses.length;

      if (!target && deletedExpensesCount === 0) {
        return { status: 404 as const };
      }

      if (targetIdx !== -1) {
        store.users.splice(targetIdx, 1);
      }

      return {
        status: 200 as const,
        deletedUserId: userId,
        deletedUserName: target?.name || 'Pengguna',
        deletedExpensesCount,
        accounts: store.users.map(toPublicUser),
        expenses: store.expenses,
      };
    });

    if (result.status === 403) {
      res.status(403).json({ success: false, error: 'Akun Administrator tidak dapat dihapus.' });
      return;
    }
    if (result.status === 404) {
      res.status(404).json({ success: false, error: 'Akun pengguna tidak ditemukan.' });
      return;
    }

    res.json({
      success: true,
      deletedUserId: result.deletedUserId,
      deletedUserName: result.deletedUserName,
      deletedExpensesCount: result.deletedExpensesCount,
      accounts: result.accounts,
      expenses: result.expenses,
    });
  } catch (err: any) {
    console.error('Admin delete user error:', err);
    res.status(500).json({ success: false, error: 'Gagal menghapus akun pengguna.' });
  }
});

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    hasGeminiKey: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
    timestamp: new Date().toISOString(),
  });
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
