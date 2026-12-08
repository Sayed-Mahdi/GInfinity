"use client";

/** StalkMoney original, two-tone vector illustrations for common transaction categories.
 * These are category pictograms; they intentionally do not imitate corporate logos.
 */
import type { ReactNode } from "react";

export type FinancialPictogramName =
  | "salary" | "transport" | "rideshare" | "utilities" | "groceries"
  | "dining" | "shopping" | "health" | "subscriptions" | "rent"
  | "travel" | "education" | "fuel" | "fitness" | "coffee"
  | "investments" | "transfers" | "entertainment" | "phone" | "internet"
  | "insurance" | "parking" | "gift" | "other";

/** Specific patterns before broad ones. Match category labels, not merchant text. */
const categories: { test: RegExp; icon: FinancialPictogramName }[] = [
  { test: /salary|payroll|paycheck|wages|direct.?deposit|bonus|income|earning/, icon: "salary" },
  { test: /rideshare|taxi|uber|lyft|cab/, icon: "rideshare" },
  { test: /transport|commut|subway|train|metro|bus|rail/, icon: "transport" },
  { test: /utility|utilities|electric|power|energy|water|sewer/, icon: "utilities" },
  { test: /grocer|supermarket|produce|vegetable/, icon: "groceries" },
  { test: /restaurant|dining|takeout|lunch|breakfast|dinner|food/, icon: "dining" },
  { test: /shopping|retail|purchase|mall|clothing|apparel|fashion/, icon: "shopping" },
  { test: /health|doctor|medical|hospital|dental|clinic|pharmac|prescription/, icon: "health" },
  { test: /subscription|membership|recurring|streaming/, icon: "subscriptions" },
  { test: /rent|mortgage|housing|home.?payment/, icon: "rent" },
  { test: /flight|airline|airfare|travel|vacation|hotel/, icon: "travel" },
  { test: /education|school|tuition|college|university|course|book/, icon: "education" },
  { test: /gas|fuel|petrol|charging|ev.?charg/, icon: "fuel" },
  { test: /fitness|gym|exercise|wellness/, icon: "fitness" },
  { test: /coffee|cafe|tea|snack/, icon: "coffee" },
  { test: /interest|dividend|invest|stock|broker|portfolio/, icon: "investments" },
  { test: /transfer|payment|refund|cashback|reimburse/, icon: "transfers" },
  { test: /entertainment|movie|cinema|theater|concert|music|gaming/, icon: "entertainment" },
  { test: /phone|mobile|cellular/, icon: "phone" },
  { test: /internet|broadband|wifi/, icon: "internet" },
  { test: /insurance|protection/, icon: "insurance" },
  { test: /parking|toll/, icon: "parking" },
  { test: /gift|donation|charity/, icon: "gift" },
  { test: /other|miscellaneous|misc/, icon: "other" },
];
export function resolveFinancialPictogram(category: string): FinancialPictogramName | null {
  return categories.find(({ test }) => test.test(category.toLowerCase()))?.icon ?? null;
}

