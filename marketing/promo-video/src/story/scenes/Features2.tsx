/** Act 2, part 2: split bills, smart receipts, reimbursements, vault, investments, analytics. */
import { ArrowRight, Camera, Check, FileText, Search, ShieldCheck } from "lucide-react";
import React from "react";
import { interpolate } from "remotion";
import { Counter } from "../../components/Callout";
import { colors, fonts } from "../../theme";
import { StoryScene } from "../StoryScene";
import { at, Avatar, Badge, Bars, Button, Card, Cursor, Donut, LineChart, MockPhone, money, Row, typed, useF, usePop } from "../ui";

// ------------------------------------------------------------------ Split bills
export const SPLIT_CLICKS = [104, 206];
export const SplitBills: React.FC = () => {
  const { f } = useF();
  const people = [{ n: "You", c: "#7cc0ff" }, { n: "Sam", c: "#39d6aa" }, { n: "Priya", c: "#b6a9ff" }];
  const amount = Math.min(120, Math.max(0, (f - 62) * 6));
  const balances = at(f, 112, 124);
  const settled = at(f, 208, 220);
  return (
    <StoryScene eyebrow="Split bills" title="Split bills *without the awkward.*" sub="Add it once. Everyone sees exactly who owes who." hue="teal">
      <Card w={520} title="Weekend trip" appear={usePop(2)} style={{ left: 0, top: 20 }}
        right={<div style={{ display: "flex" }}>{people.map((p, i) => <Avatar key={p.n} name={p.n} color={p.c} size={42} style={{ marginLeft: i ? -10 : 0 }} />)}</div>}>
        <div style={{ fontSize: 17, color: colors.muted, marginBottom: 8 }}>New expense</div>
        <div style={{ padding: "14px 18px", borderRadius: 14, background: "rgba(130,170,230,.08)", fontSize: 24, fontWeight: 600, marginBottom: 12, minHeight: 34 }}>
          {typed("Dinner at Luigi's", f, 24, 0.6)}<span style={{ opacity: f < 60 && Math.floor(f / 8) % 2 ? 1 : 0 }}>|</span>
        </div>
        <div style={{ padding: "14px 18px", borderRadius: 14, background: "rgba(130,170,230,.08)", fontSize: 40, fontWeight: 800, fontVariantNumeric: "tabular-nums" }}>{money(amount)}</div>
        <div style={{ display: "flex", gap: 10, margin: "16px 0 22px", flexWrap: "wrap" }}>
          <Badge text="Paid by You" tone="blue" appear={at(f, 80, 88)} />
          <Badge text="Split equally · 3 people" tone="green" appear={at(f, 86, 94)} />
        </div>
        <Button label="Add expense" press={at(f, SPLIT_CLICKS[0], SPLIT_CLICKS[0] + 8)} style={{ width: "100%", boxSizing: "border-box" }} />
      </Card>
      <Card w={520} title="Balances" appear={balances} glow style={{ left: 570, top: 20 }}>
        {people.slice(1).map((p, i) => {
          const s = i === 0 ? settled : 0;
          return (
            <div key={p.n} style={{ display: "flex", alignItems: "center", gap: 16, padding: "18px 6px", borderBottom: "1px solid rgba(130,170,230,.1)",
              opacity: at(f, 118 + i * 10, 130 + i * 10) }}>
              <Avatar name={p.n} color={p.c} />
              <ArrowRight size={24} color={colors.muted} />
              <Avatar name="You" color="#7cc0ff" />
              <div style={{ flex: 1, fontSize: 22, fontWeight: 600 }}>{p.n} owes you</div>
              {s > 0.5 ? <Badge text="Settled" tone="green" appear={s} size={18} />
                : <span style={{ fontSize: 26, fontWeight: 800, color: colors.positive, fontVariantNumeric: "tabular-nums" }}>{money(40)}</span>}
            </div>
          );
        })}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 24 }}>
          <span style={{ fontSize: 18, color: colors.muted }}>Each share: $40.00</span>
          <Button label="Settle up with Sam" tone="ghost" press={at(f, SPLIT_CLICKS[1], SPLIT_CLICKS[1] + 8)} icon={<Check size={20} />} />
        </div>
      </Card>
      <Cursor keys={[{ f: 70, x: 420, y: 330 }, { f: SPLIT_CLICKS[0] - 4, x: 260, y: 470, click: true }, { f: 160, x: 700, y: 400 }, { f: SPLIT_CLICKS[1] - 4, x: 960, y: 380, click: true }]} />
    </StoryScene>
  );
};

