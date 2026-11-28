/** Chapters 01–03: see everything (drop), sync automatically, import statements, plan ahead. */
import { Check, FileUp, Landmark, LayoutDashboard, Lock, PiggyBank, Receipt, Search, Settings, Upload, Wallet } from "lucide-react";
import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Counter } from "../../components/Callout";
import { useLayout } from "../../components/layout";
import { Logo } from "../../components/Logo";
import { colors, fonts } from "../../theme";
import { BEAT, beatPulse } from "../beat";
import { ChapterScene } from "../ChapterScene";
import { Laptop3D, ScreenShot } from "../devices";
import { Flash, GlowCard, LightLeak } from "../fx";
import { at, Badge, Cursor, money, ProgressBar, Ring, typed } from "../ui";

const pop = (f: number, fps: number, delay: number) => spring({ frame: f, fps, delay, config: { damping: 13, stiffness: 150, mass: 0.6 } });

/** GInfinity desktop chrome inside a laptop screen (1280×800): sidebar + header; content area starts at x=230, y=78. */
const AppChrome: React.FC<{ active: string; title: string; children: React.ReactNode }> = ({ active, title, children }) => (
  <div style={{ position: "absolute", inset: 0, background: "linear-gradient(160deg,#0d1a2b,#070b12 60%)", fontFamily: fonts.sans, color: colors.text }}>
    <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 210, borderRight: `1px solid ${colors.border}`, padding: "22px 14px", boxSizing: "border-box", background: "#090e17" }}>
      <div style={{ fontFamily: fonts.serif, fontSize: 28, marginBottom: 26 }}><span style={{ color: colors.accent }}>∞</span> GInfinity</div>
      {[["Overview", LayoutDashboard], ["Accounts", Landmark], ["Transactions", Wallet], ["Budgets", PiggyBank], ["G Suite", Receipt], ["Settings", Settings]].map(([n, I]) => {
        const Icon = I as typeof Wallet;
        const on = n === active;
        return <div key={n as string} style={{ display: "flex", alignItems: "center", gap: 12, padding: "11px 12px", borderRadius: 12, marginBottom: 6, fontSize: 16,
          background: on ? "rgba(61,151,255,.18)" : "transparent", color: on ? colors.text : colors.muted, border: on ? "1px solid rgba(61,151,255,.45)" : "1px solid transparent" }}>
          <Icon size={18} />{n as string}</div>;
      })}
    </div>
    <div style={{ position: "absolute", left: 230, top: 22, fontSize: 30, fontWeight: 800, letterSpacing: -0.6 }}>{title}</div>
    {children}
  </div>
);

// ------------------------------------------------------------------ 01 See everything (DROP at 0:16)
export const OverviewCh: React.FC = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { u } = useLayout();
  const logoOut = interpolate(f, [24, 40], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const lap = spring({ frame: f, fps, delay: 22, config: { damping: 18, mass: 0.9 } });
  const stats = [
    { label: "Tracked balances", v: 6010.04, x: -60, y: 520, d: 60, c: colors.accent },
    { label: "Income · November", v: 4500, x: 400, y: 600, d: 75, c: colors.positive },
    { label: "Net cash flow", v: 4133.29, x: 860, y: 520, d: 90, c: "#b6a9ff" },
  ];
  return (
    <>
      <ChapterScene n={1} tag="See everything" title="Every balance. *One dashboard.*" sub="Accounts, income, spending and insights, live in one place.">
        <div style={{ position: "absolute", left: 40, top: 0, opacity: lap }}>
          <Laptop3D width={1000} pose={{ ry: -14 * (1 - lap) - 10, rx: 8 * (1 - lap) + 4, y: (1 - lap) * 200, scale: 0.9 + 0.1 * lap }}>
            <ScreenShot src="overview.jpg" zoom={interpolate(f, [40, 250], [1, 1.12])} originX={0} originY={0} />
          </Laptop3D>
        </div>
        {stats.map((s) => (
          <GlowCard key={s.label} w={330} x={s.x} y={s.y} appear={pop(f, fps, s.d)} accent={s.c} shineAt={s.d + 10} padding={22}>
            <div style={{ fontFamily: fonts.sans, fontSize: 17, color: colors.muted }}>{s.label}</div>
            <div style={{ fontFamily: fonts.sans, fontSize: 40, fontWeight: 900, color: s.c, marginTop: 4, transform: `scale(${1 + beatPulse(f) * 0.03})`, transformOrigin: "left" }}>
              <Counter value={s.v} delay={s.d} duration={35} /></div>
          </GlowCard>
        ))}
      </ChapterScene>
      {/* logo slam on the drop, then it hands over to the product */}
      {logoOut > 0 && (
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", background: `rgba(5,8,13,${0.85 * logoOut})`, opacity: logoOut }}>
          <div style={{ transform: `scale(${1.15 - logoOut * 0.15})` }}><Logo size={200 * u} delay={-30} /></div>
        </AbsoluteFill>
      )}
      <Flash at={0} length={12} strength={0.9} />
      <LightLeak from={4} to={50} />
    </>
  );
};

