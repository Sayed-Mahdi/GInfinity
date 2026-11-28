/** Act 2, part 1: Overview, connect a bank, import a statement, budgets & goals, subscriptions. */
import { Building2, Check, FileUp, Landmark, Lock, Search, Upload } from "lucide-react";
import React from "react";
import { interpolate } from "remotion";
import { Counter } from "../../components/Callout";
import { BrowserFrame, Shot } from "../../components/Frames";
import { colors, fonts } from "../../theme";
import { StoryScene } from "../StoryScene";
import { at, Badge, Bars, Button, Card, Cursor, LogoTile, money, ProgressBar, Ring, Row, typed, useF, usePop } from "../ui";

// ------------------------------------------------------------------ Overview
export const OverviewStory: React.FC = () => {
  const { f } = useF();
  const stats = [
    { label: "Tracked balances", value: 6010.04, x: -40, y: 470, d: 40, tone: colors.accent },
    { label: "Income this month", value: 4500, x: 380, y: 560, d: 52, tone: colors.positive },
    { label: "Net cash flow", value: 4133.29, x: 790, y: 470, d: 64, tone: "#b6a9ff" },
  ];
  const winIn = at(f, 0, 30);
  return (
    <StoryScene eyebrow="Overview" title="Everything. *One dashboard.*" sub="Accounts, income, spending and insights, always up to date.">
      <div style={{ position: "absolute", left: 0, top: 0, opacity: winIn, transform: `translateY(${(1 - winIn) * 80}px) perspective(1800px) rotateX(${(1 - winIn) * 12}deg)` }}>
        <BrowserFrame width={1100}><Shot src="overview.jpg" from={{ scale: 1, x: 0, y: 0 }} to={{ scale: 1.12, x: -5, y: -3 }} start={20} end={210} /></BrowserFrame>
      </div>
      {stats.map((s) => <StatCard key={s.label} {...s} />)}
    </StoryScene>
  );
};
const StatCard: React.FC<{ label: string; value: number; x: number; y: number; d: number; tone: string }> = ({ label, value, x, y, d, tone }) => {
  const s = usePop(d, 13);
  return (
    <Card w={330} appear={s} glow style={{ left: x, top: y, padding: 22 }}>
      <div style={{ fontSize: 18, color: colors.muted }}>{label}</div>
      <div style={{ fontSize: 40, fontWeight: 800, color: tone, marginTop: 6 }}><Counter value={value} delay={d} duration={40} /></div>
    </Card>
  );
};

