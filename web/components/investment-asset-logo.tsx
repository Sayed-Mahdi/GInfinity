"use client";

import { investmentIdentity } from "@/lib/unified-brand";
import { UnifiedBrandLogo } from "@/components/unified-brand-logo";

type Props = { symbol: string; name: string; className?: string };

/** Visual-only; never affects investment balances, prices or trades. */
export function InvestmentAssetLogo({ symbol, name, className = "" }: Props) {
  return <UnifiedBrandLogo brand={investmentIdentity(symbol, name)}
    name={name || symbol} className={className}/>;
}