const body: Record<FinancialPictogramName, ReactNode> = {
  salary: <>
    <rect x="5" y="9" width="22" height="16" rx="4" fill="currentColor" opacity=".26"/>
    <rect x="5" y="9" width="22" height="16" rx="4" stroke="currentColor" strokeWidth="1.8"/>
    <path d="M9 9V6.9C9 5.8 9.9 5 11 5h10c1.1 0 2 .8 2 1.9V9" stroke="currentColor" strokeWidth="2"/>
    <path d="M5 15c6 5 16 5 22 0" stroke="currentColor" strokeWidth="2"/>
    <circle cx="16" cy="18" r="3.2" fill="currentColor"/>
    <path d="M15 16.6h2M15 19.4h2" stroke="#071426" strokeWidth="1.2" strokeLinecap="round"/>
    <path d="m24 5 1-2 1 2 2 1-2 1-1 2-1-2-2-1z" fill="currentColor" opacity=".9"/>
  </>,
  transport: <>
    <rect x="8" y="4" width="16" height="23" rx="5" fill="currentColor" opacity=".22"/>
    <rect x="8" y="4" width="16" height="23" rx="5" stroke="currentColor" strokeWidth="2"/>
    <rect x="11" y="9" width="10" height="7" rx="1.8" fill="currentColor" opacity=".95"/>
    <path d="M11 19h10M12 27l-3 3m11-3 3 3" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"/>
    <circle cx="12" cy="22.5" r="1.7" fill="currentColor"/><circle cx="20" cy="22.5" r="1.7" fill="currentColor"/>
    <path d="M15 6h2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
  </>,
  rideshare: <>
    <path d="m6 13 3-5c.5-.8 1-1.3 2.2-1.3h9.6c1.1 0 1.7.5 2.2 1.3l3 5" stroke="currentColor" strokeWidth="2"/>
    <rect x="4" y="13" width="24" height="11" rx="3.5" fill="currentColor" opacity=".22" stroke="currentColor" strokeWidth="2"/>
    <path d="M9 13h14" stroke="currentColor" strokeWidth="1.6"/>
    <circle cx="9.5" cy="18.5" r="2" fill="currentColor"/><circle cx="22.5" cy="18.5" r="2" fill="currentColor"/>
    <path d="M8 24v3m16-3v3" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
    <path d="m15 4 2 0" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
  </>,
  utilities: <>
    <rect x="6" y="5" width="20" height="22" rx="5" fill="currentColor" opacity=".17" stroke="currentColor" strokeWidth="1.8"/>
    <path d="m18 7-8 12h6l-2 7 9-13h-6z" fill="currentColor" stroke="currentColor" strokeWidth=".7" strokeLinejoin="round"/>
    <path d="M2 10h2m24 11h2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
  </>,
  groceries: <>
    <path d="M5 15h22l-3 12H8z" fill="currentColor" opacity=".22" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round"/>
    <path d="M11 15 16 6l5 9M12 20v4m8-4v4" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round"/>
    <path d="M13 12c-3-5-2-8 1-8 3 1 3 5 2 8" fill="currentColor" opacity=".85"/>
    <circle cx="20" cy="10" r="4" fill="currentColor"/>
    <path d="M20 6c-.2-2 1-3 3-3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
  </>,
  dining: <>
    <circle cx="16" cy="17" r="10" fill="currentColor" opacity=".16" stroke="currentColor" strokeWidth="1.8"/>
    <circle cx="16" cy="17" r="5.5" stroke="currentColor" strokeWidth="1.7"/>
    <path d="M4 6v9m-2-9v5m4-5v5m-2 4v12M28 6v21m0-21c-5 0-5 8 0 9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
  </>,
  shopping: <>
    <path d="M6 11h20v16H6z" fill="currentColor" opacity=".18" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"/>
    <path d="M11 13V9a5 5 0 0 1 10 0v4" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round"/>
    <path d="m16 17 1.4 2.8 3.1.4-2.25 2.2.5 3.1-2.75-1.5-2.75 1.5.5-3.1-2.25-2.2 3.1-.4z" fill="currentColor"/>
  </>,
  health: <>
    <path d="M16 28S4 21 4 12.5a6 6 0 0 1 12-1 6 6 0 0 1 12 1C28 21 16 28 16 28z" fill="currentColor" opacity=".2" stroke="currentColor" strokeWidth="1.8"/>
    <path d="M16 12v11m-5.5-5.5h11" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round"/>
  </>,
  subscriptions: <>
    <rect x="5" y="5" width="22" height="22" rx="7" fill="currentColor" opacity=".2" stroke="currentColor" strokeWidth="1.8"/>
    <path d="M13 10.5 22 16l-9 5.5z" fill="currentColor"/>
    <path d="M8 5V3m16 2V3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
  </>,
  rent: <>
    <path d="m4 14 12-10 12 10" stroke="currentColor" strokeWidth="2.1" strokeLinejoin="round" strokeLinecap="round"/>
    <path d="M7 13v14h18V13" fill="currentColor" opacity=".14" stroke="currentColor" strokeWidth="2"/>
    <path d="M13 27v-9h6v9" stroke="currentColor" strokeWidth="2"/>
    <path d="M22 18h0" stroke="currentColor" strokeWidth="3.8" strokeLinecap="round"/>
  </>,
  travel: <>
    <path d="M5 15 27 7l-7 20-5-7-7 3 2-8z" fill="currentColor" opacity=".22" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round"/>
    <path d="M10 15 27 7 15 20" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"/>
    <path d="M4 6h3m-1-2v4M25 25h3m-1-2v4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"/>
  </>,
  education: <>
    <path d="m2 12 14-7 14 7-14 7z" fill="currentColor" opacity=".35" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"/>
    <path d="M8 16v7c5 4 11 4 16 0v-7M29 12v9" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round"/>
    <circle cx="29" cy="22.5" r="2" fill="currentColor"/>
  </>,
  fuel: <>
    <rect x="7" y="7" width="13" height="20" rx="2.5" fill="currentColor" opacity=".2" stroke="currentColor" strokeWidth="1.9"/>
    <rect x="10" y="10" width="7" height="7" rx="1" fill="currentColor"/>
    <path d="M20 12h3l3 4v7a3 3 0 0 1-6 0M4 27h19" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round"/>
  </>,
  fitness: <>
    <path d="M10 10 22 22m-12 0 12-12" stroke="currentColor" strokeWidth="1.5" opacity=".65"/>
    <rect x="4" y="12" width="5" height="9" rx="1.8" fill="currentColor"/>
    <rect x="23" y="12" width="5" height="9" rx="1.8" fill="currentColor"/>
    <path d="M9 16.5h14" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round"/>
    <path d="M2 14v5m28-5v5" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round"/>
  </>,
  coffee: <>
    <path d="M6 12h19v7a9 9 0 0 1-18 0z" fill="currentColor" opacity=".2" stroke="currentColor" strokeWidth="1.8"/>
    <path d="M25 14h2c5 0 3 9-3 8M7 27h19" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round"/>
    <path d="M12 4c-3 3 2 4 0 7m7-7c-3 3 2 4 0 7" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"/>
  </>,
  investments: <>
    <path d="M5 27V8m0 19h23" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"/>
    <path d="m8 23 6-6 5 3 9-13" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"/>
    <path d="m23 7 5 0v5" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round"/>
    <path d="M9 22h4v5H9zm9-10h4v15h-4z" fill="currentColor" opacity=".25"/>
  </>,
  transfers: <>
    <path d="M5 10h20m0 0-5-5m5 5-5 5M27 22H7m0 0 5-5m-5 5 5 5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/>
    <circle cx="16" cy="16" r="3" fill="currentColor" opacity=".8"/>
  </>,
  entertainment: <>
    <rect x="5" y="6" width="22" height="21" rx="4" fill="currentColor" opacity=".17" stroke="currentColor" strokeWidth="1.9"/>
    <path d="M5 12h22M11 6l5 6m5-6 5 6" stroke="currentColor" strokeWidth="1.7"/>
    <path d="m13 16 9 4.5-9 4.5z" fill="currentColor"/>
  </>,
  phone: <>
    <rect x="10" y="3" width="13" height="26" rx="3.5" fill="currentColor" opacity=".2" stroke="currentColor" strokeWidth="1.9"/>
    <path d="M13 7h7M15.5 25.5h2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
    <path d="m4 12 3-3m-3 3 3 3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
  </>,
  internet: <>
    <path d="M3 13a19 19 0 0 1 26 0M7 18a13 13 0 0 1 18 0M12 23a6 6 0 0 1 8 0" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"/>
    <circle cx="16" cy="27" r="2.2" fill="currentColor"/>
  </>,
  insurance: <>
    <path d="m16 3 11 4v8c0 6-4.7 10.6-11 14-6.3-3.4-11-8-11-14V7z" fill="currentColor" opacity=".16" stroke="currentColor" strokeWidth="1.9"/>
    <path d="m11 16 3 3 7-7" stroke="currentColor" strokeWidth="2.7" strokeLinecap="round" strokeLinejoin="round"/>
  </>,
  parking: <>
    <rect x="5" y="5" width="22" height="22" rx="4" fill="currentColor" opacity=".2" stroke="currentColor" strokeWidth="1.9"/>
    <path d="M12 24V9h6a5 5 0 0 1 0 10h-6" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round"/>
  </>,
  gift: <>
    <path d="M5 14h22v14H5z" fill="currentColor" opacity=".18" stroke="currentColor" strokeWidth="1.8"/>
    <path d="M3 11h26v5H3z" fill="currentColor" opacity=".48" stroke="currentColor" strokeWidth="1.5"/>
    <path d="M16 11v17" stroke="currentColor" strokeWidth="2"/>
    <path d="M16 11c-6-3-9-9-4-9 4 0 5 7 4 9zm0 0c6-3 9-9 4-9-4 0-5 7-4 9z" fill="currentColor" opacity=".26" stroke="currentColor" strokeWidth="1.7"/>
  </>,
  other: <>
    <path d="m16 3 3.6 9.4L29 16l-9.4 3.6L16 29l-3.6-9.4L3 16l9.4-3.6z" fill="currentColor" opacity=".32" stroke="currentColor" strokeWidth="1.3"/>
    <path d="m16 9 1.7 5.3L23 16l-5.3 1.7L16 23l-1.7-5.3L9 16l5.3-1.7z" fill="currentColor"/>
  </>,
};

export function FinancialPictogram({ name }: { name: FinancialPictogramName }) {
  return <svg className="financial-pictogram" viewBox="0 0 32 32" width="29" height="29" fill="none" aria-hidden="true" focusable="false">
    {body[name]}
  </svg>;
}
