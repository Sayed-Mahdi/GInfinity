"use client";

/** Filled-color illustrations for StalkMoney category identities.
 * Only generic categories use these original drawings. Known brands keep real logos.
 * Paths are local public assets; no network lookups or external image API.
 */
import Image from "next/image";
import { resolveFinancialPictogram, type FinancialPictogramName } from "@/components/financial-pictograms";

const categoryArt: Record<FinancialPictogramName, string> = {
  salary: "salary", transport: "transport", rideshare: "transport",
  utilities: "utilities", groceries: "groceries", dining: "dining",
  shopping: "shopping", health: "health", subscriptions: "subscriptions",
  rent: "rent", travel: "travel", education: "education", fuel: "fuel",
  fitness: "fitness", coffee: "coffee", investments: "investments",
  transfers: "cashflow", entertainment: "entertainment", phone: "phone",
  internet: "internet", insurance: "insurance", parking: "parking",
  gift: "gift", other: "other",
};
const direct: Record<string, string> = {
  bank: "bank", accounts: "bank", "tracked balances": "bank",
  expenses: "expenses", expense: "expenses", income: "salary",
  earnings: "salary", salary: "salary", "net cash flow": "cashflow",
  cashflow: "cashflow", history: "history", transactions: "history",
  transaction: "history", goals: "goals", goal: "goals",
  water: "water", pet: "pet", beauty: "beauty", other: "other",
  groceries: "groceries", shopping: "shopping", health: "health",
};

function artwork(category: string): string {
  const name = (category || "other").toLowerCase().trim();
  if (direct[name]) return direct[name];
  const categoryPictogram = resolveFinancialPictogram(name);
  if (categoryPictogram) return categoryArt[categoryPictogram];
  // Unknown/"Other" categories are NOT assigned a fabricated merchant logo.
  return "other";
}

export function FinancialIllustration({category, size=44}: {category:string;size?:number}) {
  const name = artwork(category);
  return <Image className="financial-illustration"
    src={`/ginfinity-illustrations/v24/${name}.png`}
    width={size} height={size} alt="" aria-hidden="true"
    unoptimized draggable={false}/>;
}
