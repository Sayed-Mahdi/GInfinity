/** "The Ledger" opening: a receipt that won't stop printing → a desk of paper chaos stamped on the beat → one line reveals the StalkMoney "S". */
import { Bell, MessageCircle } from "lucide-react";
import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { useLayout } from "../../components/layout";
import { InfinityMark } from "../../components/Logo";
import { ease } from "../../components/motion";
import { fonts } from "../../theme";
import { BEAT } from "../beat";
import { DeskShadow, ink, InkLine, Paper, Stamp } from "../paper";
import { Headline } from "../type";

// Text printed on white paper props (receipts, bills, sheets, chat). ink.* is for text on the black stage.
const PRINT = "#16181D";
const PRINT_SOFT = "#5B6472";

// ------------------------------------------------------------------ 1. Hook: the receipt that keeps printing (0:00–0:04)
export const RECEIPT_ITEMS: [string, number][] = [
  ["COFFEE", 4.75], ["UBER", 18.9], ["NETFLIX", 15.49], ["LUNCH", 12.5], ["AMAZON", 64.2], ["GROCERIES", 54.2], ["SPOTIFY", 10.99], ["GAS", 45.1],
  ["GYM", 39.99], ["DINNER", 120.0], ["ICLOUD+", 2.99], ["PARKING", 8.0], ["PHARMACY", 23.4], ["TAXI", 26.3],
];
export const PRINT_EVERY = 5; // a new line every 5 frames: fast, like a thermal printer
export const Hook: React.FC = () => {
  const f = useCurrentFrame();
  const { u, vertical, width, height } = useLayout();
  const lines = Math.min(RECEIPT_ITEMS.length, Math.floor(f / PRINT_EVERY) + 1);
  const total = RECEIPT_ITEMS.slice(0, lines).reduce((a, [, v]) => a + v, 0);
  const lineH = 44 * u;
  const paperW = (vertical ? 560 : 520) * u;
  const feed = lines * lineH;                       // the paper grows downward as it prints
  const x = vertical ? (width - paperW) / 2 : width * 0.16;
  const textIn = f >= 30;
  return (
    <Paper>
      {/* printer slot */}
      <div style={{ position: "absolute", left: x - 30 * u, top: -10 * u, width: paperW + 60 * u, height: 46 * u, borderRadius: 14 * u, background: "#22262d",
        boxShadow: "0 12px 24px rgba(30,20,0,.35)" }} />
      <div style={{ position: "absolute", left: x, top: 20 * u, width: paperW, height: Math.min(feed + 220 * u, height * 1.2), background: "#fffdf8",
        boxShadow: "0 40px 80px -20px rgba(0,0,0,.9), 0 0 60px rgba(200,215,255,.08)", fontFamily: "'Courier New', monospace", color: PRINT, padding: `${28 * u}px ${34 * u}px`, boxSizing: "border-box",
        clipPath: "polygon(0 0,100% 0,100% 100%,96% 99%,92% 100%,88% 99%,84% 100%,80% 99%,76% 100%,72% 99%,68% 100%,64% 99%,60% 100%,56% 99%,52% 100%,48% 99%,44% 100%,40% 99%,36% 100%,32% 99%,28% 100%,24% 99%,20% 100%,16% 99%,12% 100%,8% 99%,4% 100%,0 99%)" }}>
        <div style={{ textAlign: "center", fontWeight: 900, fontSize: 30 * u, letterSpacing: 4 * u }}>THIS MONTH</div>
        <div style={{ textAlign: "center", fontSize: 20 * u, marginBottom: 18 * u, color: PRINT_SOFT }}>— everyday spending —</div>
        {RECEIPT_ITEMS.slice(0, lines).map(([n, v], i) => (
          <div key={n} style={{ display: "flex", justifyContent: "space-between", fontSize: 28 * u, height: lineH, opacity: i === lines - 1 ? interpolate(f % PRINT_EVERY, [0, 2], [0.3, 1]) : 1 }}>
            <span>{n}</span><span>{v.toFixed(2)}</span>
          </div>
        ))}
        <div style={{ borderTop: `${3 * u}px dashed ${PRINT}`, marginTop: 10 * u, paddingTop: 10 * u, display: "flex", justifyContent: "space-between", fontWeight: 900, fontSize: 34 * u }}>
          <span>TOTAL</span><span style={{ color: ink.red }}>{total.toFixed(2)}</span>
        </div>
      </div>
      {textIn && (
        <AbsoluteFill style={{ alignItems: vertical ? "center" : "flex-end", justifyContent: vertical ? "flex-end" : "center", padding: vertical ? `0 ${60 * u}px ${260 * u}px` : `0 ${140 * u}px` }}>
          <div style={{ width: (vertical ? 920 : 820) * u, padding: vertical ? `${30 * u}px` : 0, background: vertical ? "rgba(0,0,0,.75)" : undefined, borderRadius: 20 * u }}>
            <Headline text="Where did your money *go this month?*" size={(vertical ? 84 : 96) * u} delay={30} align={vertical ? "center" : "left"} maxWidth={(vertical ? 900 : 820) * u} />
          </div>
        </AbsoluteFill>
      )}
    </Paper>
  );
};