// ------------------------------------------------------------------ Connect a bank
export const CONNECT_CLICKS = [48, 96];
export const ConnectBank: React.FC = () => {
  const { f } = useF();
  const pick = at(f, 0, 20) * (1 - at(f, 56, 66));
  const linking = at(f, 58, 70) * (1 - at(f, 112, 122));
  const list = at(f, 114, 130);
  const rows = [
    { t: "Whole Foods", s: "Groceries · Nov 24", a: -54.2, d: 128 },
    { t: "Chipotle", s: "Dining · Nov 23", a: -12.5, d: 136 },
    { t: "ACME Payroll", s: "Income · Nov 22", a: 2000, d: 144, tone: "green" as const },
    { t: "United Airlines", s: "Travel · Nov 21", a: 120, d: 152, badge: ["Refund · lowers Travel", "green"] as const },
    { t: "Transfer to savings", s: "Nov 20", a: -500, d: 160, badge: ["Not counted · transfer", "muted"] as const },
    { t: "Coffee shop", s: "Nov 26", a: -4.75, d: 168, badge: ["Pending", "amber"] as const },
  ];
  const banks = ["Chase", "Bank of America", "Wells Fargo", "Capital One"];
  return (
    <StoryScene eyebrow="Bank sync" title="Connect once. *It syncs itself.*" sub="Refunds lower spending. Transfers never count twice. Pending charges wait." hue="teal">
      {/* step 1: choose bank */}
      <Card w={620} title="Connect a bank" appear={pick} style={{ left: 240, top: 40 }} right={<Badge text="Secured by Plaid" tone="green" />}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 18px", borderRadius: 14, background: "rgba(130,170,230,.08)", marginBottom: 14, fontSize: 20, color: colors.muted }}>
          <Search size={22} /> {typed("Chase", f, 14, 0.4) || "Search banks"}
        </div>
        {banks.map((b, i) => (
          <Row key={b} icon={<span style={{ width: 44, height: 44, borderRadius: 12, display: "grid", placeItems: "center", background: "rgba(61,151,255,.15)" }}><Landmark size={24} color={colors.accent} /></span>}
            title={b} appear={at(f, 6 + i * 4, 18 + i * 4)} highlight={i === 0 ? at(f, 40, 48) : 0} />
        ))}
      </Card>
      {/* step 2: linking */}
      <Card w={520} appear={linking} style={{ left: 290, top: 180, textAlign: "center", padding: 40 }}>
        <div style={{ width: 90, height: 90, margin: "0 auto 18px", borderRadius: "50%", border: "6px solid rgba(61,151,255,.2)", borderTopColor: colors.accent, transform: `rotate(${f * 14}deg)` }} />
        <div style={{ fontSize: 28, fontWeight: 700 }}>Connecting to Chase…</div>
        <div style={{ display: "flex", gap: 8, justifyContent: "center", alignItems: "center", color: colors.muted, fontSize: 18, marginTop: 10 }}><Lock size={18} /> Read-only · bank-grade encryption</div>
        <div style={{ marginTop: 22 }}><ProgressBar value={1} max={1} progress={at(f, 66, 112)} tone="green" /></div>
      </Card>
      {/* step 3: transactions arrive */}
      <Card w={1000} title="Transactions" appear={list} style={{ left: 50, top: 20 }} right={<Badge text={`${rows.filter((r) => f >= r.d).length} new · just synced`} tone="blue" />}>
        {rows.map((r) => {
          const a = at(f, r.d, r.d + 10);
          return <Row key={r.t} title={r.t} sub={r.s} appear={a} amount={money(r.a, r.a > 0)} amountTone={r.a > 0 ? "green" : undefined}
            icon={<span style={{ width: 44, height: 44, borderRadius: 12, display: "grid", placeItems: "center", background: "rgba(130,170,230,.1)" }}><Building2 size={22} color={colors.muted} /></span>}
            badge={"badge" in r && r.badge ? <Badge text={r.badge[0]} tone={r.badge[1]} appear={at(f, r.d + 8, r.d + 18)} /> : undefined}
            highlight={"badge" in r && r.badge ? at(f, r.d + 8, r.d + 14) * (1 - at(f, r.d + 30, r.d + 50)) : 0} />;
        })}
      </Card>
      <Cursor keys={[{ f: 22, x: 700, y: 520 }, { f: 46, x: 400, y: 215, click: true }, { f: 70, x: 760, y: 610 }]} />
    </StoryScene>
  );
};

