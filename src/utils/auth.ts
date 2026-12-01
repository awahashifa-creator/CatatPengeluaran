import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  reauthenticateWithCredential,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
  updateProfile,
  User as FirebaseUser,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  serverTimestamp,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  ADMIN_BOOTSTRAP_EMAIL,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import { User, UserRole } from '../types';
import { USERNAME_REGEX } from './firestoreService';

const LEGACY_CURRENT_USER_KEY = 'catat_pengeluaran_current_user_v1';
const LEGACY_USERS_KEY = 'catat_pengeluaran_users_v1';
const PENDING_PROFILE_PREFIX = 'catat_pending_profile_';

// Track active auth actions so onAuthStateChanged does not race with login/register/admin role checks
let activeAuthOperations = 0;

export function isAuthOperationInProgress(): boolean {
  return activeAuthOperations > 0;
}

export interface AuthActionResult {
  success: boolean;
  user?: User;
  error?: string;
  needsEmailVerification?: boolean;
  needsUsernameSetup?: boolean;
  email?: string;
  suggestedUsername?: string;
  suggestedName?: string;
}

interface PendingProfilePayload {
  name: string;
  username: string;
  role: UserRole;
}

export function isCustomSessionActive(): boolean {
  return false;
}

export function getCustomSessionUser(): User | null {
  return null;
}

export async function getActiveAuthHeader(): Promise<Record<string, string>> {
  const fbUser = auth.currentUser;
  if (fbUser) {
    const idToken = await fbUser.getIdToken();
    return { Authorization: `Bearer ${idToken}` };
  }
  return {};
}

function toIsoString(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string' && val.trim()) {
    return val;
  }
  return new Date().toISOString();
}

export function clearLegacyAuthStorage(): void {
  try {
    localStorage.removeItem(LEGACY_CURRENT_USER_KEY);
    localStorage.removeItem(LEGACY_USERS_KEY);
    sessionStorage.removeItem('catat_pengeluaran_session_user_v1');
  } catch {
    // Ignore storage errors
  }
}

function savePendingProfile(uid: string, payload: PendingProfilePayload): void {
  try {
    localStorage.setItem(`${PENDING_PROFILE_PREFIX}${uid}`, JSON.stringify(payload));
  } catch {
    // Ignore storage errors
  }
}

