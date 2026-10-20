import type {
  Account, AccountInput, CategoriesResponse, FinancialSummary, MonthlyResponse,
  Transaction, TransactionInput, Transfer, TransferInput,
} from './types';

export interface ImportRow {
  index: number; date: string; description: string; amount: string;
  kind: "income" | "expense"; category: string; fingerprint: string;
  error: string | null; needs_review: boolean; duplicate: boolean;
}
export interface ImportPreview {
  sha256: string; account_id: number; sign: "positive_income" | "positive_expense";
  rows: ImportRow[]; eligible: number; duplicates: number; review: number;
  invalid: number; notice: string;
}
export interface ImportResult {
  imported: number; duplicate_skipped: number; account_id: number; message: string;
}

export interface SignedInUser { id: number; email: string; display_name: string }

// Clerk's getToken() is registered inside AppShell once ClerkProvider is ready.
// The backend separately validates the session JWT and chooses the user id.
let getSessionToken: (() => Promise<string | null>) | null = null;
export function setSessionTokenGetter(getter: (() => Promise<string | null>) | null) {
  getSessionToken = getter;
}

export async function request<T>(path: string, options?: RequestInit): Promise<T> {
  if (!getSessionToken) throw new Error('Clerk is still initializing. Try again in a moment.');
  const token = await getSessionToken();
  if (!token) throw new Error('Please sign in to GInfinity.');
  let response: Response;
  try {
    response = await fetch(path, {
      cache: 'no-store',
      credentials: 'same-origin',
      ...options,
      headers: {
        ...(options?.body && !(options.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
        ...((options?.method || 'GET').toUpperCase() !== 'GET' ? { 'X-GInfinity-Intent': '1' } : {}),
        ...(options?.headers || {}),
        Authorization: `Bearer ${token}`,
      },
    });
  } catch {
    throw new Error('Cannot connect to GInfinity. Check FastAPI on port 8002 and Next.js on port 3001.');
  }
  if (!response.ok) {
    let reason = `Request failed (${response.status})`;
    try {
      const data: unknown = await response.json();
      if (typeof data === 'object' && data !== null && 'detail' in data) {
        const detail = (data as { detail: unknown }).detail;
        if (typeof detail === 'string') reason = detail;
        else if (Array.isArray(detail)) reason = detail.map((item) => item?.msg || 'Invalid field').join('; ');
      }
    } catch { /* Non-JSON error. */ }
    throw new Error(reason);
  }
  return response.json() as Promise<T>;
}

export const api = {
  me: () => request<SignedInUser>('/api/auth/me'),
  summary: (month?: string) => request<FinancialSummary>(`/api/summary${month ? `?month=${encodeURIComponent(month)}` : ''}`),
  transactions: (month?: string) => request<Transaction[]>(`/api/transactions${month ? `?month=${encodeURIComponent(month)}` : ''}`),
  categories: (month?: string) => request<CategoriesResponse>(`/api/analytics/categories${month ? `?month=${encodeURIComponent(month)}` : ''}`),
  monthly: (year: number) => request<MonthlyResponse>(`/api/analytics/monthly?year=${year}`),
  accounts: () => request<Account[]>('/api/accounts'),
  transfers: () => request<Transfer[]>('/api/transfers'),
  createTransaction: (data: TransactionInput) => request<Transaction>('/api/transactions', { method: 'POST', body: JSON.stringify(data) }),
  updateTransaction: (id: number, data: TransactionInput) => request<Transaction>(`/api/transactions/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteTransaction: (id: number) => request<{ message: string }>(`/api/transactions/${id}`, { method: 'DELETE' }),
  createAccount: (data: AccountInput) => request<Account>('/api/accounts', { method: 'POST', body: JSON.stringify(data) }),
  previewImport: (body: FormData) => request<ImportPreview>('/api/imports/preview', { method: 'POST', body }),
  commitImport: (body: FormData) => request<ImportResult>('/api/imports/commit', { method: 'POST', body }),
  createTransfer: (data: TransferInput) => request<Transfer>('/api/transfers', { method: 'POST', body: JSON.stringify(data) }),
};