// ------------------------------------------------------------------ Import a statement
export const IMPORT_DROP = 62;
export const IMPORT_CLICK = 168;
export const ImportStatement: React.FC = () => {
  const { f } = useF();
  const drag = at(f, 18, IMPORT_DROP);
  const dropped = f >= IMPORT_DROP;
  const glow = at(f, 40, IMPORT_DROP) * (1 - at(f, IMPORT_DROP + 10, IMPORT_DROP + 30));
  const rows = [
    { t: "Trader Joe's", a: -38.47 }, { t: "Shell", a: -45.1 }, { t: "Whole Foods", a: -54.2, dup: true },
    { t: "Uber", a: -18.9 }, { t: "Chipotle", a: -12.5, dup: true },
  ];
  return (
    <StoryScene eyebrow="Statement import" title="Or just *drop a statement.*" sub="CSV or PDF. Anything your bank already sent is caught as a duplicate.">
      <Card w={1000} h={640} title="Import statement" style={{ left: 50, top: 20 }} right={dropped ? <Badge text="statement_nov.csv · 5 rows" tone="blue" appear={at(f, IMPORT_DROP, IMPORT_DROP + 10)} /> : undefined}>
        {!dropped ? (
          <div style={{ height: 480, borderRadius: 20, border: `3px dashed ${glow > 0.1 ? colors.accent : "rgba(130,170,230,.3)"}`, display: "grid", placeItems: "center",
            background: `rgba(61,151,255,${0.04 + glow * 0.12})`, color: colors.muted, fontSize: 24, textAlign: "center" }}>
            <div><Upload size={56} color={colors.accent} /><div style={{ marginTop: 12 }}>Drop a CSV or PDF here</div></div>
          </div>
        ) : (
          <div>
            {rows.map((r, i) => {
              const d = IMPORT_DROP + 8 + i * 9;
              const flag = r.dup ? at(f, d + 30, d + 40) : 0;
              return <Row key={r.t} title={r.t} sub="Nov 2026" amount={money(r.a)} appear={at(f, d, d + 10)} strike={flag}
                badge={r.dup ? <Badge text="Duplicate · already from bank" tone="amber" appear={flag} /> : <Badge text="New" tone="green" appear={at(f, d + 30, d + 40)} />} />;
            })}
            <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 26 }}>
              <Button label="Import 3 new rows" press={at(f, IMPORT_CLICK, IMPORT_CLICK + 8)} icon={<Check size={22} />} />
            </div>
          </div>
        )}
      </Card>
      {/* dragged file */}
      {!dropped && (
        <div style={{ position: "absolute", left: interpolate(drag, [0, 1], [-260, 430]), top: interpolate(drag, [0, 1], [560, 250]), transform: `rotate(${(1 - drag) * -12}deg)`,
          width: 170, padding: 18, borderRadius: 16, background: "#e9eef7", color: "#14203a", fontFamily: fonts.sans, fontWeight: 700, fontSize: 18, textAlign: "center",
          boxShadow: "0 30px 60px rgba(0,0,0,.5)", opacity: at(f, 10, 18) }}>
          <FileUp size={48} color={colors.accentDeep} /><div>statement_nov.csv</div>
        </div>
      )}
      <Cursor keys={[{ f: 14, x: -150, y: 640 }, { f: IMPORT_DROP, x: 540, y: 330 }, { f: 120, x: 760, y: 480 }, { f: IMPORT_CLICK, x: 880, y: 585, click: true }]} />
    </StoryScene>
  );
};

// ------------------------------------------------------------------ Budgets & goals
export const BudgetsGoals: React.FC = () => {
  const { f } = useF();
  const fill = at(f, 20, 90);
  const budgets = [
    { name: "Groceries", spent: 228.85, limit: 300, tone: "blue" as const },
    { name: "Dining", spent: 180, limit: 150, tone: "red" as const },
    { name: "Transport", spent: 62, limit: 120, tone: "green" as const },
  ];
  const over = at(f, 88, 100);
  return (
    <StoryScene eyebrow="Budgets & goals" title="Budgets that *warn you early.*" sub="And goals you can watch fill up." hue="violet">
      <Card w={600} title="November budgets" appear={usePop(4)} style={{ left: 0, top: 40 }}>
        {budgets.map((b) => {
          const isOver = b.spent > b.limit;
          return (
            <div key={b.name} style={{ marginBottom: 26 }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 21, marginBottom: 10 }}>
                <span style={{ fontWeight: 600 }}>{b.name}</span>
                <span style={{ color: colors.muted, fontVariantNumeric: "tabular-nums" }}>{money(b.spent * fill)} / {money(b.limit)}</span>
              </div>
              <ProgressBar value={b.spent} max={b.limit} progress={fill} tone={isOver && over > 0.5 ? "red" : b.tone === "red" ? "blue" : b.tone} />
              {isOver && <div style={{ marginTop: 10 }}><Badge text="Over by $30.00 · heads up!" tone="red" appear={over} /></div>}
            </div>
          );
        })}
      </Card>
      <Card w={440} title="Goals" appear={usePop(16)} style={{ left: 650, top: 40 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 26, alignItems: "center" }}>
          {[{ n: "Emergency fund", v: 0.25, t: "$250 of $1,000", c: colors.positive }, { n: "Japan trip", v: 0.6, t: "$1,800 of $3,000", c: colors.accent }].map((g, i) => (
            <div key={g.n} style={{ display: "flex", alignItems: "center", gap: 22, width: "100%" }}>
              <Ring value={g.v * at(f, 30 + i * 12, 110 + i * 12)} size={130} color={g.c}
                label={<span style={{ fontSize: 28, fontWeight: 800 }}>{Math.round(g.v * 100 * at(f, 30 + i * 12, 110 + i * 12))}%</span>} />
              <div><div style={{ fontSize: 22, fontWeight: 700 }}>{g.n}</div><div style={{ fontSize: 18, color: colors.muted, marginTop: 4 }}>{g.t}</div></div>
            </div>
          ))}
        </div>
      </Card>
    </StoryScene>
  );
};