function loadPendingProfile(uid: string): PendingProfilePayload | null {
  try {
    const raw = localStorage.getItem(`${PENDING_PROFILE_PREFIX}${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.name === 'string' && typeof parsed.username === 'string') {
      return {
        name: parsed.name,
        username: parsed.username,
        role: parsed.role === 'admin' ? 'admin' : 'user',
      };
    }
  } catch {
    // Ignore parse errors
  }
  return null;
}

function clearPendingProfile(uid: string): void {
  try {
    localStorage.removeItem(`${PENDING_PROFILE_PREFIX}${uid}`);
  } catch {
    // Ignore storage errors
  }
}

function mapFirebaseAuthError(err: any): string {
  const code = err?.code || '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Email atau kata sandi salah. Silakan periksa kembali.';
    case 'auth/invalid-email':
      return 'Format alamat email tidak valid.';
    case 'auth/email-already-in-use':
      return 'Alamat email ini sudah terdaftar. Silakan masuk atau gunakan Lupa Password.';
    case 'auth/weak-password':
      return 'Kata sandi terlalu lemah. Gunakan minimal 6 karakter.';
    case 'auth/too-many-requests':
      return 'Terlalu banyak percobaan login. Silakan tunggu beberapa saat lalu coba lagi.';
    case 'auth/network-request-failed':
      return 'Koneksi internet terganggu. Pastikan perangkat Anda terhubung ke internet.';
    case 'auth/requires-recent-login':
      return 'Demi keamanan, silakan keluar lalu masuk kembali sebelum mengubah kata sandi.';
    case 'auth/user-disabled':
      return 'Akun ini telah dinonaktifkan.';
    case 'auth/operation-not-allowed':
      return 'Login Email & Kata Sandi belum diaktifkan di Firebase Console (Authentication → Sign-in method → Email/Password). Aktifkan terlebih dahulu atau gunakan tombol Masuk dengan Google.';
    case 'auth/popup-closed-by-user':
      return 'Jendela login Google ditutup sebelum selesai. Silakan coba lagi.';
    case 'auth/popup-blocked':
      return 'Popup login Google diblokir oleh browser. Izinkan popup untuk situs ini lalu coba lagi.';
    case 'auth/unauthorized-domain':
      return 'Domain aplikasi ini belum didaftarkan di Authorized Domains Firebase Authentication (Authentication → Settings → Authorized domains).';
    default:
      return err?.message || 'Terjadi kesalahan autentikasi. Silakan coba lagi.';
  }
}

function deriveSuggestedUsername(fbUser: FirebaseUser): string {
  const emailLocal = (fbUser.email || '').split('@')[0] || '';
  const cleaned = emailLocal.toLowerCase().replace(/[^a-z0-9_-]/g, '');
  if (cleaned.length >= 3) {
    return cleaned.slice(0, 24);
  }
  return `user-${fbUser.uid.slice(0, 6).toLowerCase()}`;
}

async function fetchOrProvisionVerifiedProfile(
  fbUser: FirebaseUser,
  asAdmin?: boolean
): Promise<AuthActionResult> {
  const userRef = doc(db, 'users', fbUser.uid);
  let userSnap;
  try {
    userSnap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${fbUser.uid}`);
  }

  const isBootstrapAdmin =
    (fbUser.email || '').toLowerCase() === ADMIN_BOOTSTRAP_EMAIL.toLowerCase();

  if (userSnap.exists()) {
    const data = userSnap.data();
    let role: UserRole = data.role === 'admin' ? 'admin' : 'user';

    if (isBootstrapAdmin && role !== 'admin') {
      role = 'admin';
    }

    if (asAdmin === true && role !== 'admin') {
      await signOut(auth);
      return {
        success: false,
        error: 'Akun ini tidak memiliki hak akses Administrator.',
      };
    }

    if (asAdmin === false && role === 'admin') {
      await signOut(auth);
      return {
        success: false,
        error: 'Akun Administrator bersifat privat. Silakan masuk melalui menu Login Administrator.',
      };
    }

    try {
      await updateDoc(userRef, {
        lastLogin: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Non-fatal
    }

    const user: User = {
      id: fbUser.uid,
      name: typeof data.name === 'string' ? data.name : fbUser.displayName || 'Pengguna',
      email: typeof data.email === 'string' ? data.email : fbUser.email || '',
      username: typeof data.username === 'string' ? data.username : undefined,
      role,
      createdAt: toIsoString(data.createdAt),
      lastLogin: new Date().toISOString(),
    };

    clearPendingProfile(fbUser.uid);
    return { success: true, user };
  }

  const pending = loadPendingProfile(fbUser.uid);
  const resolvedName =
    pending?.name || fbUser.displayName || (isBootstrapAdmin ? 'Administrator' : 'Pengguna');
  const resolvedUsername =
    pending?.username || (isBootstrapAdmin ? 'admin' : deriveSuggestedUsername(fbUser));

  if (asAdmin === true && !isBootstrapAdmin) {
    await signOut(auth);
    return {
      success: false,
      error: 'Akun ini bukan akun Administrator resmi.',
    };
  }

  const setupRes = await completeCloudProfileSetup(fbUser, resolvedUsername, resolvedName, true);
  if (setupRes.success && setupRes.user) {
    if (asAdmin === false && setupRes.user.role === 'admin') {
      await signOut(auth);
      return {
        success: false,
        error: 'Akun Administrator bersifat privat. Silakan masuk melalui menu Login Administrator.',
      };
    }
    return setupRes;
  }

  return {
    success: false,
    needsUsernameSetup: true,
    email: fbUser.email || '',
    suggestedUsername: resolvedUsername,
    suggestedName: resolvedName,
  };
}

export async function resolveCloudSessionUser(fbUser: FirebaseUser): Promise<AuthActionResult> {
  if (!fbUser.emailVerified) {
    return {
      success: false,
      needsEmailVerification: true,
      email: fbUser.email || '',
    };
  }
  await fbUser.getIdToken(true);
  return fetchOrProvisionVerifiedProfile(fbUser);
}

export async function loginWithEmailOrHintCloud(
  identifier: string,
  password: string,
  asAdmin = false
): Promise<AuthActionResult> {
  const trimmed = identifier.trim();
  if (!trimmed || !password) {
    return {
      success: false,
      error: 'Email/username dan kata sandi wajib diisi.',
    };
  }

  const lower = trimmed.toLowerCase();
  let emailToUse = lower;

  if (asAdmin && (lower === 'admin' || lower === 'administrator')) {
    emailToUse = ADMIN_BOOTSTRAP_EMAIL.toLowerCase();
  } else if (!lower.includes('@')) {
    return {
      success: false,
      error:
        'Silakan masuk menggunakan alamat email terdaftar Anda (contoh: nama@email.com), atau gunakan tombol Masuk dengan Google.',
    };
  }

  activeAuthOperations += 1;
  try {
    const cred = await signInWithEmailAndPassword(auth, emailToUse, password);
    const fbUser = cred.user;
    await fbUser.reload();

    if (!fbUser.emailVerified) {
      return {
        success: false,
        needsEmailVerification: true,
        email: fbUser.email || emailToUse,
        error:
          'Email Anda belum diverifikasi. Silakan klik tautan verifikasi pada email Anda lalu lanjutkan.',
      };
    }

    await fbUser.getIdToken(true);
    return await fetchOrProvisionVerifiedProfile(fbUser, asAdmin);
  } catch (err: any) {
    return {
      success: false,
      error: mapFirebaseAuthError(err),
    };
  } finally {
    activeAuthOperations = Math.max(0, activeAuthOperations - 1);
  }
}

export async function loginWithGoogleCloud(asAdmin = false): Promise<AuthActionResult> {
  activeAuthOperations += 1;
  try {
    const cred = await signInWithPopup(auth, googleProvider);
    const fbUser = cred.user;
    await fbUser.reload();
    await fbUser.getIdToken(true);
    return await fetchOrProvisionVerifiedProfile(fbUser, asAdmin);
  } catch (err: any) {
    return {
      success: false,
      error: mapFirebaseAuthError(err),
    };
  } finally {
    activeAuthOperations = Math.max(0, activeAuthOperations - 1);
  }
}

export async function registerWithEmailCloud(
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

  activeAuthOperations += 1;
  try {
    const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
    const fbUser = cred.user;
    const suggestedUsername = deriveSuggestedUsername(fbUser);

    savePendingProfile(fbUser.uid, {
      name: cleanName,
      username: suggestedUsername,
      role: 'user',
    });

    try {
      await updateProfile(fbUser, { displayName: cleanName });
    } catch {
      // Non-fatal
    }

    try {
      await sendEmailVerification(fbUser);
    } catch {
      // User can resend from verify-email screen
    }

    return {
      success: false,
      needsEmailVerification: true,
      email: cleanEmail,
    };
  } catch (err: any) {
    return {
      success: false,
      error: mapFirebaseAuthError(err),
    };
  } finally {
    activeAuthOperations = Math.max(0, activeAuthOperations - 1);
  }
}

export async function checkAdminAuthConfigured(): Promise<boolean> {
  return true;
}

export async function registerAdminWithEmailCloud(
  rawName: string,
  rawIdentifier: string,
  password: string
): Promise<AuthActionResult> {
  const cleanName = (rawName || 'Administrator').trim().slice(0, 80) || 'Administrator';
  const cleanIdentifier = (rawIdentifier || 'admin').trim().toLowerCase();

  const isAllowed =
    cleanIdentifier === 'admin' ||
    cleanIdentifier === 'administrator' ||
    cleanIdentifier === ADMIN_BOOTSTRAP_EMAIL.toLowerCase();

  if (!isAllowed) {
    return {
      success: false,
      error: 'Gunakan username "admin" atau email Administrator resmi sistem.',
    };
  }
  if (password.length < 6 || password.length > 128) {
    return { success: false, error: 'Kata sandi Administrator minimal 6 karakter.' };
  }

  const adminEmail = ADMIN_BOOTSTRAP_EMAIL.toLowerCase();
  activeAuthOperations += 1;
  try {
    const cred = await createUserWithEmailAndPassword(auth, adminEmail, password);
    const fbUser = cred.user;

    savePendingProfile(fbUser.uid, {
      name: cleanName,
      username: 'admin',
      role: 'admin',
    });

    try {
      await updateProfile(fbUser, { displayName: cleanName });
    } catch {
      // Non-fatal
    }

    try {
      await sendEmailVerification(fbUser);
    } catch {
      // Admin can resend from verify-email screen
    }

    return {
      success: false,
      needsEmailVerification: true,
      email: adminEmail,
    };
  } catch (err: any) {
    return {
      success: false,
      error: mapFirebaseAuthError(err),
    };
  } finally {
    activeAuthOperations = Math.max(0, activeAuthOperations - 1);
  }
}

export async function completeCloudProfileSetup(
  fbUser: FirebaseUser,
  rawUsername: string,
  rawName: string,
  autoResolveCollision = false
): Promise<AuthActionResult> {
  const cleanName = (rawName || fbUser.displayName || 'Pengguna').trim().slice(0, 80) || 'Pengguna';
  let cleanUsername = rawUsername.trim().toLowerCase();

  if (!USERNAME_REGEX.test(cleanUsername)) {
    if (autoResolveCollision) {
      cleanUsername = deriveSuggestedUsername(fbUser);
    } else {
      return {
        success: false,
        error: 'Username harus 3–30 karakter (huruf kecil, angka, _ atau -).',
      };
    }
  }

  await fbUser.reload();
  if (!fbUser.emailVerified) {
    return {
      success: false,
      needsEmailVerification: true,
      email: fbUser.email || '',
      error: 'Email harus diverifikasi terlebih dahulu sebelum menyimpan profil.',
    };
  }
  await fbUser.getIdToken(true);

  let usernameRef = doc(db, 'usernames', cleanUsername);
  try {
    const usernameSnap = await getDoc(usernameRef);
    if (usernameSnap.exists() && usernameSnap.data()?.userId !== fbUser.uid) {
      if (autoResolveCollision) {
        cleanUsername = `${cleanUsername.slice(0, 23)}-${fbUser.uid.slice(0, 5).toLowerCase()}`;
        usernameRef = doc(db, 'usernames', cleanUsername);
      } else {
        return {
          success: false,
          error: `Username "@${cleanUsername}" sudah digunakan. Silakan pilih username lain.`,
        };
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `usernames/${cleanUsername}`);
  }

  const isBootstrapAdmin =
    (fbUser.email || '').toLowerCase() === ADMIN_BOOTSTRAP_EMAIL.toLowerCase();
  const role: UserRole = isBootstrapAdmin ? 'admin' : 'user';
  const userEmail = (fbUser.email || '').slice(0, 120);

  const batch = writeBatch(db);
  batch.set(doc(db, 'users', fbUser.uid), {
    id: fbUser.uid,
    name: cleanName,
    username: cleanUsername,
    email: userEmail,
    role,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    lastLogin: serverTimestamp(),
  });
  batch.set(usernameRef, {
    username: cleanUsername,
    userId: fbUser.uid,
    createdAt: serverTimestamp(),
  });
  if (isBootstrapAdmin) {
    batch.set(doc(db, 'admins', fbUser.uid), {
      userId: fbUser.uid,
      email: userEmail,
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error: any) {
    const msg = error?.message || '';
    if (msg.includes('Missing or insufficient permissions')) {
      return {
        success: false,
        error: 'Username sudah dipakai atau akses belum diizinkan. Coba username lain dan pastikan email sudah terverifikasi.',
      };
    }
    handleFirestoreError(error, OperationType.WRITE, `users/${fbUser.uid}`);
  }

  try {
    await updateProfile(fbUser, { displayName: cleanName });
  } catch {
    // Non-fatal
  }

  clearPendingProfile(fbUser.uid);

  const nowIso = new Date().toISOString();
  const user: User = {
    id: fbUser.uid,
    name: cleanName,
    email: userEmail,
    username: cleanUsername,
    role,
    createdAt: nowIso,
    lastLogin: nowIso,
  };

  return { success: true, user };
}

export async function reloadAndCheckVerification(): Promise<AuthActionResult> {
  const fbUser = auth.currentUser;
  if (!fbUser) {
    return {
      success: false,
      error: 'Sesi login tidak ditemukan. Silakan masuk kembali melalui form login.',
    };
  }

  try {
    await fbUser.reload();
    if (!fbUser.emailVerified) {
      return {
        success: false,
        needsEmailVerification: true,
        email: fbUser.email || '',
        error: 'Email Anda masih belum terverifikasi. Klik link verifikasi pada email lalu tekan tombol ini lagi.',
      };
    }
    await fbUser.getIdToken(true);
    return await fetchOrProvisionVerifiedProfile(fbUser);
  } catch (err: any) {
    return {
      success: false,
      error: mapFirebaseAuthError(err),
    };
  }
}

export async function resendVerificationEmailCloud(): Promise<{ success: boolean; error?: string }> {
  const fbUser = auth.currentUser;
  if (!fbUser) {
    return { success: false, error: 'Sesi login tidak ditemukan. Silakan login ulang.' };
  }
  try {
    await sendEmailVerification(fbUser);
    return { success: true };
  } catch (err: any) {
    return { success: false, error: mapFirebaseAuthError(err) };
  }
}

export async function sendPasswordResetCloud(
  identifier: string
): Promise<{ success: boolean; error?: string }> {
  const trimmed = identifier.trim();
  if (!trimmed.includes('@')) {
    return {
      success: false,
      error: 'Masukkan alamat email terdaftar Anda untuk menerima tautan reset kata sandi.',
    };
  }

  try {
    await sendPasswordResetEmail(auth, trimmed);
    return { success: true };
  } catch (err: any) {
    return { success: false, error: mapFirebaseAuthError(err) };
  }
}

export async function changeOwnPassword(
  currentPassword: string,
  newPassword: string
): Promise<{ success: boolean; error?: string }> {
  if (newPassword.length < 6) {
    return { success: false, error: 'Kata sandi baru minimal 6 karakter.' };
  }

  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.email) {
    return { success: false, error: 'Sesi login tidak valid. Silakan masuk kembali.' };
  }

  const hasPasswordProvider = fbUser.providerData.some((p) => p.providerId === 'password');
  if (!hasPasswordProvider) {
    return {
      success: false,
      error:
        'Akun Anda masuk menggunakan Google. Pengelolaan kata sandi dilakukan melalui pengaturan akun Google Anda.',
    };
  }

  try {
    const credential = EmailAuthProvider.credential(fbUser.email, currentPassword);
    await reauthenticateWithCredential(fbUser, credential);
    await updatePassword(fbUser, newPassword);
    return { success: true };
  } catch (err: any) {
    return { success: false, error: mapFirebaseAuthError(err) };
  }
}

export async function logoutCloud(): Promise<void> {
  clearLegacyAuthStorage();
  try {
    await signOut(auth);
  } catch (err) {
    console.error('Failed to sign out:', err);
  }
}
