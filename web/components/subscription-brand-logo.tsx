"use client";

import { subscriptionIdentity } from "@/lib/unified-brand";
import { UnifiedBrandLogo } from "@/components/unified-brand-logo";

type Props = { name: string; className?: string };

/** Visual-only: billing detection and financial data are unchanged. */
export function SubscriptionBrandLogo({ name, className = "" }: Props) {
  return <UnifiedBrandLogo brand={subscriptionIdentity(name)}
    name={name} className={className}
    style={{display:"inline-flex",alignItems:"center",justifyContent:"center",overflow:"hidden"}}/>;
}
