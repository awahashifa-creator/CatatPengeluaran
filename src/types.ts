export type DefaultExpenseCategory =
  | 'Makanan & Minuman'
  | 'Transportasi'
  | 'Belanja'
  | 'Tagihan & Utilitas'
  | 'Hiburan'
  | 'Kesehatan'
  | 'Pendidikan'
  | 'Lainnya';

export type ExpenseCategory = DefaultExpenseCategory | string;

export interface CategoryDefinition {
  id: string;
  name: string;
  isDefault: boolean;
  isActive?: boolean;
  color?: string; // 'purple' | 'sky' | 'emerald' | 'amber' | 'rose' | 'indigo' | 'pink' | 'teal'
  description?: string;
  createdBy?: string;
  createdAt: string;
}

export interface ExpenseItem {
  id: string;
  tanggal: string; // YYYY-MM-DD
  kategori: ExpenseCategory;
  keterangan: string;
  jumlah: number; // Integer in IDR
  rawInputSnippet?: string;
  createdAt: string;
  updatedAt?: string;
  userId?: string;
  userName?: string;
  userUsername?: string;
  userEmail?: string;
}

export interface ExtractedItemPayload {
  tanggal?: string;
  kategori: ExpenseCategory;
  keterangan: string;
  jumlah: number;
}

export interface ExtractResponse {
  success: boolean;
  items: ExtractedItemPayload[];
  rawText: string;
  error?: string;
  source?: 'gemini' | 'heuristic';
}

export type UserRole = 'admin' | 'user';

export interface User {
  id: string;
  name: string;
  email: string;
  username?: string;
  role: UserRole;
  monthlyBudget?: number;
  createdAt: string;
  lastLogin?: string;
}

export interface StoredUserAccount extends User {
  passwordHash?: string;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  title?: string;
  message: string;
  timestamp: number;
  category?: 'tambah' | 'delete' | 'general';
  action?: {
    label: string;
    onClick: () => void;
  };
}

export interface AppBackupData {
  version: string;
  exportedAt: string;
  exportedBy: {
    email: string;
    role: string;
  };
  totalExpenses: number;
  totalNominal: number;
  expenses: ExpenseItem[];
  users?: Omit<StoredUserAccount, 'passwordHash'>[];
}