// ------------------------------------------------------------------ Smart receipts
export const RECEIPT_SNAP = 34;
export const Receipts: React.FC = () => {
  const { f } = useF();
  const scan = at(f, RECEIPT_SNAP + 4, RECEIPT_SNAP + 60);
  const fields = [
    { k: "Store", v: "Trader Joe's", d: 96 }, { k: "Date", v: "Nov 26, 2026", d: 108 },
    { k: "Total", v: "$38.47", d: 120 }, { k: "Category", v: "Groceries", d: 132 },
  ];
  const flash = interpolate(f, [RECEIPT_SNAP, RECEIPT_SNAP + 3, RECEIPT_SNAP + 12], [0, 0.9, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const items = [["Bananas", "1.29"], ["Greek yogurt", "5.49"], ["Salmon fillet", "12.99"], ["Sourdough", "4.99"], ["Avocados x4", "6.00"], ["Coffee beans", "7.71"]];
  return (
    <StoryScene eyebrow="Smart receipts" title="Snap it. *It reads itself.*" sub="Store, date and total pulled from the photo, then matched to the transaction." hue="violet">
      <MockPhone scale={0.82} style={{ left: 20, top: 0 }}>
        <div style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg,#0b1220,#101a2b)" }} />
        {/* the paper receipt */}
        <div style={{ position: "absolute", left: 50, top: 90, width: 290, padding: "26px 24px", background: "#f7f5ef", color: "#1b1b1b",
          fontFamily: "'Courier New', monospace", fontSize: 17, lineHeight: 1.55, boxShadow: "0 20px 40px rgba(0,0,0,.5)", transform: "rotate(-2deg)" }}>
          <div style={{ textAlign: "center", fontWeight: 800, fontSize: 21 }}>TRADER JOE'S</div>
          <div style={{ textAlign: "center", fontSize: 14, marginBottom: 10 }}>11/26/2026 18:42</div>
          {items.map(([n, p]) => <div key={n} style={{ display: "flex", justifyContent: "space-between" }}><span>{n}</span><span>{p}</span></div>)}
          <div style={{ borderTop: "2px dashed #555", marginTop: 10, paddingTop: 8, display: "flex", justifyContent: "space-between", fontWeight: 800, fontSize: 20 }}><span>TOTAL</span><span>38.47</span></div>
        </div>
        {/* scan line + frame corners */}
        <div style={{ position: "absolute", left: 30, right: 30, top: 80 + scan * 440, height: 4, background: colors.accent, boxShadow: `0 0 30px 8px ${colors.accent}`, opacity: scan > 0 && scan < 1 ? 1 : 0 }} />
        <div style={{ position: "absolute", left: 30, right: 30, top: 70, height: 470, border: `3px solid ${colors.accent}`, borderRadius: 20, opacity: 0.6 + 0.4 * Math.sin(f / 6) }} />
        <div style={{ position: "absolute", left: "50%", bottom: 50, transform: "translateX(-50%)", width: 78, height: 78, borderRadius: "50%",
          border: "5px solid #fff", display: "grid", placeItems: "center", background: f >= RECEIPT_SNAP ? colors.accent : "rgba(255,255,255,.15)" }}>
          <Camera size={34} color="#fff" />
        </div>
        <div style={{ position: "absolute", inset: 0, background: "#fff", opacity: flash }} />
      </MockPhone>
      <Card w={560} title="Receipt details" appear={usePop(88)} glow style={{ left: 470, top: 30 }} right={<Badge text="Read automatically" tone="violet" appear={at(f, 92, 100)} />}>
        {fields.map((x) => (
          <div key={x.k} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 4px", borderBottom: "1px solid rgba(130,170,230,.1)", opacity: at(f, x.d, x.d + 8) }}>
            <span style={{ fontSize: 19, color: colors.muted }}>{x.k}</span>
            <span style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 23, fontWeight: 700 }}>{x.v}<Check size={22} color={colors.positive} /></span>
          </div>
        ))}
        <div style={{ marginTop: 22, padding: 16, borderRadius: 16, background: "rgba(57,214,170,.1)", border: "1px solid rgba(57,214,170,.4)", display: "flex", gap: 12, alignItems: "center",
          fontSize: 19, opacity: at(f, 150, 162) }}>
          <ShieldCheck size={26} color={colors.positive} /> Matched to <b>Trader Joe's · Nov 26 · −$38.47</b>
        </div>
      </Card>
      <Cursor keys={[{ f: 8, x: 300, y: 760 }, { f: RECEIPT_SNAP - 2, x: 168, y: 640, click: true }, { f: 70, x: 220, y: 720 }]} />
    </StoryScene>
  );
};

