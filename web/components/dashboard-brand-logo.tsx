"use client";

import { Landmark } from "lucide-react";
import { resolveSubscriptionBrand, type BrandHint } from "@/lib/subscription-brand-catalog";
import { bankIdentity, brandIdentity } from "@/lib/unified-brand";
import { UnifiedBrandLogo } from "@/components/unified-brand-logo";

const IGNORE_MERCHANT = /^(?:subscription[s]?|shopping|utilities|transportation|health|food|dining|other|rent|income|salary|expense|payment|transfer|deposit)$/i;

/** Only recognized merchant brands, never a brand inferred from a category. */
export function recognizedMerchant(description: string): BrandHint | null {
  const cleaned = description.trim();
  if (!cleaned || IGNORE_MERCHANT.test(cleaned)) return null;
  const bank = bankIdentity(cleaned);
  if (bank) return {slug: bank.slug, domain: bank.domain, label: bank.label};
  const brand = resolveSubscriptionBrand(cleaned);
  return brand?.domain ? brand : null;
}

export function BankBrandLogo({ name }: { name: string }) {
  const brand = bankIdentity(name);
  return <UnifiedBrandLogo brand={brand} name={name} className="dashboard-brand-icon"
    fallback={brand ? undefined : <Landmark size={18}/>}/>;
}

export function MerchantBrandLogo({ merchant, slug, domain }: {
  merchant: string; slug: string; domain: string;
}) {
  return <UnifiedBrandLogo brand={brandIdentity(merchant, slug, domain)}
    name={merchant} className="dashboard-brand-icon"/>;
}
