/**
 * StalkMoney V2.6 — common *visual* brand identity for Investments, Accounts,
 * Overview/Transactions, and Subscriptions. Never used for money or pricing.
 *
 * Different products can legitimately have different official identities:
 * "Chase" (retail bank) is not forcibly mapped to "JPMorgan" (JPM stock).
 */
import { resolveInvestmentBrand } from "@/lib/investment-brand-catalog";
import { resolveSubscriptionBrand } from "@/lib/subscription-brand-catalog";
import { dashboardLocalLogos } from "@/lib/dashboard-local-logos";
import { BRAND_ICON_DOMAINS, LOCAL_LOGO_SLUGS } from "@/lib/brand-logo-manifest";

export type UnifiedBrand = {
  key: string;
  label: string;
  slug: string;
  domain: string;
};

const BANKS: { label: string; slug: string; domain: string; match: RegExp }[] = [
  {label:"Chase",slug:"chase",domain:"chase.com",match:/\bchase\b|\bjpmorgan\b|\bjpmc\b/i},
  {label:"Bank of America",slug:"bankofamerica",domain:"bankofamerica.com",match:/bank\s*of\s*america|\bbofa\b/i},
  {label:"Wells Fargo",slug:"wellsfargo",domain:"wellsfargo.com",match:/wells\s*fargo/i},
  {label:"Citi",slug:"citi",domain:"citi.com",match:/\bciti(?:bank)?\b/i},
  {label:"Capital One",slug:"capitalone",domain:"capitalone.com",match:/capital\s*one/i},
  {label:"American Express",slug:"americanexpress",domain:"americanexpress.com",match:/american\s*express|\bamex\b/i},
  {label:"Discover",slug:"discover",domain:"discover.com",match:/\bdiscover\b/i},
  {label:"PayPal",slug:"paypal",domain:"paypal.com",match:/\bpaypal\b/i},
];

export function brandIdentity(label: string, slug: string, domain: string): UnifiedBrand | null {
  const canonicalSlug = slug.trim().toLowerCase();
  const canonicalDomain = domain.trim().toLowerCase();
  if (!canonicalSlug || !/^[a-z0-9-]+$/.test(canonicalSlug)) return null;
  // Only curated brand domains: no arbitrary URLs from user transaction text.
  if (canonicalDomain && !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(canonicalDomain)) return null;
  return {key: canonicalSlug, slug: canonicalSlug, label, domain: canonicalDomain};
}

export function investmentIdentity(symbol: string, name: string): UnifiedBrand | null {
  const result = resolveInvestmentBrand(symbol, name);
  return result ? brandIdentity(result.label, result.slug, result.domain) : null;
}

export function subscriptionIdentity(name: string): UnifiedBrand | null {
  const result = resolveSubscriptionBrand(name);
  return result ? brandIdentity(result.label, result.slug, result.domain) : null;
}

export function bankIdentity(name: string): UnifiedBrand | null {
  const matched = BANKS.find(bank => bank.match.test(name));
  return matched ? brandIdentity(matched.label, matched.slug, matched.domain) : null;
}

// Stable, shared order for every view: logos shipped with the app first, then the brand's site
// icon fetched by our own server (/brand-icon), then the letter tile. Users' browsers never
// contact an outside logo service, so no third party learns which services a user pays for.
// White marks are baked into public/g-logos by scripts/build_brand_logos.py.
const WHITE_MARKS = new Set([
  "apple", "openai", "anthropic", "github", "amazon", "amazonprime", "primevideo",
  "amazonkindle", "disneyplus", "tiktok", "notion", "vercel", "figma",
  "adobe", "perplexity", "linear", "obsidian", "unity", "steam", "xbox",
  "playstation", "nintendoswitch", "uber", "medium", "substack", "stripe", "blackrock",
]);
// Multicolor identities are better represented by their official site icon.
const MULTICOLOR = new Set(["microsoft", "google", "googlechrome", "mastercard", "slack"]);
export const isWhiteMark = (slug: string) => WHITE_MARKS.has(slug);

export function unifiedLogoSources(brand: UnifiedBrand): string[] {
  // Chase keeps its corrected retail-bank octagon (cache-busted on upgrade).
  const custom = brand.key === "chase" ? "/g-brand/chase.svg?v=215" :
    (dashboardLocalLogos[brand.key] || dashboardLocalLogos[brand.slug] || null);
  const shipped = LOCAL_LOGO_SLUGS.has(brand.slug) ? `/g-logos/${brand.slug}.svg` : null;
  const served = Object.hasOwn(BRAND_ICON_DOMAINS, brand.slug) ? `/brand-icon/${brand.slug}` : null;
  const rest = MULTICOLOR.has(brand.slug) ? [served, shipped] : [shipped, served];
  return [...new Set([custom, ...rest].filter((s): s is string => Boolean(s)))];
}
