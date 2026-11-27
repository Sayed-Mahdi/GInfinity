// Local merchant artwork (public/g-merchant-v2213), shared by Overview and Transactions.
// Match only known merchant names; a category like "Food" is never treated as a brand.
// The official Uber mark is a wordmark, so its glyph contains the name itself.
export type MerchantMark = { match: RegExp; label: string; file: string; tile?: string };
export const MERCHANT_MARKS: readonly MerchantMark[] = [
  { match: /^uber(?:\s|$)/i, label: "Uber", file: "uber.svg", tile: "#07090d" },
  { match: /^united(?: airlines)?(?:\s|$)/i, label: "United Airlines", file: "unitedairlines.svg" },
  { match: /^starbucks(?:\s|$)/i, label: "Starbucks", file: "starbucks.svg" },
  { match: /^mcdonald[’']?s(?:\s|$)/i, label: "McDonald's", file: "mcdonalds.svg" },
  { match: /^apple(?:\s|$|\.com)/i, label: "Apple", file: "apple.svg" },
];
export const merchantMark = (text: string) => MERCHANT_MARKS.find(m => m.match.test(text.trim())) || null;