// ------------------------------------------------------------------ 2. Problem: the messy desk, stamped on the beat (0:04–0:12)
type Item = { kind: "receipt" | "sticky" | "bill" | "phone" | "sheet" | "chat"; x: number; y: number; r: number; w: number; stamp: string; stampColor?: string };
// Six things scattered on the desk; one red stamp lands on each, two beats apart.
const DESK: Item[] = [
  { kind: "receipt", x: 80, y: 120, r: -9, w: 300, stamp: "LOST" },
  { kind: "phone", x: 470, y: 60, r: 6, w: 280, stamp: "RENEWED" },
  { kind: "sheet", x: 860, y: 140, r: -4, w: 420, stamp: "#REF!" },
  { kind: "chat", x: 1360, y: 90, r: 7, w: 360, stamp: "WHO PAID?" },
  { kind: "bill", x: 300, y: 520, r: 4, w: 400, stamp: "OVERDUE" },
  { kind: "sticky", x: 1020, y: 560, r: -7, w: 300, stamp: "OVER BUDGET" },
];
export const DESK_STAMP_FRAMES = DESK.map((_, i) => i * BEAT * 2 + 8);
export const PROBLEM_FINAL_STAMP = BEAT * 13;

const DeskItem: React.FC<{ item: Item; delay: number }> = ({ item, delay }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: f, fps, delay, config: { damping: 14, stiffness: 120, mass: 0.7 } });
  const { kind, w } = item;
  const body = (() => {
    if (kind === "receipt") return (
      <div style={{ background: "#fffdf8", padding: 24, fontFamily: "'Courier New', monospace", fontSize: 22, color: PRINT, height: 380, boxSizing: "border-box" }}>
        <div style={{ textAlign: "center", fontWeight: 900 }}>BEST BUY</div><div style={{ textAlign: "center", fontSize: 16, marginBottom: 12 }}>06/14/2025</div>
        <div style={{ display: "flex", justifyContent: "space-between" }}><span>65" TV</span><span>899.00</span></div>
        <div style={{ marginTop: 10, fontSize: 16, color: PRINT_SOFT }}>Warranty: 2 years<br />Keep this receipt!</div>
      </div>);
    if (kind === "phone") return (
      <div style={{ background: "#11161f", borderRadius: 36, padding: "54px 16px 30px", height: 470, boxSizing: "border-box", border: "8px solid #2b313c" }}>
        {[["Netflix", "Renewed · $15.49"], ["Spotify", "Renewed · $10.99"], ["Gym", "Renewed · $39.99"]].map(([a, b]) => (
          <div key={a} style={{ display: "flex", gap: 10, alignItems: "center", background: "rgba(255,255,255,.08)", borderRadius: 16, padding: 14, marginBottom: 12, color: "#f4f7ff", fontFamily: fonts.sans }}>
            <Bell size={22} color="#ffb4b0" /><div><div style={{ fontWeight: 800, fontSize: 18 }}>{a}</div><div style={{ fontSize: 15, opacity: 0.7 }}>{b}</div></div></div>
        ))}
      </div>);
    if (kind === "sheet") return (
      <div style={{ background: "#fff", padding: 12, fontFamily: "monospace", fontSize: 18, color: PRINT, display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 2 }}>
        {Array.from({ length: 24 }, (_, k) => <div key={k} style={{ padding: "8px 6px", border: "1px solid #dde3ec", background: k === 14 ? "rgba(217,58,53,.15)" : undefined, color: k === 14 ? ink.red : PRINT }}>
          {k === 14 ? "#REF!" : k % 4 === 0 ? ["Rent", "Food", "Gas", "Fun", "Subs", "Misc"][k / 4] : ((k * 37) % 400).toFixed(0)}</div>)}
      </div>);
    if (kind === "chat") return (
      <div style={{ background: "#fff", borderRadius: 22, padding: 18, fontFamily: fonts.sans, color: PRINT }}>
        {[["Sam", "who paid for dinner??"], ["Priya", "I think I owe someone $40"], ["Sam", "can someone do the math"]].map(([n, m], k) => (
          <div key={k} style={{ display: "flex", gap: 10, marginBottom: 12 }}><MessageCircle size={22} color={ink.blue} /><div><b>{n}</b><div style={{ color: PRINT_SOFT }}>{m}</div></div></div>
        ))}
      </div>);
    if (kind === "bill") return (
      <div style={{ background: "#fff", padding: 26, fontFamily: fonts.sans, color: PRINT, borderTop: `10px solid ${ink.blue}` }}>
        <div style={{ fontWeight: 900, fontSize: 24 }}>Credit card statement</div>
        <div style={{ color: PRINT_SOFT, marginTop: 6 }}>Minimum due: Nov 30</div>
        <div style={{ fontSize: 44, fontWeight: 900, marginTop: 14 }}>$412.80</div>
      </div>);
    return (
      <div style={{ background: "#ffe76a", padding: 26, height: 260, boxSizing: "border-box", fontFamily: "'Comic Sans MS', 'Segoe Print', cursive", fontSize: 28, color: "#3a3200", boxShadow: "inset 0 -20px 30px rgba(0,0,0,.05)" }}>
        food budget<br />$300?? <br />spent... ???
      </div>);
  })();
  return (
    <div style={{ position: "absolute", left: item.x, top: item.y, width: w, opacity: s, transform: `translateY(${(1 - s) * -200}px) rotate(${item.r + (1 - s) * 20}deg)` }}>
      <div style={{ boxShadow: "0 30px 60px -20px rgba(0,0,0,.9), 0 0 40px rgba(200,215,255,.06)", borderRadius: kind === "phone" ? 36 : kind === "chat" ? 22 : 4 }}>{body}</div>
    </div>
  );
};