// ------------------------------------------------------------------ 02 Sync automatically
// Click targets inside the laptop screen (1280×800 design px), shared by the UI and the cursor.
// Tile centres sit inside the content area (x 230–1280, right of the 210px sidebar): 3 columns of 300px with 30px gaps.
const TILE_W = 300, TILE_H = 104;
const COLS = [250 + TILE_W / 2, 250 + TILE_W * 1.5 + 30, 250 + TILE_W * 2.5 + 60];
const BANKS = [{ n: "Chase", x: COLS[0], y: 300 }, { n: "Bank of America", x: COLS[1], y: 300 }, { n: "Wells Fargo", x: COLS[2], y: 300 }, { n: "Capital One", x: COLS[0], y: 430 }, { n: "Citi", x: COLS[1], y: 430 }, { n: "Discover", x: COLS[2], y: 430 }];
export const BANK_CLICK = 56;
export const BANK_ROWS_START = 138;
export const BankSync: React.FC = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pick = at(f, 4, 18) * (1 - at(f, BANK_CLICK + 8, BANK_CLICK + 16));
  const linking = at(f, BANK_CLICK + 10, BANK_CLICK + 20) * (1 - at(f, BANK_ROWS_START - 10, BANK_ROWS_START));
  const list = at(f, BANK_ROWS_START - 8, BANK_ROWS_START + 4);
  const rows = [
    { t: "Whole Foods", c: "Groceries", a: -54.2 }, { t: "ACME Payroll", c: "Income", a: 2000 },
    { t: "United Airlines", c: "Travel", a: 120, badge: ["Refund · lowers Travel", "green"] },
    { t: "Transfer to savings", c: "Transfer", a: -500, badge: ["Not counted", "muted"] },
    { t: "Chipotle", c: "Dining", a: -12.5 }, { t: "Coffee shop", c: "Dining", a: -4.75, badge: ["Pending", "amber"] },
  ] as const;
  const chase = BANKS[0];
  return (
    <ChapterScene n={2} tag="Sync automatically" title="Connect once. *It syncs itself.*" sub="Refunds lower your spending. Transfers never count twice. Pending charges wait." hue="teal">
      <div style={{ position: "absolute", left: 20, top: 40 }}>
        <Laptop3D width={1080} pose={{ ry: -8, rx: 4 }}>
          <AppChrome active={list > 0.5 ? "Transactions" : "Accounts"} title={list > 0.5 ? "Transactions" : "Connect a bank"}>
            {/* step 1: bank picker */}
            <div style={{ position: "absolute", inset: 0, opacity: pick }}>
              <div style={{ position: "absolute", left: 250, top: 100, width: 520, height: 52, borderRadius: 14, background: "rgba(130,170,230,.08)", display: "flex", alignItems: "center", gap: 12, padding: "0 18px", fontSize: 18, color: colors.muted }}>
                <Search size={20} />{typed("Chase", f, 10, 0.4) || "Search 12,000+ banks"}
              </div>
              <div style={{ position: "absolute", left: 790, top: 112 }}><Badge text="Secured by Plaid · read-only" tone="green" /></div>
              {BANKS.map((b, i) => {
                const hover = b === chase ? at(f, BANK_CLICK - 14, BANK_CLICK - 4) : 0;
                return (
                  <div key={b.n} style={{ position: "absolute", left: b.x - TILE_W / 2, top: b.y - TILE_H / 2, width: TILE_W, height: TILE_H, borderRadius: 18,
                    display: "flex", alignItems: "center", gap: 14, padding: "0 20px", boxSizing: "border-box", fontSize: 20, fontWeight: 700,
                    background: `rgba(61,151,255,${0.06 + hover * 0.2})`, border: `1px solid rgba(130,170,230,${0.18 + hover * 0.6})`,
                    opacity: at(f, 6 + i * 3, 16 + i * 3), transform: `scale(${1 + hover * 0.04 - (f >= BANK_CLICK && f < BANK_CLICK + 5 && b === chase ? 0.05 : 0)})` }}>
                    <span style={{ width: 52, height: 52, borderRadius: 14, display: "grid", placeItems: "center", background: "rgba(61,151,255,.18)" }}><Landmark size={26} color={colors.accent} /></span>{b.n}
                  </div>
                );
              })}
            </div>
            {/* step 2: secure connect */}
            <div style={{ position: "absolute", left: 230, right: 20, top: 90, bottom: 20, display: "grid", placeItems: "center", opacity: linking }}>
              <div style={{ textAlign: "center" }}>
                <Ring value={at(f, BANK_CLICK + 14, BANK_ROWS_START - 14)} size={170} color={colors.positive}
                  label={<Lock size={52} color={colors.positive} />} />
                <div style={{ fontSize: 30, fontWeight: 800, marginTop: 24 }}>Connecting to Chase…</div>
                <div style={{ fontSize: 18, color: colors.muted, marginTop: 8 }}>Read-only access · bank-grade encryption</div>
              </div>
            </div>
            {/* step 3: transactions arrive on the beat */}
            <div style={{ position: "absolute", left: 230, right: 24, top: 90, opacity: list }}>
              <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 10 }}>
                <Badge text={`${rows.filter((_, i) => f >= BANK_ROWS_START + i * BEAT / 2).length} new · synced just now`} tone="blue" />
              </div>
              {rows.map((r, i) => {
                const d = BANK_ROWS_START + i * (BEAT / 2);
                const a = pop(f, fps, d);
                const hl = "badge" in r ? at(f, d + 8, d + 14) * (1 - at(f, d + 40, d + 70)) : 0;
                return (
                  <div key={r.t} style={{ display: "flex", alignItems: "center", gap: 16, height: 84, padding: "0 18px", marginBottom: 8, borderRadius: 16,
                    background: `rgba(61,151,255,${0.05 + hl * 0.16})`, border: `1px solid rgba(130,170,230,${0.12 + hl * 0.45})`,
                    opacity: a, transform: `translateY(${(1 - a) * -30}px)` }}>
                    <span style={{ width: 50, height: 50, borderRadius: 14, display: "grid", placeItems: "center", background: "rgba(130,170,230,.1)" }}><Wallet size={24} color={colors.muted} /></span>
                    <div style={{ flex: 1 }}><div style={{ fontSize: 21, fontWeight: 700 }}>{r.t}</div><div style={{ fontSize: 15, color: colors.muted }}>{r.c} · Chase</div></div>
                    {"badge" in r && <Badge text={r.badge[0]} tone={r.badge[1]} appear={at(f, d + 8, d + 16)} size={17} />}
                    <div style={{ width: 150, textAlign: "right", fontSize: 22, fontWeight: 800, fontVariantNumeric: "tabular-nums", color: r.a > 0 ? colors.positive : colors.text }}>{money(r.a, r.a > 0)}</div>
                  </div>
                );
              })}
            </div>
            <Cursor keys={[{ f: 14, x: 1100, y: 700 }, { f: BANK_CLICK, x: chase.x + 20, y: chase.y - 6, click: true }, { f: BANK_CLICK + 30, x: 900, y: 650 }]} />
          </AppChrome>
        </Laptop3D>
      </div>
    </ChapterScene>
  );
};

