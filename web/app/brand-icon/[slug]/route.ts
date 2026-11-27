import { BRAND_ICON_DOMAINS } from "@/lib/brand-logo-manifest";

/**
 * Brand icons that don't ship in public/g-logos. The app server fetches the brand's site icon
 * once and caches it, so a user's browser never tells Google/DuckDuckGo which services they pay
 * for. Only curated catalog slugs are accepted: no URL or domain ever comes from the request.
 */
const WEEK = 60 * 60 * 24 * 7;
const MAX_BYTES = 200_000;
const cache = new Map<string, { body: ArrayBuffer; type: string } | null>();

async function fetchIcon(domain: string) {
  const sources = [
    `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`,
    `https://icons.duckduckgo.com/ip3/${encodeURIComponent(domain)}.ico`,
  ];
  for (const url of sources) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(4000), next: { revalidate: WEEK } });
      const type = res.headers.get("content-type") || "";
      if (!res.ok || !/^image\//.test(type)) continue;
      const body = await res.arrayBuffer();
      if (body.byteLength > 0 && body.byteLength <= MAX_BYTES) return { body, type };
    } catch { /* try the next source */ }
  }
  return null;
}

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const domain = Object.hasOwn(BRAND_ICON_DOMAINS, slug) ? BRAND_ICON_DOMAINS[slug] : undefined;
  if (!domain) return new Response(null, { status: 404, headers: { "Cache-Control": "public, max-age=86400" } });
  let icon = cache.get(slug);
  if (icon === undefined) {
    icon = await fetchIcon(domain);
    if (cache.size > 600) cache.clear();
    if (icon) cache.set(slug, icon);      // failures are retried later, not remembered
  }
  if (!icon) return new Response(null, { status: 404, headers: { "Cache-Control": "public, max-age=3600" } });
  return new Response(icon.body, { headers: {
    "Content-Type": icon.type, "Cache-Control": `public, max-age=${WEEK}`, "X-Content-Type-Options": "nosniff",
  } });
}
