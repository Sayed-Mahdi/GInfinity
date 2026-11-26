import { NextResponse } from "next/server";
export const dynamic = "force-dynamic";
export async function GET() {
  // Intentionally localhost-only. The browser and this Next.js dev server run on the same PC/WSL.
  // Never proxy or expose a local GPU inference engine to Internet users.
  if (process.env.NODE_ENV !== "development") {
    return NextResponse.json({ ready: false }, { status: 403, headers: { "Cache-Control": "no-store" } });
  }
  try {
    const r = await fetch("http://127.0.0.1:8080/v1/realtime/health", {
      signal: AbortSignal.timeout(1300), cache: "no-store",
    });
    const obj: unknown = r.ok ? await r.json() : null;
    const json = obj && typeof obj === "object" ? obj as Record<string, unknown> : {};
    return NextResponse.json({ ready: json.status === "ok" && json.model_status === "ready" }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ ready: false }, { headers: { "Cache-Control": "no-store" } });
  }
}
