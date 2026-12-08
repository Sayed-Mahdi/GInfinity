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



export interface ReceiptLineItem {
  name: string;
  quantity: string | null;
  price: string | null;
}

export interface SmartReceiptPreviewFields {
  merchant: string; purchase_date: string; total: string; tax: string; category: string;
  items: ReceiptLineItem[];
}
export interface ReceiptPreview {
  sha256: string; already_saved: boolean; suggestions: SmartReceiptPreviewFields;
  extraction_notice: string; has_text: boolean; notice: string; warnings?: string[];
}
export interface ReceiptRescan { suggestions: SmartReceiptPreviewFields; warnings: string[]; extraction_notice: string; }
export interface SpendingInsights {
  month: string; previous_month: string; expense_total: string; previous_expense_total: string;
  change: string; data_status: 'both_months' | 'current_only' | 'previous_only' | 'no_data';
  top_category: {name:string; amount:string} | null;
  largest_expense: {amount:string; description:string; date:string} | null;
  category_increases: {category:string; increase:string; current:string; previous:string}[]; note:string;
}

export interface ReceiptMatch { id: number; date: string; description: string; amount: string; category: string; }
export interface SavedReceipt {
  id: number; merchant: string; purchase_date: string; total: string;
  tax: string | null; category: string; note: string | null;
  transaction_id: number | null; created_at: string; items: ReceiptLineItem[]; has_file?: boolean;
}


export type SplitMethod = 'equal' | 'custom' | 'percentage';
export interface SplitGroupSummary { id:number; name:string; created_at:string; }
export interface SplitMember { id:number; name:string; is_self:boolean; is_linked?:boolean; balance:string; }
export interface SplitShare { member_id:number; amount:string; }
export interface SplitExpense {
  id:number; title:string; amount:string; spent_on:string; paid_by_id:number;
  receipt_id:number|null; method:SplitMethod; shares:SplitShare[];
  revision?:number; edited_at?:string|null; edited_by?:string|null;
  has_group_receipt?:boolean; receipt_filename?:string|null;
  receipt_uploaded_by?:string|null; receipt_uploaded_at?:string|null;
}
export interface SplitSettlement {
  id:number; from_member_id:number; to_member_id:number; amount:string; settled_on:string; note:string|null;
}
export interface SplitSuggestion { from_member_id:number; to_member_id:number; amount:string; }
export interface SplitActivity { id:number; actor:string; action:string; summary:string; expense_id:number|null; at:string;
  before?:Record<string,unknown>|null; after?:Record<string,unknown>|null; }