// ------------------------------------------------------------------ 02b Import statements
const FILE = { x: 330, y: 560 };       // where the file icon starts (centre)
const DROP = { x: 760, y: 360 };       // drop-zone centre
const IMPORT_BTN = { x: 1110, y: 735 };
export const IMPORT_DROP_F = 60;
export const IMPORT_CLICK_F = 165;
export const ImportStatement: React.FC = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const drag = at(f, 18, IMPORT_DROP_F);
  const dropped = f >= IMPORT_DROP_F;
  const hot = at(f, 36, IMPORT_DROP_F) * (1 - at(f, IMPORT_DROP_F + 4, IMPORT_DROP_F + 20));
  const fx = FILE.x + (DROP.x - FILE.x) * drag, fy = FILE.y + (DROP.y - FILE.y) * drag;
  const rows = [{ t: "Trader Joe's", a: -38.47 }, { t: "Whole Foods", a: -54.2, dup: true }, { t: "Shell", a: -45.1 }, { t: "Chipotle", a: -12.5, dup: true }, { t: "Uber", a: -18.9 }];
  return (
    <ChapterScene n={2} tag="Or import" title="Drop a statement. *Done.*" sub="CSV or PDF. Anything your bank already synced is flagged as a duplicate.">
      <div style={{ position: "absolute", left: 20, top: 40 }}>
        <Laptop3D width={1080} pose={{ ry: 8, rx: 4 }}>
          <AppChrome active="Transactions" title="Import statement">
            {!dropped ? (
              <div style={{ position: "absolute", left: DROP.x - 340, top: DROP.y - 190, width: 680, height: 380, borderRadius: 26, display: "grid", placeItems: "center", textAlign: "center",
                border: `3px dashed ${hot > 0.2 ? colors.accent : "rgba(130,170,230,.35)"}`, background: `rgba(61,151,255,${0.04 + hot * 0.16})`, fontSize: 22, color: colors.muted,
                boxShadow: hot > 0.2 ? `0 0 60px rgba(61,151,255,${0.4 * hot})` : undefined }}>
                <div><Upload size={60} color={colors.accent} /><div style={{ marginTop: 14 }}>Drop a CSV or PDF here</div></div>
              </div>
            ) : (
              <div style={{ position: "absolute", left: 230, right: 24, top: 90 }}>
                <div style={{ marginBottom: 12 }}><Badge text="statement_nov.csv · 5 rows read" tone="blue" /></div>
                {rows.map((r, i) => {
                  const d = IMPORT_DROP_F + 8 + i * (BEAT / 2);
                  const flag = r.dup ? at(f, d + 26, d + 34) : 0;
                  const a = pop(f, fps, d);
                  return (
                    <div key={r.t} style={{ position: "relative", display: "flex", alignItems: "center", gap: 14, height: 76, padding: "0 18px", marginBottom: 8, borderRadius: 16,
                      background: r.dup ? `rgba(245,181,68,${0.04 + 0.1 * flag})` : "rgba(130,170,230,.05)", border: `1px solid rgba(130,170,230,.14)`, opacity: a * (1 - 0.4 * flag),
                      transform: `translateX(${(1 - a) * -40}px)` }}>
                      <div style={{ flex: 1, fontSize: 21, fontWeight: 700 }}>{r.t}<span style={{ color: colors.muted, fontWeight: 400, fontSize: 15 }}> · Nov 2026</span></div>
                      {r.dup ? <Badge text="Duplicate · already synced" tone="amber" appear={flag} /> : <Badge text="New" tone="green" appear={at(f, d + 26, d + 34)} />}
                      <div style={{ width: 120, textAlign: "right", fontSize: 21, fontWeight: 800 }}>{money(r.a)}</div>
                      {flag > 0 && <div style={{ position: "absolute", left: 18, top: "50%", height: 2, width: `${flag * 60}%`, background: colors.muted }} />}
                    </div>
                  );
                })}
              </div>
            )}
            {/* import button */}
            {dropped && (
              <div style={{ position: "absolute", left: IMPORT_BTN.x - 130, top: IMPORT_BTN.y - 30, width: 260, height: 60, borderRadius: 16, display: "grid", placeItems: "center",
                background: f >= IMPORT_CLICK_F + 4 ? colors.positive : colors.accentDeep, color: f >= IMPORT_CLICK_F + 4 ? "#04140e" : "#fff", fontSize: 20, fontWeight: 800,
                opacity: at(f, IMPORT_DROP_F + 70, IMPORT_DROP_F + 80), transform: `scale(${f >= IMPORT_CLICK_F && f < IMPORT_CLICK_F + 5 ? 0.93 : 1})`,
                boxShadow: "0 12px 30px rgba(31,116,224,.45)" }}>
                {f >= IMPORT_CLICK_F + 4 ? <span style={{ display: "flex", gap: 8, alignItems: "center" }}><Check size={22} /> 3 imported</span> : "Import 3 new rows"}
              </div>
            )}
            {/* the file being dragged */}
            {!dropped && (
              <div style={{ position: "absolute", left: fx - 80, top: fy - 90, width: 160, padding: "20px 0", borderRadius: 18, background: "#eef2f9", color: "#13203a", textAlign: "center",
                fontSize: 16, fontWeight: 800, boxShadow: `0 ${20 + drag * 20}px 50px rgba(0,0,0,.5)`, transform: `rotate(${(1 - drag) * -10 + drag * 4}deg) scale(${1 + drag * 0.08})`, opacity: at(f, 4, 12) }}>
                <FileUp size={52} color={colors.accentDeep} /><div>statement_nov.csv</div>
              </div>
            )}
            <Cursor keys={[{ f: 8, x: FILE.x + 30, y: FILE.y + 40 }, { f: 18, x: FILE.x + 10, y: FILE.y + 10 }, { f: IMPORT_DROP_F, x: DROP.x + 10, y: DROP.y + 10 },
              { f: IMPORT_CLICK_F - 30, x: 900, y: 600 }, { f: IMPORT_CLICK_F, x: IMPORT_BTN.x - 20, y: IMPORT_BTN.y - 10, click: true }]} />
          </AppChrome>
        </Laptop3D>
      </div>
    </ChapterScene>
  );
};