// ------------------------------------------------------------------ Subscriptions
export const SubscriptionsStory: React.FC = () => {
  const { f } = useF();
  const months = ["Aug", "Sep", "Oct", "Nov"];
  const subs = [
    { name: "Netflix", file: "netflix.svg", price: 15.49 },
    { name: "Spotify", file: "spotify.svg", price: 10.99 },
    { name: "iCloud+", file: "icloud.svg", price: 2.99 },
  ];
  const found = at(f, 96, 110);
  return (
    <StoryScene eyebrow="Subscriptions" title="Every subscription, *found.*" sub="See what each one really costs a year, and how to cancel it.">
      <Card w={700} title="Recurring charges" appear={usePop(2)} style={{ left: 0, top: 20 }} right={<Badge text="3 found automatically" tone="green" appear={found} />}>
        <div style={{ display: "grid", gridTemplateColumns: `200px repeat(${months.length}, 1fr)`, rowGap: 22, alignItems: "center" }}>
          <span />
          {months.map((m) => <span key={m} style={{ fontSize: 17, color: colors.muted, textAlign: "center" }}>{m}</span>)}
          {subs.map((s, r) => (
            <React.Fragment key={s.name}>
              <span style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 21, fontWeight: 600 }}><LogoTile file={s.file} size={44} />{s.name}</span>
              {months.map((m, c) => {
                const p = at(f, 14 + c * 12 + r * 4, 24 + c * 12 + r * 4);
                return <span key={m} style={{ justifySelf: "center", width: 22, height: 22, borderRadius: "50%", background: colors.accent, opacity: p,
                  transform: `scale(${p})`, boxShadow: `0 0 14px ${colors.accent}` }} />;
              })}
            </React.Fragment>
          ))}
        </div>
        <div style={{ height: 2, background: `linear-gradient(90deg, transparent, ${colors.accent}, transparent)`, margin: "24px 0 18px", opacity: found }} />
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          {subs.map((s, i) => <Badge key={s.name} text={`${s.name} · monthly · ${money(s.price)}`} tone="blue" appear={at(f, 100 + i * 6, 110 + i * 6)} />)}
        </div>
      </Card>
      <Card w={350} appear={usePop(110)} glow style={{ left: 740, top: 20, textAlign: "center" }}>
        <div style={{ fontSize: 20, color: colors.muted }}>You pay every year</div>
        <div style={{ fontSize: 58, fontWeight: 800, marginTop: 6, color: colors.text }}><Counter value={353.64} delay={112} duration={40} /></div>
      </Card>
      <Card w={350} title="How to cancel Netflix" appear={usePop(140)} style={{ left: 740, top: 260 }}>
        {["Open Account settings", "Choose Cancel membership", "Mark it cancelled here"].map((s, i) => (
          <div key={s} style={{ display: "flex", gap: 12, alignItems: "center", fontSize: 19, marginBottom: 14, opacity: at(f, 150 + i * 8, 160 + i * 8) }}>
            <span style={{ width: 30, height: 30, borderRadius: "50%", background: "rgba(61,151,255,.18)", display: "grid", placeItems: "center", fontWeight: 800, color: colors.accent, fontSize: 16 }}>{i + 1}</span>{s}
          </div>
        ))}
      </Card>
      <div style={{ position: "absolute", left: 0, top: 520, width: 700 }}>
        <Bars values={[29.47, 29.47, 29.47, 29.47, 29.47, 29.47]} labels={["Jun", "Jul", "Aug", "Sep", "Oct", "Nov"]} w={700} h={110} progress={at(f, 120, 175)} highlight={5} />
      </div>
    </StoryScene>
  );
};
