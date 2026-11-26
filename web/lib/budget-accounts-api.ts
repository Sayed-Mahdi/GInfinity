/** v0.11.4 - private budget-scoping endpoints, without replacing the main API client. */
import {api, request} from "@/lib/api";
import type {Account, AccountInput} from "@/lib/types";

export type BudgetScope = {
  selection_mode: "all" | "selected";
  selected_account_ids: number[];
  include_unassigned: boolean;
  warning_threshold: 70 | 80 | 90;
};
export const budgetAccountsApi = {
  accounts: (): Promise<Account[]> => api.accounts(),
  createManual: (body: AccountInput): Promise<Account> => api.createAccount(body),
  getSettings: (): Promise<BudgetScope> => request<BudgetScope>("/api/planning/budgets/settings"),
  saveSettings: (body: BudgetScope): Promise<BudgetScope> => request<BudgetScope>("/api/planning/budgets/settings", {method:"PUT", body:JSON.stringify(body)}),
};
