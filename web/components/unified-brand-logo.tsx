"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { type UnifiedBrand, unifiedLogoSources } from "@/lib/unified-brand";

/** Shared renderer: the *same* brand uses identical asset candidates in every view. */
export function UnifiedBrandLogo({ brand, name, className = "", fallback, style }: {
  brand: UnifiedBrand | null;
  name: string;
  className?: string;
  fallback?: ReactNode;
  style?: CSSProperties;
}) {
  const [failed, setFailed] = useState(0);
  const identity = brand ? `${brand.key}|${brand.domain}` : "unknown";
  useEffect(() => setFailed(0), [identity]);
  const sources = brand ? unifiedLogoSources(brand) : [];
  const src = sources[failed];
  const monogram = (name.trim().match(/[A-Za-z0-9]/)?.[0] || "?").toUpperCase();
  return <span className={className} style={style} role="img"
    aria-label={brand ? `${brand.label} logo` : `${name} logo unavailable`}
    title={brand ? `${brand.label} logo` : `${name} · unrecognized brand`}>
    {src ? <img key={src} src={src} alt="" aria-hidden="true" loading="lazy"
      decoding="async" referrerPolicy="no-referrer"
      style={{display:"block",width:"78%",height:"78%",objectFit:"contain"}}
      onError={() => setFailed(n => Math.min(n + 1, sources.length))}/>
      : fallback ?? <strong aria-hidden="true">{monogram}</strong>}
  </span>;
}
