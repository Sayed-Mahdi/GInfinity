import type {
  Account, AccountInput, CategoriesResponse, FinancialSummary, MonthlyResponse,
  Transaction, TransactionInput, Transfer, TransferInput,
} from "./types";

export async function request<T>(path: string, options?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      cache: "no-store",
      ...options,
      headers: {
        ...(options?.body ? { "Content-Type": "application/json" } : {}),
        ...(options?.headers || {}),
      },
    });
  } catch {
    throw new Error("Cannot connect to GInfinity. Check that FastAPI is running on port 8002.");
  }

  if (!response.ok) {
    let reason = `Request failed (${response.status})`;
    try {
      const data: unknown = await response.json();
      if (typeof data === "object" && data !== null && "detail" in data) {
        const detail = (data as { detail: unknown }).detail;
        if (typeof detail === "string") reason = detail;
        else if (Array.isArray(detail)) reason = detail.map((item) => item?.msg || "Invalid field").join("; ");
      }
    } catch { /* Non-JSON error response. */ }
    throw new Error(reason);
  }
  return response.json() as Promise<T>;
}

export const api = {
  summary: (month?: string) => request<FinancialSummary>(`/api/summary${month ? `?month=${encodeURIComponent(month)}` : ""}`),
  transactions: (month?: string) => request<Transaction[]>(`/api/transactions${month ? `?month=${encodeURIComponent(month)}` : ""}`),
  categories: (month?: string) => request<CategoriesResponse>(`/api/analytics/categories${month ? `?month=${encodeURIComponent(month)}` : ""}`),
  monthly: (year: number) => request<MonthlyResponse>(`/api/analytics/monthly?year=${year}`),
  accounts: () => request<Account[]>("/api/accounts"),
  transfers: () => request<Transfer[]>("/api/transfers"),
  createTransaction: (data: TransactionInput) => request<Transaction>("/api/transactions", { method: "POST", body: JSON.stringify(data) }),
  updateTransaction: (id: number, data: TransactionInput) => request<Transaction>(`/api/transactions/${id}`, { method: "PUT", body: JSON.stringify(data) }),
  deleteTransaction: (id: number) => request<{ message: string }>(`/api/transactions/${id}`, { method: "DELETE" }),
  createAccount: (data: AccountInput) => request<Account>("/api/accounts", { method: "POST", body: JSON.stringify(data) }),
  createTransfer: (data: TransferInput) => request<Transfer>("/api/transfers", { method: "POST", body: JSON.stringify(data) }),
};