// ------------------------------------------------------------------ Reimbursements
export const Reimbursements: React.FC = () => {
  const { f } = useF();
  const steps = ["Submitted", "Approved", "Part paid", "Paid"];
  const stage = Math.min(3, Math.floor(at(f, 20, 120) * 3.999));
  const line = at(f, 20, 120);
  const remaining = interpolate(f, [60, 90, 100, 125], [300, 200, 200, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <StoryScene eyebrow="Reimbursements" title="Know what work *owes you.*" sub="Every claim tracked from submitted to paid.">
      <Card w={1000} title="Conference hotel" appear={usePop(2)} style={{ left: 50, top: 60 }} right={<Badge text={stage === 3 ? "Paid in full" : steps[stage]} tone={stage === 3 ? "green" : "amber"} size={18} />}>
        <div style={{ position: "relative", height: 150, margin: "20px 30px 10px" }}>
          <div style={{ position: "absolute", left: 30, right: 30, top: 28, height: 6, borderRadius: 9, background: "rgba(130,170,230,.15)" }} />
          <div style={{ position: "absolute", left: 30, top: 28, height: 6, borderRadius: 9, width: `calc(${line * 100}% - ${line * 60}px)`, background: `linear-gradient(90deg, ${colors.accent}, ${colors.positive})`, boxShadow: `0 0 16px ${colors.positive}` }} />
          {steps.map((s, i) => {
            const done = i <= stage;
            return (
              <div key={s} style={{ position: "absolute", left: `calc(${(i / 3) * 100}% - ${(i / 3) * 60}px)`, top: 0, width: 60, textAlign: "center" }}>
                <div style={{ width: 60, height: 60, borderRadius: "50%", display: "grid", placeItems: "center", background: done ? colors.positive : colors.surfaceSoft,
                  border: `3px solid ${done ? colors.positive : colors.border}`, transform: `scale(${done ? 1 : 0.85})` }}>{done && <Check size={30} color="#04140e" strokeWidth={3} />}</div>
                <div style={{ marginTop: 14, fontSize: 19, fontWeight: 600, whiteSpace: "nowrap", transform: "translateX(-20%)", color: done ? colors.text : colors.muted }}>{s}</div>
              </div>
            );
          })}
        </div>
        <div style={{ display: "flex", gap: 20, marginTop: 30 }}>
          {[["Claimed", "$300.00"], ["Received", money(300 - remaining)], ["Still owed", money(remaining)]].map(([k, v]) => (
            <div key={k} style={{ flex: 1, padding: 20, borderRadius: 16, background: "rgba(130,170,230,.06)" }}>
              <div style={{ fontSize: 17, color: colors.muted }}>{k}</div><div style={{ fontSize: 32, fontWeight: 800, marginTop: 4, fontVariantNumeric: "tabular-nums" }}>{v}</div>
            </div>
          ))}
        </div>
      </Card>
    </StoryScene>
  );
};

// ------------------------------------------------------------------ Vault
export const Vault: React.FC = () => {
  const { f } = useF();
  const query = typed("warranty", f, 40, 0.5);
  const filtering = at(f, 52, 70);
  const docs = [
    { n: "Laptop warranty", s: "Expires in 214 days", match: true }, { n: "Car insurance.pdf", s: "Renews Mar 2027" },
    { n: "Lease agreement.pdf", s: "Signed Jan 2026" }, { n: "TV receipt", s: "Best Buy · $899" },
    { n: "Passport scan", s: "Personal" }, { n: "Tax return 2025.pdf", s: "Filed" },
  ];
  return (
    <StoryScene eyebrow="Receipt vault" title="Every document, *found in seconds.*" sub="Warranties, receipts and paperwork, safely in one place." hue="teal">
      <Card w={1000} title="Vault" appear={usePop(2)} style={{ left: 50, top: 20 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 18px", borderRadius: 14, background: "rgba(130,170,230,.08)", marginBottom: 22, fontSize: 22 }}>
          <Search size={22} color={colors.muted} />{query || <span style={{ color: colors.muted }}>Search documents</span>}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 18 }}>
          {docs.map((d, i) => {
            const dim = d.match ? 0 : filtering;
            return (
              <div key={d.n} style={{ padding: 20, borderRadius: 18, background: d.match ? `rgba(61,151,255,${0.06 + 0.12 * filtering})` : "rgba(130,170,230,.05)",
                border: `1px solid ${d.match && filtering > 0.5 ? colors.accent : "rgba(130,170,230,.15)"}`, opacity: at(f, 6 + i * 4, 16 + i * 4) * (1 - dim * 0.8),
                transform: `scale(${d.match ? 1 + 0.04 * filtering : 1 - 0.04 * dim})`, boxShadow: d.match ? `0 0 ${40 * filtering}px rgba(61,151,255,.35)` : undefined }}>
                <FileText size={34} color={d.match ? colors.accent : colors.muted} />
                <div style={{ fontSize: 20, fontWeight: 700, marginTop: 12 }}>{d.n}</div>
                <div style={{ marginTop: 8 }}>{d.match ? <Badge text={d.s} tone="amber" appear={1} /> : <span style={{ fontSize: 16, color: colors.muted }}>{d.s}</span>}</div>
              </div>
            );
          })}
        </div>
      </Card>
    </StoryScene>
  );
};

// ------------------------------------------------------------------ Investments
export const Investments: React.FC = () => {
  const { f } = useF();
  const prices = [100, 98, 104, 101, 108, 112, 109, 115, 118, 116, 120];
  return (
    <StoryScene eyebrow="Investments" title="Your investments, *and real profit.*" sub="Holdings, every trade and your actual return.">
      <Card w={1000} appear={usePop(2)} style={{ left: 50, top: 30 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
          <div>
            <div style={{ fontSize: 20, color: colors.muted }}>NVIDIA · NVDA · 6 shares</div>
            <div style={{ fontSize: 60, fontWeight: 800, marginTop: 4 }}><Counter value={720} delay={10} duration={50} /></div>
          </div>
          <div style={{ textAlign: "right" }}>
            <Badge text="+$119.40 (+19.88%)" tone="green" appear={at(f, 50, 62)} size={22} />
            <div style={{ fontSize: 17, color: colors.muted, marginTop: 10 }}>Unrealized return</div>
          </div>
        </div>
        <div style={{ margin: "24px 0" }}><LineChart points={prices} w={940} h={220} progress={at(f, 14, 90)} /></div>
        {[["Sold 4 shares", "$150.00 each", "+$600.00", 96], ["Bought 10 shares", "$100.00 each · fee $1.00", "−$1,000.00", 104]].map(([t, s, a, d]) => (
          <Row key={t as string} title={t as string} sub={s as string} amount={a as string} amountTone={(a as string).startsWith("+") ? "green" : undefined} appear={at(f, d as number, (d as number) + 10)} height={60} />
        ))}
      </Card>
    </StoryScene>
  );
};

// ------------------------------------------------------------------ Analytics
export const Analytics: React.FC = () => {
  const { f } = useF();
  const parts = [
    { n: "Groceries", v: 228.85, color: "#3d97ff" }, { n: "Shopping", v: 64.2, color: "#b6a9ff" },
    { n: "Subscriptions", v: 29.47, color: "#39d6aa" }, { n: "Transport", v: 18.9, color: "#f5b544" }, { n: "Dining", v: 12.5, color: "#ff708c" },
  ];
  const p = at(f, 10, 80);
  return (
    <StoryScene eyebrow="Analytics" title="See where it *all goes.*" sub="Spending by category and month, at a glance." hue="violet">
      <Card w={520} title="November spending" appear={usePop(2)} style={{ left: 0, top: 40 }}>
        <div style={{ display: "flex", gap: 26, alignItems: "center" }}>
          <Donut parts={parts} size={220} progress={p} center={<div style={{ textAlign: "center" }}><div style={{ fontSize: 30, fontWeight: 800 }}><Counter value={353.92} delay={10} duration={60} /></div><div style={{ fontSize: 15, color: colors.muted }}>spent</div></div>} />
          <div style={{ display: "flex", flexDirection: "column", gap: 12, fontFamily: fonts.sans }}>
            {parts.map((x, i) => (
              <div key={x.n} style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 18, opacity: at(f, 20 + i * 6, 30 + i * 6) }}>
                <span style={{ width: 14, height: 14, borderRadius: 4, background: x.color }} />{x.n}
              </div>
            ))}
          </div>
        </div>
      </Card>
      <Card w={540} title="Monthly spending" appear={usePop(14)} style={{ left: 560, top: 40 }}>
        <Bars values={[310, 280, 365, 298, 342, 354]} labels={["Jun", "Jul", "Aug", "Sep", "Oct", "Nov"]} w={480} h={230} progress={at(f, 20, 90)} highlight={5} />
      </Card>
    </StoryScene>
  );
};