export interface SplitGroup extends SplitGroupSummary {
  is_owner?:boolean; activity?:SplitActivity[];
  unread_count?:number;
  notifications?:{id:number;actor:string;action:string;summary:string;at:string}[];
  members:SplitMember[]; expenses:SplitExpense[]; settlements:SplitSettlement[];
  suggestions:SplitSuggestion[]; total_expenses:string;
}
export interface SplitExpenseInput {
  title:string; amount:string; spent_on:string; paid_by_id:number;
  method:SplitMethod; shares:{member_id:number; value:string}[]; receipt_id:number|null; remove_receipt?:boolean;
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
  if (!token) throw new Error('Please sign in to StalkMoney.');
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
    throw new Error('Cannot connect to StalkMoney. Check FastAPI on port 8003 and Next.js on port 3001.');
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

export async function fetchSmartReceiptFile(id: number): Promise<Blob> {
  if (!getSessionToken) throw new Error("Authentication is still initializing.");
  const token = await getSessionToken();
  if (!token) throw new Error("Please sign in to StalkMoney.");

  const response = await fetch(`/api/receipts/${id}/file`, {
    cache: "no-store",
    credentials: "same-origin",
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!response.ok) {
    let message = `Unable to open receipt (${response.status}).`;
    try {
      const result = await response.json();
      if (typeof result.detail === "string") message = result.detail;
    } catch { /* Keep default message. */ }
    throw new Error(message);
  }
  return response.blob();
}

export async function fetchGroupSplitReceipt(groupId:number, expenseId:number):Promise<Blob> {
  if (!getSessionToken) throw new Error('StalkMoney authentication is still initializing.');
  const token = await getSessionToken();
  if (!token) throw new Error('Please sign in to StalkMoney.');
  const response = await fetch(`/api/split/groups/${groupId}/expenses/${expenseId}/receipt`,{
    cache:'no-store',credentials:'same-origin',headers:{Authorization:`Bearer ${token}`}
  });
  if (!response.ok) {
    let message = `Could not open the shared receipt (${response.status}).`;
    try { const result = await response.json(); if(typeof result.detail==='string')message=result.detail; }catch{}
    throw new Error(message);
  }
  return response.blob();
}

export const api = {
  splitGroups: () => request<SplitGroupSummary[]>('/api/split/groups'),
  splitGroup: (id:number) => request<SplitGroup>(`/api/split/groups/${id}`),
  renameSplitGroup: (id:number, name:string) => request<SplitGroup>(`/api/split/groups/${id}`, {method:'PATCH',body:JSON.stringify({name})}),
  clearSplitNotifications: (id:number) => request<SplitGroup>(`/api/split/groups/${id}/notifications/clear`, {method:'POST'}),
  createSplitGroup: (body:{name:string; your_name:string; people:string[]}) => request<SplitGroup>('/api/split/groups', {method:'POST', body:JSON.stringify(body)}),
  addSplitMember: (id:number, name:string) => request<SplitGroup>(`/api/split/groups/${id}/members`, {method:'POST', body:JSON.stringify({name})}),
  addSplitExpense: (id:number, body:SplitExpenseInput) => request<SplitGroup>(`/api/split/groups/${id}/expenses`, {method:'POST', body:JSON.stringify(body)}),
  editSplitExpense: (id:number, expenseId:number, body:SplitExpenseInput & {revision:number}) => request<SplitGroup>(`/api/split/groups/${id}/expenses/${expenseId}`, {method:'PUT', body:JSON.stringify(body)}),
  uploadSplitExpense: (id:number, body:FormData) => request<SplitGroup>(`/api/split/groups/${id}/expenses/upload`,{method:'POST',body}),
  editUploadedSplitExpense: (id:number, expenseId:number, body:FormData) => request<SplitGroup>(`/api/split/groups/${id}/expenses/${expenseId}/upload`,{method:'PUT',body}),
  createSplitInvite: (id:number, memberId:number) => request<{code:string;member_name:string;expires_at:string}>(`/api/split/groups/${id}/invites`, {method:'POST',body:JSON.stringify({member_id:memberId})}),
  disconnectSplitMember: (id:number, memberId:number) => request<SplitGroup>(`/api/split/groups/${id}/members/${memberId}/disconnect`,{method:'POST'}),
  joinSplitInvite: (code:string) => request<SplitGroup>('/api/split/join', {method:'POST',body:JSON.stringify({code})}),
  removeSplitExpense: (id:number, expenseId:number) => request<SplitGroup>(`/api/split/groups/${id}/expenses/${expenseId}`, {method:'DELETE'}),
  settleSplitBalance: (id:number, body:{from_member_id:number;to_member_id:number;amount:string;settled_on:string;note?:string}) => request<SplitGroup>(`/api/split/groups/${id}/settlements`, {method:'POST', body:JSON.stringify(body)}),
  removeSplitSettlement: (id:number, settlementId:number) => request<SplitGroup>(`/api/split/groups/${id}/settlements/${settlementId}`, {method:'DELETE'}),
  removeSplitGroup: (id:number) => request<{deleted:boolean;id:number}>(`/api/split/groups/${id}`, {method:'DELETE'}),
  previewSmartReceipt: (body: FormData) => request<ReceiptPreview>('/api/receipts/preview', { method: 'POST', body }),
  smartReceiptMatches: (amount: string, purchaseDate: string) => request<ReceiptMatch[]>(`/api/receipts/matches?amount=${encodeURIComponent(amount)}&purchase_date=${encodeURIComponent(purchaseDate)}`),
  listSmartReceipts: () => request<SavedReceipt[]>('/api/receipts'),
  searchSmartReceipts: (q: string) => request<SavedReceipt[]>(`/api/receipts/search?q=${encodeURIComponent(q)}`),
  rescanSmartReceipt: (id: number) => request<ReceiptRescan>(`/api/receipts/${id}/rescan`, { method: 'POST' }),
  spendingInsights: (month?: string) => request<SpendingInsights>(`/api/g/insights${month ? `?month=${encodeURIComponent(month)}` : ''}`),
  saveSmartReceipt: (body: FormData) => request<SavedReceipt>('/api/receipts', { method: 'POST', body }),
  updateSmartReceiptItems: (id: number, items: ReceiptLineItem[]) => request<SavedReceipt>(`/api/receipts/${id}/items`, { method: 'PATCH', body: JSON.stringify({ items }) }),
  attachSmartReceiptFile: (id: number, body: FormData) => request<SavedReceipt>(`/api/receipts/${id}/file`, { method: 'PATCH', body }),
  deleteSmartReceipt: (id: number) => request<{ message: string }>(`/api/receipts/${id}`, { method: 'DELETE' }),
  me: () => request<SignedInUser>('/api/auth/me'),
  summary: (month?: string) => request<FinancialSummary>(`/api/summary${month ? `?month=${encodeURIComponent(month)}` : ''}`),
  transactions: (month?: string, limit?: number) => {
    const query = new URLSearchParams();
    if (month) query.set('month', month);
    if (limit) query.set('limit', String(limit));
    const text = query.toString();
    return request<Transaction[]>(`/api/transactions${text ? `?${text}` : ''}`);
  },
  categories: (month?: string) => request<CategoriesResponse>(`/api/analytics/categories${month ? `?month=${encodeURIComponent(month)}` : ''}`),
  monthly: (year: number) => request<MonthlyResponse>(`/api/analytics/monthly?year=${year}`),
  accounts: () => request<Account[]>('/api/accounts'),
  transfers: (limit?: number) => request<Transfer[]>(`/api/transfers${limit ? `?limit=${limit}` : ''}`),
  createTransaction: (data: TransactionInput) => request<Transaction>('/api/transactions', { method: 'POST', body: JSON.stringify(data) }),
  updateTransaction: (id: number, data: TransactionInput) => request<Transaction>(`/api/transactions/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteTransaction: (id: number) => request<{ message: string }>(`/api/transactions/${id}`, { method: 'DELETE' }),
  createAccount: (data: AccountInput) => request<Account>('/api/accounts', { method: 'POST', body: JSON.stringify(data) }),
  updateAccount: (id: number, data: Partial<Pick<AccountInput, 'name' | 'account_type' | 'opening_balance'>>) => request<Account>(`/api/accounts/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteAccount: (id: number) => request<{ message: string }>(`/api/accounts/${id}`, { method: 'DELETE' }),
  previewImport: (body: FormData) => request<ImportPreview>('/api/imports/preview', { method: 'POST', body }),
  commitImport: (body: FormData) => request<ImportResult>('/api/imports/commit', { method: 'POST', body }),
  createTransfer: (data: TransferInput) => request<Transfer>('/api/transfers', { method: 'POST', body: JSON.stringify(data) }),
};

export type VaultEntry = {
  kind: 'receipt' | 'document'; id: number; title: string; filename: string | null;
  date: string; created_at: string; updated_at: string; folder: string;
  tags: string[]; favorite: boolean; note: string | null;
  total: string | null; category: string | null; has_file: boolean; item_count: number;
};
export type VaultListing = {entries: VaultEntry[]; folders: string[]; has_more: boolean};
export type VaultEdit = {folder: string; tags: string[]; favorite: boolean; note: string | null; title?: string};

export const vaultApi = {
  list: (options: {q?: string; kind?: 'all' | 'receipt' | 'document'; folder?: string; favorites?: boolean} = {}) => {
    const query = new URLSearchParams();
    if (options.q?.trim()) query.set('q', options.q.trim());
    if (options.kind && options.kind !== 'all') query.set('kind', options.kind);
    if (options.folder) query.set('folder', options.folder);
    if (options.favorites) query.set('favorites', 'true');
    return request<VaultListing>(`/api/vault${query.size ? '?' + query.toString() : ''}`);
  },
  updateReceipt: (id: number, body: VaultEdit) => request<VaultEntry>(`/api/vault/receipts/${id}`, {method:'PATCH', body:JSON.stringify(body)}),
  updateDocument: (id: number, body: VaultEdit) => request<VaultEntry>(`/api/vault/documents/${id}`, {method:'PATCH', body:JSON.stringify(body)}),
  uploadDocument: (body: FormData) => request<VaultEntry>('/api/vault/documents', {method:'POST', body}),
  deleteDocument: (id: number) => request<{deleted: boolean; id: number}>(`/api/vault/documents/${id}`, {method:'DELETE'}),
};

export async function fetchVaultDocumentFile(id: number): Promise<Blob> {
  if (!getSessionToken) throw new Error('Authentication is still initializing.');
  const token = await getSessionToken();
  if (!token) throw new Error('Please sign in to StalkMoney.');
  const response = await fetch(`/api/vault/documents/${id}/file`, {
    cache: 'no-store', credentials: 'same-origin', headers: {Authorization: `Bearer ${token}`},
  });
  if (!response.ok) {
    let reason = `Unable to view this document (${response.status}).`;
    try { const data = await response.json(); if (typeof data.detail === 'string') reason = data.detail; } catch { /* ignore */ }
    throw new Error(reason);
  }
  return response.blob();
}

// G Suite Reimbursements v0.9.5 — private claims, separate from transactions.
export type ReimbursementWorkflow = 'draft' | 'submitted' | 'approved' | 'denied' | 'cancelled';
export type ReimbursementDirection = 'incoming' | 'outgoing';
export type ReimbursementPartyType = 'person' | 'employer' | 'insurance' | 'other';
export interface ReimbursementPayment {
  id: number; amount: string; paid_on: string; note: string | null;
}
export interface ReimbursementActivity {
  id: number; action: string; description: string; at: string;
}
export interface ReimbursementClaim {
  id: number; title: string; counterparty: string; counterparty_type: ReimbursementPartyType;
  direction: ReimbursementDirection; amount: string; paid: string; outstanding: string;
  expense_date: string; due_date: string | null; workflow: ReimbursementWorkflow;
  status: ReimbursementWorkflow | 'partial' | 'paid'; note: string | null;
  receipt_id: number | null; vault_document_id: number | null; split_expense_id: number | null;
  revision: number; created_at: string; updated_at: string;
  payments: ReimbursementPayment[]; activity: ReimbursementActivity[];
}
export interface ReimbursementInput {
  title: string; counterparty: string; counterparty_type: ReimbursementPartyType;
  direction: ReimbursementDirection; amount: string; expense_date: string;
  due_date: string | null; workflow: ReimbursementWorkflow; note: string | null;
  receipt_id: number | null; vault_document_id: number | null; split_expense_id: number | null;
}
export interface ReimbursementListing {
  claims: ReimbursementClaim[]; has_more: boolean;
  summary: {owed_to_you: string; you_owe: string; received: string; total_claims: number}; note: string;
}
export const reimbursementsApi = {
  list: () => request<ReimbursementListing>('/api/reimbursements'),
  detail: (id: number) => request<ReimbursementClaim>(`/api/reimbursements/${id}`),
  create: (body: ReimbursementInput) => request<ReimbursementClaim>('/api/reimbursements', {method:'POST',body:JSON.stringify(body)}),
  update: (id:number, body:ReimbursementInput & {revision:number}) => request<ReimbursementClaim>(`/api/reimbursements/${id}`, {method:'PUT',body:JSON.stringify(body)}),
  record: (id:number, body:{amount:string;paid_on:string;note:string|null}) => request<ReimbursementClaim>(`/api/reimbursements/${id}/payments`, {method:'POST',body:JSON.stringify(body)}),
  undo: (id:number, paymentId:number) => request<ReimbursementClaim>(`/api/reimbursements/${id}/payments/${paymentId}`, {method:'DELETE'}),
  delete: (id:number) => request<{deleted:boolean;id:number}>(`/api/reimbursements/${id}`, {method:'DELETE'}),
};

// v0.10.0 — planning records never post ledger transactions or execute trades.
export interface BudgetRow {id:number; category:string;limit_amount:string;spent:string;remaining:string;utilization:string;status:'healthy'|'warning'|'over'}
export interface BudgetListing {month:string;budgets:BudgetRow[];total_allocated:string;budgeted_spending:string;remaining:string;total_expenses:string;unbudgeted_spending:string;alerts:number;categories_used:{category:string;spent:string}[];note:string}
export interface BudgetInput {month:string;category:string;limit_amount:string}
export const budgetsApi={
  list:(month:string)=>request<BudgetListing>(`/api/planning/budgets?month=${encodeURIComponent(month)}`),
  create:(data:BudgetInput)=>request<BudgetListing>('/api/planning/budgets',{method:'POST',body:JSON.stringify(data)}),
  update:(id:number,data:Omit<BudgetInput,'month'>)=>request<BudgetListing>(`/api/planning/budgets/${id}`,{method:'PUT',body:JSON.stringify(data)}),
  remove:(id:number)=>request<BudgetListing>(`/api/planning/budgets/${id}`,{method:'DELETE'}),
};
export interface GoalRecord {id:number;title:string;target_amount:string;saved:string;remaining:string;recommended_monthly:string|null;progress:string;achieved:boolean;target_date:string|null;note:string|null;entries:{id:number;kind:'deposit'|'withdrawal';amount:string;entry_date:string;note:string|null}[]}
export interface GoalListing {goals:GoalRecord[];note:string}
export interface GoalInput {title:string;target_amount:string;target_date:string|null;note:string|null}
export const goalsApi={
  list:()=>request<GoalListing>('/api/planning/goals'),
  create:(data:GoalInput)=>request<GoalRecord>('/api/planning/goals',{method:'POST',body:JSON.stringify(data)}),
  update:(id:number,data:GoalInput)=>request<GoalRecord>(`/api/planning/goals/${id}`,{method:'PUT',body:JSON.stringify(data)}),
  entry:(id:number,data:{kind:'deposit'|'withdrawal';amount:string;entry_date:string;note:string|null})=>request<GoalRecord>(`/api/planning/goals/${id}/entries`,{method:'POST',body:JSON.stringify(data)}),
  remove:(id:number)=>request<{deleted:boolean}>(`/api/planning/goals/${id}`,{method:'DELETE'}),
};
export interface InvestmentTrade {id:number;side:'buy'|'sell';quantity:string;unit_price:string;fee:string;traded_on:string;note:string|null}
export interface InvestmentAsset {id:number;symbol:string;name:string;asset_type:'stock'|'etf'|'crypto'|'fund'|'other';quantity:string;cost_basis:string;average_cost:string|null;marked_price:string|null;marked_on:string|null;marked_value:string|null;unrealized:string|null;realized:string;trades:InvestmentTrade[]}
export interface InvestmentListing {assets:InvestmentAsset[];summary:{open_cost_basis:string;marked_value:string;unrealized_on_priced_assets:string;realized:string;unpriced_holdings:number};note:string}
export const investmentsApi={
  list:()=>request<InvestmentListing>('/api/planning/investments'),
  asset:(body:{symbol:string;name:string;asset_type:InvestmentAsset['asset_type']})=>request<InvestmentListing>('/api/planning/investments/assets',{method:'POST',body:JSON.stringify(body)}),
  trade:(id:number,body:{side:'buy'|'sell';quantity:string;unit_price:string;fee:string;traded_on:string;note:string|null})=>request<InvestmentListing>(`/api/planning/investments/assets/${id}/trades`,{method:'POST',body:JSON.stringify(body)}),
  mark:(id:number,body:{price:string;marked_on:string})=>request<InvestmentListing>(`/api/planning/investments/assets/${id}/price`,{method:'PUT',body:JSON.stringify(body)}),
  undoTrade:(id:number,tradeId:number)=>request<InvestmentListing>(`/api/planning/investments/assets/${id}/trades/${tradeId}`,{method:'DELETE'}),
  removeAsset:(id:number)=>request<InvestmentListing>(`/api/planning/investments/assets/${id}`,{method:'DELETE'}),
};

// ---- Your data (ADM-01, ADM-02): export everything, or permanently delete the account.
export type DeletionPreview = {
  email: string; confirmation_phrase: string; staff_account: boolean; note: string;
  records: Record<string, number>;
  split_groups: { group_id: number; name: string; outcome: 'transfer' | 'delete' | 'leave'; new_owner: string | null }[];
};
export type DeletionResult = { deleted: boolean; records_deleted: Record<string, number>; sign_in_deleted: boolean; message: string };

export async function downloadMyData(): Promise<{ blob: Blob; filename: string }> {
  if (!getSessionToken) throw new Error('Authentication is still initializing.');
  const token = await getSessionToken();
  if (!token) throw new Error('Please sign in to StalkMoney.');
  const response = await fetch('/api/me/export', { cache: 'no-store', credentials: 'same-origin', headers: { Authorization: `Bearer ${token}` } });
  if (!response.ok) {
    let reason = `Export failed (${response.status})`;
    try { const data = await response.json(); if (typeof data?.detail === 'string') reason = data.detail; } catch { /* not JSON */ }
    throw new Error(reason);
  }
  const match = /filename="([^"]+)"/.exec(response.headers.get('Content-Disposition') || '');
  return { blob: await response.blob(), filename: match?.[1] || 'stalkmoney-export.zip' };
}

export const privacyApi = {
  deletionPreview: () => request<DeletionPreview>('/api/me/deletion-preview'),
  deleteAccount: (confirmation: string, email: string) =>
    request<DeletionResult>('/api/me', { method: 'DELETE', body: JSON.stringify({ confirmation, email }) }),
};
