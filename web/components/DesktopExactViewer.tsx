"use client";

/* StalkMoney V2.28: opt-in exact desktop composition on a phone.
   A same-origin, desktop-width iframe preserves the ORIGINAL React page,
   desktop breakpoints, routing and interaction handlers. The iframe is
   uniformly scaled; it does not duplicate financial components or data. */
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Monitor, Minus, Plus, Smartphone, Columns2 } from "lucide-react";

export const GINFINITY_EXACT_FRAME_NAME = "ginfinity-v228-exact-frame";
const DESKTOP_WIDTH = 1440;
const INITIAL_DESKTOP_HEIGHT = 960;
const ZOOM_STORAGE_KEY = "ginfinity-v228-exact-zoom";

type View = "exact" | "desktop" | "mobile";

export function DesktopExactViewer({ onExit }: { onExit: (view: "desktop" | "mobile", path?: string) => void }) {
  const pathname = usePathname() || "/";
  const router = useRouter();
  const frameRef = useRef<HTMLIFrameElement>(null);
  const latestPathRef = useRef(pathname);
  const [width, setWidth] = useState(390);
  const [frameHeight, setFrameHeight] = useState(INITIAL_DESKTOP_HEIGHT);
  const [zoom, setZoom] = useState(1);
  const [frameLoaded, setFrameLoaded] = useState(false);
  const [frameError, setFrameError] = useState(false);

  useEffect(() => {
    const updateWidth = () => setWidth(Math.max(280, document.documentElement.clientWidth || window.innerWidth));
    updateWidth();
    window.addEventListener("resize", updateWidth, { passive: true });
    return () => window.removeEventListener("resize", updateWidth);
  }, []);

  useEffect(() => {
    const value = Number(window.localStorage.getItem(ZOOM_STORAGE_KEY));
    if (Number.isFinite(value) && value >= 1 && value <= 3) setZoom(value);
  }, []);

  useEffect(() => {
    function receive(event: MessageEvent) {
      if (event.origin !== window.location.origin || event.source !== frameRef.current?.contentWindow) return;
      if (!event.data || event.data.type !== "GINFINITY_V228_FRAME") return;
      if (event.data.kind === "size") {
        const value = Number(event.data.height);
        if (Number.isFinite(value) && value >= 300 && value < 40000) {
          setFrameHeight(old => Math.abs(old - value) >= 8 ? Math.max(INITIAL_DESKTOP_HEIGHT, Math.ceil(value)) : old);
          setFrameLoaded(true);
          setFrameError(false);
        }
      }
      if (event.data.kind === "route" && typeof event.data.pathname === "string") {
        const route = event.data.pathname;
        // Only internal paths can become a switch destination.
        if (route.startsWith("/") && !route.startsWith("//") && !route.startsWith("/staff") && !route.startsWith("/admin") && !route.startsWith("/developer")) {
          latestPathRef.current = route;
        }
      }
    }
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, []);

  const setZoomAndSave = useCallback((next: number) => {
    const value = Math.max(1, Math.min(3, Math.round(next * 4) / 4));
    setZoom(value);
    window.localStorage.setItem(ZOOM_STORAGE_KEY, String(value));
  }, []);

  function chooseView(view: View) {
    if (view === "exact") return;
    const path = latestPathRef.current;
    onExit(view, path);
    if (path !== pathname) router.replace(path);
  }

  // CSS coordinate space is a desktop browser. Uniform scaling guarantees
  // the same column order, chart geometry, panel proportions and fonts.
  // Screen-height filling cannot coexist with uniform desktop scaling on a
  // tall narrow phone; zoom controls let the user trade width for legibility.
  const factor = (width / DESKTOP_WIDTH) * zoom;
  const visualWidth = DESKTOP_WIDTH * factor;
  const visualHeight = frameHeight * factor;

  const currentSearch = typeof window === "undefined" ? "" : window.location.search;
  const frameUrl = `${pathname}${currentSearch}${currentSearch ? "&" : "?"}ginfinityExactFrame=1`;

  return <div className="gi-v228-viewer">
    <div className="gi-v228-controls" role="toolbar" aria-label="StalkMoney phone layout options">
      <div className="gi-v228-view-tabs" role="group" aria-label="Phone layout">
        <button onClick={() => chooseView("mobile")} type="button" aria-pressed="false"><Smartphone size={14}/> Mobile</button>
        <button onClick={() => chooseView("desktop")} type="button" aria-pressed="false"><Columns2 size={14}/> Fit</button>
        <button type="button" aria-pressed="true"><Monitor size={14}/> Exact</button>
      </div>
      <div className="gi-v228-zoom" role="group" aria-label="Desktop zoom">
        <button type="button" title="Zoom out" aria-label="Zoom out" disabled={zoom <= 1} onClick={() => setZoomAndSave(zoom - .25)}><Minus size={15}/></button>
        <span aria-live="polite">{Math.round(zoom * 100)}%</span>
        <button type="button" title="Zoom in" aria-label="Zoom in" disabled={zoom >= 3} onClick={() => setZoomAndSave(zoom + .25)}><Plus size={15}/></button>
      </div>
    </div>
    <div className="gi-v228-scroll" aria-label="Exact desktop application — scroll horizontally when zoomed in">
      <div className="gi-v228-canvas" style={{ width: visualWidth, height: visualHeight }}>
        <iframe
          ref={frameRef}
          name={GINFINITY_EXACT_FRAME_NAME}
          title="StalkMoney exact desktop view"
          // This frame loads only the same-origin, trusted StalkMoney application.
          // Do not disable Clerk security or pass tokens through query strings.
          src={frameUrl}
          className="gi-v228-iframe"
          style={{ width: DESKTOP_WIDTH, height: frameHeight, transform: `scale(${factor})` }}
          onLoad={() => setFrameError(false)}
          onError={() => setFrameError(true)}
        />
      </div>
    </div>
    {frameError && <div className="gi-v228-frame-notice" role="alert">The desktop frame could not load. Use Fit or Mobile mode instead.</div>}
    {!frameLoaded && <div className="gi-v228-frame-notice" role="status">Opening the desktop layout…</div>}
    <p className="gi-v228-help">Exact mode keeps the real laptop layout. Use + to enlarge it, then swipe sideways. Small text at 100% is normal on a narrow screen.</p>
  </div>;
}