export const Problem: React.FC = () => {
  const f = useCurrentFrame();
  const { u, vertical, width, height } = useLayout();
  const W = 1760, H = 900;
  const scale = Math.min((width - 40 * u) / W, (height - (vertical ? 300 : 40) * u) / H);
  const clear = interpolate(f, [PROBLEM_FINAL_STAMP - 6, PROBLEM_FINAL_STAMP + 4], [1, 0.25], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const shake = f >= PROBLEM_FINAL_STAMP && f < PROBLEM_FINAL_STAMP + 6 ? (6 - (f - PROBLEM_FINAL_STAMP)) * 2 : 0;
  return (
    <Paper margin={false}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", transform: `translate(${shake}px, ${-shake}px)` }}>
        <div style={{ position: "relative", width: W, height: H, transform: `scale(${scale})`, opacity: clear }}>
          {DESK.map((it, i) => (
            <React.Fragment key={i}>
              <DeskItem item={it} delay={i * BEAT * 2 - 10} />
              <Stamp text={it.stamp} at={DESK_STAMP_FRAMES[i]} size={44} rotate={i % 2 ? 9 : -10}
                style={{ left: it.x + it.w * 0.15, top: it.y + 120 }} />
            </React.Fragment>
          ))}
        </div>
      </AbsoluteFill>
      {f >= PROBLEM_FINAL_STAMP && (
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
          <Stamp text="6 apps · 0 answers" at={PROBLEM_FINAL_STAMP} size={(vertical ? 64 : 110) * u} rotate={-6}
            style={{ position: "relative", background: "rgba(0,0,0,.7)" }} />
        </AbsoluteFill>
      )}
    </Paper>
  );
};

// ------------------------------------------------------------------ 3. Turn: the desk clears, one line leads into the StalkMoney "S" (0:12–0:16)
export const Turn: React.FC = () => {
  const f = useCurrentFrame();
  const { u, vertical } = useLayout();
  const sweep = interpolate(f, [0, 22], [0, 1], { extrapolateRight: "clamp", easing: ease });
  const markW = (vertical ? 820 : 900) * u;
  return (
    <Paper>
      {/* the paper wipes clean left→right */}
      <AbsoluteFill style={{ background: "#000", clipPath: `inset(0 ${100 - sweep * 100}% 0 0)` }} />
      {/* a single ink line enters from the left margin and reveals the "S" mark */}
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", flexDirection: "column", gap: 50 * u,
        opacity: interpolate(f, [108, 120], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) /* clear the stage before the drop */ }}>
        <div style={{ position: "relative", width: markW, height: markW / 2 }}>
          <InkLine d={`M -600 250 L 500 250`} from={6} to={26} width={1000} height={500} stroke={9} color={ink.ink}
            style={{ width: markW, height: markW / 2, opacity: interpolate(f, [24, 30], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) }} />
          <div style={{ position: "absolute", left: "50%", top: "50%", transform: "translate(-50%, -50%)" }}><InfinityMark size={markW * 0.46} delay={24} drawFrames={30} /></div>
        </div>
        <Headline text="What if it all lived in *one place?*" size={(vertical ? 78 : 88) * u} delay={60} align="center" maxWidth={(vertical ? 950 : 1600) * u} />
      </AbsoluteFill>
    </Paper>
  );
};
