import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { CategoryDefinition, ExpenseItem, StoredUserAccount, User } from '../types';
import { DEFAULT_CATEGORY_DEFINITIONS } from './categories';
import { getTodayDateString } from './formatters';

export const USERNAME_REGEX = /^[a-z0-9_-]{3,30}$/;
export const VALID_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

function toIsoString(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string' && val.trim()) {
    return val;
  }
  return new Date().toISOString();
}

export function sanitizeId(raw: string, prefix = 'exp'): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 100);
  if (VALID_ID_REGEX.test(cleaned)) return cleaned;
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function sanitizeDate(raw: unknown): string {
  if (typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) {
    return raw.trim();
  }
  return getTodayDateString();
}

export function clampExpenseAmount(raw: unknown): number {
  const parsed = typeof raw === 'number' ? Math.round(raw) : parseInt(String(raw ?? '0'), 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return 1;
  return Math.min(1_000_000_000_000, parsed);
}

export function sanitizeExpensePayload(
  raw: {
    id?: string;
    tanggal?: string;
    kategori?: string;
    keterangan?: string;
    jumlah?: number;
    rawInputSnippet?: string;
  },
  owner: User
) {
  const id = sanitizeId(
    raw.id || `exp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    'exp'
  );
  const userName = (owner.name || 'Pengguna').trim().slice(0, 80) || 'Pengguna';
  const tanggal = sanitizeDate(raw.tanggal);
  const kategori = (raw.kategori || 'Lainnya').trim().slice(0, 60) || 'Lainnya';
  const keterangan = (raw.keterangan || 'Pengeluaran').trim().slice(0, 200) || 'Pengeluaran';
  const jumlah = clampExpenseAmount(raw.jumlah);

  const payload: Record<string, unknown> = {
    id,
    userId: owner.id,
    userName,
    tanggal,
    kategori,
    keterangan,
    jumlah,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const cleanUsername = owner.username?.trim().toLowerCase();
  if (cleanUsername && USERNAME_REGEX.test(cleanUsername)) {
    payload.userUsername = cleanUsername;
  }

  const cleanSnippet = raw.rawInputSnippet?.trim().slice(0, 500);
  if (cleanSnippet) {
    payload.rawInputSnippet = cleanSnippet;
  }

  return { id, payload };
}

export function subscribeUserExpenses(
  userId: string,
  isAdmin: boolean,
  onData: (items: ExpenseItem[]) => void
): Unsubscribe {
  const path = 'expenses';
  const q = isAdmin
    ? query(collection(db, path))
    : query(collection(db, path), where('userId', '==', userId));

  return onSnapshot(
    q,
    (snapshot) => {
      const list: ExpenseItem[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: typeof data.id === 'string' ? data.id : d.id,
          tanggal: sanitizeDate(data.tanggal),
          kategori: typeof data.kategori === 'string' ? data.kategori : 'Lainnya',
          keterangan: typeof data.keterangan === 'string' ? data.keterangan : 'Pengeluaran',
          jumlah: clampExpenseAmount(data.jumlah),
          rawInputSnippet:
            typeof data.rawInputSnippet === 'string' ? data.rawInputSnippet : undefined,
          createdAt: toIsoString(data.createdAt),
          updatedAt: toIsoString(data.updatedAt),
          userId: typeof data.userId === 'string' ? data.userId : undefined,
          userName: typeof data.userName === 'string' ? data.userName : undefined,
          userUsername: typeof data.userUsername === 'string' ? data.userUsername : undefined,
        };
      });
      list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeAllUsersForAdmin(
  onData: (accounts: StoredUserAccount[]) => void
): Unsubscribe {
  const path = 'users';
  return onSnapshot(
    collection(db, path),
    (snapshot) => {
      const list: StoredUserAccount[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: typeof data.id === 'string' ? data.id : d.id,
          name: typeof data.name === 'string' ? data.name : 'Pengguna',
          username: typeof data.username === 'string' ? data.username : undefined,
          email: typeof data.email === 'string' ? data.email : '',
          role: data.role === 'admin' ? 'admin' : 'user',
          createdAt: toIsoString(data.createdAt),
          lastLogin: toIsoString(data.lastLogin),
        };
      });
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeCategories(
  onData: (categories: CategoryDefinition[]) => void
): Unsubscribe {
  const path = 'categories';
  const q = query(collection(db, path), where('isActive', '==', true));

  return onSnapshot(
    q,
    (snapshot) => {
      if (snapshot.empty) {
        onData(DEFAULT_CATEGORY_DEFINITIONS);
        return;
      }
      const list: CategoryDefinition[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: typeof data.id === 'string' ? data.id : d.id,
          name: typeof data.name === 'string' ? data.name : 'Lainnya',
          isDefault: Boolean(data.isDefault),
          isActive: data.isActive !== false,
          color: typeof data.color === 'string' ? data.color : 'emerald',
          description: typeof data.description === 'string' ? data.description : undefined,
          createdBy: typeof data.createdBy === 'string' ? data.createdBy : undefined,
          createdAt: toIsoString(data.createdAt),
        };
      });
      list.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function addExpensesBatch(
  rawItems: Array<{
    tanggal?: string;
    kategori?: string;
    keterangan?: string;
    jumlah?: number;
    rawInputSnippet?: string;
  }>,
  owner: User
): Promise<ExpenseItem[]> {
  if (rawItems.length === 0) return [];
  const batch = writeBatch(db);
  const createdItems: ExpenseItem[] = [];
  const nowIso = new Date().toISOString();

  rawItems.forEach((raw, index) => {
    const uniqueId = `exp-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 7)}`;
    const { id, payload } = sanitizeExpensePayload({ ...raw, id: uniqueId }, owner);
    batch.set(doc(db, 'expenses', id), payload);
    createdItems.push({
      id,
      tanggal: payload.tanggal as string,
      kategori: payload.kategori as string,
      keterangan: payload.keterangan as string,
      jumlah: payload.jumlah as number,
      rawInputSnippet: payload.rawInputSnippet as string | undefined,
      createdAt: nowIso,
      updatedAt: nowIso,
      userId: owner.id,
      userName: payload.userName as string,
      userUsername: payload.userUsername as string | undefined,
      userEmail: owner.email,
    });
  });

  try {
    await batch.commit();
    return createdItems;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'expenses');
  }
}

export async function updateExpenseDoc(
  expenseId: string,
  updates: {
    tanggal?: string;
    kategori?: string;
    keterangan?: string;
    jumlah?: number;
  }
): Promise<void> {
  const path = `expenses/${expenseId}`;
  const docPayload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (updates.tanggal !== undefined) {
    docPayload.tanggal = sanitizeDate(updates.tanggal);
  }
  if (updates.kategori !== undefined) {
    docPayload.kategori = updates.kategori.trim().slice(0, 60) || 'Lainnya';
  }
  if (updates.keterangan !== undefined) {
    docPayload.keterangan = updates.keterangan.trim().slice(0, 200) || 'Pengeluaran';
  }
  if (updates.jumlah !== undefined) {
    docPayload.jumlah = clampExpenseAmount(updates.jumlah);
  }

  try {
    await updateDoc(doc(db, 'expenses', expenseId), docPayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteExpenseDoc(expenseId: string): Promise<void> {
  const path = `expenses/${expenseId}`;
  try {
    await deleteDoc(doc(db, 'expenses', expenseId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function restoreDeletedExpenseDoc(item: ExpenseItem, owner: User): Promise<void> {
  const targetOwner: User = {
    ...owner,
    id: item.userId || owner.id,
    name: item.userName || owner.name,
    username: item.userUsername || owner.username,
  };
  const { id, payload } = sanitizeExpensePayload(
    {
      id: item.id,
      tanggal: item.tanggal,
      kategori: item.kategori,
      keterangan: item.keterangan,
      jumlah: item.jumlah,
      rawInputSnippet: item.rawInputSnippet,
    },
    targetOwner
  );
  try {
    await setDoc(doc(db, 'expenses', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `expenses/${id}`);
  }
}

export async function bulkDeleteExpenseDocs(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const chunkSize = 400;
  try {
    for (let i = 0; i < ids.length; i += chunkSize) {
      const chunk = ids.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      chunk.forEach((id) => batch.delete(doc(db, 'expenses', id)));
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'expenses');
  }
}

export async function restoreExpensesToCloud(
  expensesToRestore: ExpenseItem[],
  owner: User
): Promise<void> {
  if (expensesToRestore.length === 0) return;
  const chunkSize = 400;
  try {
    for (let i = 0; i < expensesToRestore.length; i += chunkSize) {
      const chunk = expensesToRestore.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      chunk.forEach((item, idx) => {
        const freshId = `exp-restore-${Date.now()}-${i + idx}-${Math.random().toString(36).slice(2, 6)}`;
        const { id, payload } = sanitizeExpensePayload(
          {
            id: freshId,
            tanggal: item.tanggal,
            kategori: item.kategori,
            keterangan: item.keterangan,
            jumlah: item.jumlah,
            rawInputSnippet: item.rawInputSnippet,
          },
          owner
        );
        batch.set(doc(db, 'expenses', id), payload);
      });
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'expenses');
  }
}

export async function adminAddCategoryDoc(
  name: string,
  adminEmail: string,
  color: string = 'emerald',
  description: string = '',
  existingCategories: CategoryDefinition[]
): Promise<{ success: boolean; message: string }> {
  const trimmedName = name.trim();
  if (!trimmedName) {
    return { success: false, message: 'Nama kategori tidak boleh kosong.' };
  }
  if (trimmedName.length > 30) {
    return { success: false, message: 'Nama kategori maksimal 30 karakter.' };
  }
  if (existingCategories.some((c) => c.name.toLowerCase() === trimmedName.toLowerCase())) {
    return { success: false, message: `Kategori "${trimmedName}" sudah ada di sistem.` };
  }

  const id = `cat-custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const cleanDesc =
    description.trim().slice(0, 200) ||
    `Kategori kustom ditambahkan oleh admin ${adminEmail}`.slice(0, 200);

  const payload = {
    id,
    name: trimmedName.slice(0, 30),
    isDefault: false,
    isActive: true,
    color: (color || 'emerald').trim().slice(0, 20),
    description: cleanDesc,
    createdBy: adminEmail.slice(0, 120),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    // Ensure default categories exist in Firestore first if Firestore categories collection was still empty
    const existingSnapshot = await getDocs(
      query(collection(db, 'categories'), where('isActive', '==', true))
    );
    const batch = writeBatch(db);
    if (existingSnapshot.empty) {
      DEFAULT_CATEGORY_DEFINITIONS.forEach((def) => {
        batch.set(doc(db, 'categories', def.id), {
          id: def.id,
          name: def.name.slice(0, 30),
          isDefault: true,
          isActive: true,
          color: (def.color || 'emerald').slice(0, 20),
          description: (def.description || '').slice(0, 200),
          createdBy: adminEmail.slice(0, 120),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
    }
    batch.set(doc(db, 'categories', id), payload);
    await batch.commit();

    return {
      success: true,
      message: `Kategori "${trimmedName}" berhasil ditambahkan dan langsung tersedia di semua perangkat!`,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `categories/${id}`);
  }
}

export async function adminDeleteCategoryDoc(
  categoryId: string,
  currentCategories: CategoryDefinition[]
): Promise<{ success: boolean; message: string }> {
  const target = currentCategories.find((c) => c.id === categoryId);
  if (!target) {
    return { success: false, message: 'Kategori tidak ditemukan.' };
  }
  if (currentCategories.length <= 1) {
    return {
      success: false,
      message: 'Tidak dapat menghapus. Minimal harus ada 1 kategori aktif di sistem.',
    };
  }

  try {
    // If deleting from unseeded defaults, materialize remaining defaults in Firestore
    const existingSnapshot = await getDocs(
      query(collection(db, 'categories'), where('isActive', '==', true))
    );
    if (existingSnapshot.empty) {
      const batch = writeBatch(db);
      currentCategories
        .filter((c) => c.id !== categoryId)
        .forEach((c) => {
          batch.set(doc(db, 'categories', c.id), {
            id: c.id,
            name: c.name.slice(0, 30),
            isDefault: c.isDefault,
            isActive: true,
            color: (c.color || 'emerald').slice(0, 20),
            description: (c.description || '').slice(0, 200),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        });
      await batch.commit();
    } else {
      await deleteDoc(doc(db, 'categories', categoryId));
    }

    return {
      success: true,
      message: `Kategori "${target.name}" berhasil dihapus dari sistem.`,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `categories/${categoryId}`);
  }
}

export async function adminResetCategoriesDocs(
  adminEmail: string
): Promise<{ success: boolean; message: string }> {
  try {
    const existingSnapshot = await getDocs(
      query(collection(db, 'categories'), where('isActive', '==', true))
    );
    const batch = writeBatch(db);
    existingSnapshot.docs.forEach((d) => {
      batch.delete(d.ref);
    });
    DEFAULT_CATEGORY_DEFINITIONS.forEach((def) => {
      batch.set(doc(db, 'categories', def.id), {
        id: def.id,
        name: def.name.slice(0, 30),
        isDefault: true,
        isActive: true,
        color: (def.color || 'emerald').slice(0, 20),
        description: (def.description || '').slice(0, 200),
        createdBy: adminEmail.slice(0, 120),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();

    return {
      success: true,
      message: 'Daftar kategori berhasil direset kembali ke kategori standar sistem.',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'categories');
  }
}

export async function adminDeleteUserAndData(
  userId: string,
  usernameHint?: string
): Promise<{ deletedExpensesCount: number }> {
  if (!VALID_ID_REGEX.test(userId)) {
    throw new Error('ID pengguna tidak valid.');
  }

  let resolvedUsername = usernameHint?.trim().toLowerCase();
  let userExists = false;
  const userRef = doc(db, 'users', userId);

  try {
    const userSnap = await getDoc(userRef);
    if (userSnap.exists()) {
      userExists = true;
      const data = userSnap.data();
      if (data.role === 'admin') {
        throw new Error('Akun Administrator tidak dapat dihapus.');
      }
      if (!resolvedUsername && typeof data.username === 'string') {
        resolvedUsername = data.username.trim().toLowerCase();
      }
    }
  } catch (error: any) {
    if (error?.message === 'Akun Administrator tidak dapat dihapus.') {
      throw error;
    }
    handleFirestoreError(error, OperationType.GET, `users/${userId}`);
  }

  let deletedExpensesCount = 0;
  try {
    const expSnap = await getDocs(
      query(collection(db, 'expenses'), where('userId', '==', userId))
    );
    deletedExpensesCount = expSnap.size;
    const chunkSize = 400;
    for (let i = 0; i < expSnap.docs.length; i += chunkSize) {
      const chunk = expSnap.docs.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      chunk.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'expenses');
  }

  try {
    let deleteUsernameRef: ReturnType<typeof doc> | null = null;
    if (resolvedUsername && USERNAME_REGEX.test(resolvedUsername)) {
      const unameRef = doc(db, 'usernames', resolvedUsername);
      const unameSnap = await getDoc(unameRef);
      if (unameSnap.exists()) {
        deleteUsernameRef = unameRef;
      }
    }

    if (userExists || deleteUsernameRef) {
      const batch = writeBatch(db);
      if (deleteUsernameRef) {
        batch.delete(deleteUsernameRef);
      }
      if (userExists) {
        batch.delete(userRef);
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${userId}`);
  }

  return { deletedExpensesCount };
}