// ------------------------------------------------------------------ 03 Plan ahead
export const BudgetsGoals: React.FC = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const fill = at(f, 24, 96);
  const budgets = [{ n: "Groceries", s: 228.85, l: 300, tone: "blue" as const }, { n: "Dining", s: 180, l: 150, tone: "red" as const }, { n: "Transport", s: 62, l: 120, tone: "green" as const }, { n: "Shopping", s: 64.2, l: 200, tone: "violet" as const }];
  const warn = pop(f, fps, BEAT * 7);
  return (
    <ChapterScene n={3} tag="Plan ahead" title="Budgets that *warn you early.*" sub="And goals you can watch fill up, week by week." hue="violet">
      <GlowCard w={620} x={0} y={30} appear={pop(f, fps, 4)} shineAt={30}>
        <div style={{ fontFamily: fonts.sans, fontSize: 24, fontWeight: 800, marginBottom: 22 }}>November budgets</div>
        {budgets.map((b) => {
          const over = b.s > b.l && fill > 0.95;
          return (
            <div key={b.n} style={{ marginBottom: 26, fontFamily: fonts.sans }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 20, marginBottom: 10 }}>
                <span style={{ fontWeight: 700 }}>{b.n}</span>
                <span style={{ color: over ? colors.negative : colors.muted, fontVariantNumeric: "tabular-nums", fontWeight: over ? 800 : 400 }}>{money(b.s * fill)} / {money(b.l)}</span>
              </div>
              <ProgressBar value={b.s} max={b.l} progress={fill} tone={over ? "red" : b.tone === "red" ? "blue" : b.tone} height={14} />
            </div>
          );
        })}
      </GlowCard>
      <GlowCard w={460} x={680} y={30} appear={pop(f, fps, 14)} accent={colors.positive} shineAt={40}>
        <div style={{ fontFamily: fonts.sans, fontSize: 24, fontWeight: 800, marginBottom: 20 }}>Goals</div>
        {[{ n: "Emergency fund", v: 0.25, t: "$250 of $1,000", c: colors.positive }, { n: "Japan trip", v: 0.6, t: "$1,800 of $3,000", c: colors.accent }, { n: "New laptop", v: 0.82, t: "$1,230 of $1,500", c: "#b6a9ff" }].map((g, i) => {
          const p = at(f, 30 + i * BEAT, 110 + i * BEAT);
          return (
            <div key={g.n} style={{ display: "flex", alignItems: "center", gap: 20, marginBottom: 18, fontFamily: fonts.sans }}>
              <Ring value={g.v * p} size={110} color={g.c} stroke={12} label={<span style={{ fontSize: 24, fontWeight: 900 }}>{Math.round(g.v * 100 * p)}%</span>} />
              <div><div style={{ fontSize: 21, fontWeight: 800 }}>{g.n}</div><div style={{ fontSize: 16, color: colors.muted, marginTop: 4 }}>{g.t}</div></div>
            </div>
          );
        })}
      </GlowCard>
      {/* warning toast slams in on the beat */}
      <div style={{ position: "absolute", left: 120, top: 620, display: "flex", alignItems: "center", gap: 16, padding: "18px 26px", borderRadius: 20, fontFamily: fonts.sans,
        background: "linear-gradient(90deg, rgba(255,112,140,.25), rgba(255,112,140,.08))", border: "1px solid rgba(255,112,140,.6)", color: colors.text, fontSize: 22, fontWeight: 700,
        boxShadow: "0 20px 50px rgba(255,80,110,.25)", opacity: warn, transform: `translateY(${(1 - warn) * 40}px) scale(${0.8 + 0.2 * warn})` }}>
        <span style={{ fontSize: 28 }}>⚠</span> Heads up: Dining is $30 over budget
      </div>
    </ChapterScene>
  );
};
