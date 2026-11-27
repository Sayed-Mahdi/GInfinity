export type TransactionKind = "income" | "expense";
export type AccountType = "checking" | "savings" | "cash";

export interface FinancialSummary {
  month: string;
  total_income: string;
  total_expenses: string;
  net_cash_flow: string;
}
export interface Transaction {
  id: number;
  /** "refund" only comes from linked banks: money back from a merchant, which reduces spending. */
  kind: TransactionKind | "refund";
  amount: string;
  category: string;
  description: string | null;
  transaction_date: string;
  account_id: number | null;
  created_at: string;
  /** Where the entry came from. "bank" entries are read-only copies of linked-bank transactions. */
  source?: "manual" | "import" | "receipt" | "bank";
  plaid_transaction_id?: number | null;
  plaid_account_id?: number | null;
}
export interface TransactionInput {
  kind: TransactionKind;
  amount: string;
  category: string;
  description: string | null;
  transaction_date: string;
  account_id: number | null;
}
export interface Account {
  id: number;
  name: string;
  account_type: AccountType;
  currency: "USD";
  opening_balance: string;
  has_activity: boolean;
  /** Archived accounts keep history but are read-only and excluded from tracked totals. */
  archived?: boolean;
  balance: string;
  created_at: string;
}
export interface AccountInput {
  name: string;
  account_type: AccountType;
  currency: "USD";
  opening_balance: string;
}
export interface Transfer {
  id: number;
  source_account_id: number;
  destination_account_id: number;
  amount: string;
  transfer_date: string;
  description: string | null;
  created_at: string;
}
export interface TransferInput {
  source_account_id: number;
  destination_account_id: number;
  amount: string;
  transfer_date: string;
  description: string | null;
}
export interface CategoriesResponse {
  month: string;
  categories: { category: string; total: string }[];
}
export interface MonthlyResponse {
  year: number;
  months: { month: string; income: string; expenses: string }[];
}
