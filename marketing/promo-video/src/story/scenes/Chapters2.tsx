/** Chapters 04–05 on phones: subscriptions, split bills (two phones), receipts → vault. */
import { Bell, Camera, Check, FileText, Plus, Search, ShieldCheck } from "lucide-react";
import React from "react";
import { Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Counter } from "../../components/Callout";
import { colors, fonts } from "../../theme";
import { BEAT, beatPulse } from "../beat";
import { ChapterScene } from "../ChapterScene";
import { Laptop3D, Phone3D } from "../devices";
import { GlowCard } from "../fx";
import { MobileScreen, MRow, Sheet, Tap } from "../mobile";
import { at, Avatar, Badge, money, typed } from "../ui";

const pop = (f: number, fps: number, delay: number) => spring({ frame: f, fps, delay, config: { damping: 13, stiffness: 150, mass: 0.6 } });
const Logo: React.FC<{ file: string }> = ({ file }) => (
  <span style={{ width: 46, height: 46, borderRadius: 13, display: "grid", placeItems: "center", background: "#0b111b", border: `1px solid ${colors.border}` }}>
    <Img src={staticFile(`logos/${file}`)} style={{ width: 26, height: 26 }} />
  </span>
);

// ------------------------------------------------------------------ 04 Subscriptions (phone)
// Row tops in phone *content* coordinates (y = 0 just below the app header). Taps use the same space.
const SUBS = [
  { n: "Netflix", file: "netflix.svg", p: 15.49, y: 168 }, { n: "Spotify", file: "spotify.svg", p: 10.99, y: 250 },
  { n: "iCloud+", file: "icloud.svg", p: 2.99, y: 332 }, { n: "YouTube Premium", file: "youtube.svg", p: 13.99, y: 414 },
];
export const SUBS_TAP = 165;
export const Subscriptions: React.FC = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const phoneIn = spring({ frame: f, fps, delay: 2, config: { damping: 16 } });
  const sheet = at(f, SUBS_TAP + 4, SUBS_TAP + 16);
  const yearly = SUBS.reduce((a, s) => a + s.p * 12, 0);
  return (
    <ChapterScene n={4} tag="Find hidden costs" title="Every subscription, *found.*" sub="Spotted automatically in your bank data, with the real yearly cost and how to cancel.">
      <div style={{ position: "absolute", left: 330, top: 0 }}>
        <Phone3D height={760} pose={{ ry: -16 + 10 * phoneIn, rx: 6, y: (1 - phoneIn) * 300 }}>
          <MobileScreen title="Subscriptions" right={<Badge text={`${SUBS.filter((_, i) => f >= 40 + i * BEAT).length} found`} tone="green" />}>
            <div style={{ margin: "6px 16px 0", padding: 22, borderRadius: 22, background: "linear-gradient(135deg, rgba(61,151,255,.3), rgba(57,214,170,.18))", border: "1px solid rgba(124,192,255,.4)" }}>
              <div style={{ fontSize: 15, color: colors.muted }}>You pay every year</div>
              <div style={{ fontSize: 46, fontWeight: 900, letterSpacing: -1, transform: `scale(${1 + beatPulse(f) * 0.02})`, transformOrigin: "left" }}><Counter value={yearly} delay={40} duration={70} /></div>
              <div style={{ fontSize: 14, color: colors.muted }}>Detected from your bank · updated today</div>
            </div>
            {SUBS.map((s, i) => (
              <MRow key={s.n} y={s.y} left={<Logo file={s.file} />} title={s.n} sub="Monthly · renews Dec 25" appear={pop(f, fps, 40 + i * BEAT)}
                highlight={i === 0 ? at(f, SUBS_TAP - 10, SUBS_TAP) : 0} right={<span style={{ fontWeight: 800, fontSize: 18 }}>{money(s.p)}</span>} />
            ))}
            <Sheet open={sheet} height={360}>
              <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 18 }}><Logo file="netflix.svg" /><div><div style={{ fontSize: 22, fontWeight: 800 }}>Cancel Netflix</div><div style={{ fontSize: 14, color: colors.muted }}>Saves {money(15.49 * 12)} a year</div></div></div>
              {["Open netflix.com → Account", "Tap “Cancel membership”", "Mark it cancelled here"].map((t, i) => (
                <div key={t} style={{ display: "flex", gap: 12, alignItems: "center", fontSize: 17, marginBottom: 14, opacity: at(f, SUBS_TAP + 18 + i * 6, SUBS_TAP + 26 + i * 6) }}>
                  <span style={{ width: 30, height: 30, borderRadius: "50%", display: "grid", placeItems: "center", background: "rgba(61,151,255,.2)", color: colors.accent, fontWeight: 900 }}>{i + 1}</span>{t}
                </div>
              ))}
            </Sheet>
            <Tap x={200} y={SUBS[0].y + 35} at={SUBS_TAP} />
          </MobileScreen>
        </Phone3D>
      </div>
      {/* floating price chips orbiting the phone */}
      {SUBS.map((s, i) => {
        const a = pop(f, fps, 50 + i * BEAT);
        const pos = [[60, 120], [860, 180], [40, 470], [880, 520]][i];
        return (
          <GlowCard key={s.n} w={250} x={pos[0]} y={pos[1] + Math.sin((f + i * 20) / 22) * 10} appear={a} padding={16} radius={20}>
            <div style={{ display: "flex", alignItems: "center", gap: 12, fontFamily: fonts.sans }}><Logo file={s.file} /><div><div style={{ fontSize: 17, fontWeight: 800 }}>{s.n}</div>
              <div style={{ fontSize: 15, color: colors.negative, fontWeight: 700 }}>{money(s.p * 12)}/yr</div></div></div>
          </GlowCard>
        );
      })}
    </ChapterScene>
  );
};

// ------------------------------------------------------------------ 05a Split bills (your phone + Sam's phone)
// Button centres in phone *content* coordinates (y = 0 just below the app header); taps use the same values.
const ADD_BTN = { x: 195, y: 640 };      // "+ Add expense"
const SAVE_BTN = { x: 195, y: 660 };     // "Add" inside the 520px sheet (sheet top = 732 - 520 = 212)
const SETTLE_BTN = { x: 195, y: 520 };   // "Settle up"
const SHEET_TOP = 732 - 520;
export const SPLIT_TAPS = [36, 126, 236];
export const SplitBills: React.FC = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const people = [{ n: "You", c: "#7cc0ff" }, { n: "Sam", c: "#39d6aa" }, { n: "Priya", c: "#b6a9ff" }];
  const sheet = at(f, SPLIT_TAPS[0] + 4, SPLIT_TAPS[0] + 14) * (1 - at(f, SPLIT_TAPS[1] + 4, SPLIT_TAPS[1] + 14));
  const amount = Math.min(120, Math.max(0, (f - 70) * 5));
  const balances = at(f, SPLIT_TAPS[1] + 8, SPLIT_TAPS[1] + 20);
  const settled = f >= SPLIT_TAPS[2] + 4;
  const samPhone = spring({ frame: f, fps, delay: SPLIT_TAPS[1] + 20, config: { damping: 15 } });
  return (
    <ChapterScene n={5} tag="Share & split" title="Split bills *without the awkward.*" sub="Add it once. Everyone sees who owes who, and settling up takes one tap." hue="teal">
      {/* your phone */}
      <div style={{ position: "absolute", left: 120, top: 0 }}>
        <Phone3D height={760} pose={{ ry: 10, rx: 5 }}>
          <MobileScreen title="Weekend trip" back right={<div style={{ display: "flex" }}>{people.map((p, i) => <Avatar key={p.n} name={p.n} color={p.c} size={34} style={{ marginLeft: i ? -8 : 0 }} />)}</div>}>
            <div style={{ margin: "8px 16px", padding: 20, borderRadius: 20, background: "rgba(130,170,230,.07)", border: `1px solid ${colors.border}` }}>
              <div style={{ fontSize: 15, color: colors.muted }}>Group total</div>
              <div style={{ fontSize: 40, fontWeight: 900 }}>{money(balances > 0 ? 420 : 300)}</div>
            </div>
            {balances <= 0 ? (
              <>
                <MRow y={120} left={<Avatar name="Sam" color="#39d6aa" size={42} />} title="Gas" sub="Paid by Sam" right={<b>$180.00</b>} />
                <MRow y={200} left={<Avatar name="Priya" color="#b6a9ff" size={42} />} title="Airbnb deposit" sub="Paid by Priya" right={<b>$120.00</b>} />
              </>
            ) : (
              <>
                <div style={{ position: "absolute", left: 22, top: 118, fontSize: 15, color: colors.muted, letterSpacing: 2, opacity: balances }}>BALANCES</div>
                {people.slice(1).map((p, i) => (
                  <MRow key={p.n} y={150 + i * 82} appear={pop(f, fps, SPLIT_TAPS[1] + 14 + i * 8)} left={<Avatar name={p.n} color={p.c} size={42} />}
                    title={`${p.n} owes you`} sub="Dinner at Luigi's" highlight={i === 0 && settled ? 1 : 0}
                    right={i === 0 && settled ? <Badge text="Settled ✓" tone="green" size={15} /> : <b style={{ color: colors.positive, fontSize: 19 }}>{money(40)}</b>} />
                ))}
                <div style={{ position: "absolute", left: SETTLE_BTN.x - 160, top: SETTLE_BTN.y - 28, width: 320, height: 56, borderRadius: 16, display: "grid", placeItems: "center",
                  fontSize: 18, fontWeight: 800, background: settled ? colors.positive : "rgba(130,170,230,.12)", color: settled ? "#04140e" : colors.text, border: `1px solid ${colors.border}`, opacity: balances }}>
                  {settled ? "Sam paid you $40.00" : "Settle up with Sam"}
                </div>
              </>
            )}
            {balances <= 0 && (
              <div style={{ position: "absolute", left: ADD_BTN.x - 160, top: ADD_BTN.y - 28, width: 320, height: 56, borderRadius: 16, display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                fontSize: 18, fontWeight: 800, background: colors.accentDeep, boxShadow: "0 10px 30px rgba(31,116,224,.45)" }}><Plus size={20} /> Add expense</div>
            )}
            <Sheet open={sheet} height={520}>
              <div style={{ fontSize: 22, fontWeight: 800, marginBottom: 16 }}>New expense</div>
              <div style={{ padding: "14px 16px", borderRadius: 14, background: "rgba(130,170,230,.08)", fontSize: 20, fontWeight: 600, minHeight: 28, marginBottom: 12 }}>
                {typed("Dinner at Luigi's", f, SPLIT_TAPS[0] + 14, 0.7)}</div>
              <div style={{ fontSize: 46, fontWeight: 900, margin: "8px 0 16px", fontVariantNumeric: "tabular-nums" }}>{money(amount)}</div>
              <div style={{ display: "flex", gap: 10, marginBottom: 12 }}>
                {people.map((p, i) => { const on = f >= 96 + i * 6; return (
                  <div key={p.n} style={{ flex: 1, padding: "10px 0", borderRadius: 14, textAlign: "center", fontSize: 15, fontWeight: 700,
                    background: on ? "rgba(57,214,170,.18)" : "rgba(130,170,230,.06)", border: `1px solid ${on ? colors.positive : colors.border}` }}>
                    <Avatar name={p.n} color={p.c} size={30} /><div style={{ marginTop: 4 }}>{p.n} · $40</div></div>); })}
              </div>
              <div style={{ position: "absolute", left: SAVE_BTN.x - 160, top: SAVE_BTN.y - SHEET_TOP - 28, width: 320, height: 56, borderRadius: 16, display: "grid", placeItems: "center",
                fontSize: 18, fontWeight: 800, background: colors.accentDeep }}>Add · split 3 ways</div>
            </Sheet>
            <Tap x={ADD_BTN.x} y={ADD_BTN.y} at={SPLIT_TAPS[0]} />
            <Tap x={SAVE_BTN.x} y={SAVE_BTN.y} at={SPLIT_TAPS[1]} />
            <Tap x={SETTLE_BTN.x} y={SETTLE_BTN.y} at={SPLIT_TAPS[2]} />
          </MobileScreen>
        </Phone3D>
      </div>
      {/* Sam's phone: gets the notification, then pays */}
      <div style={{ position: "absolute", left: 640, top: 60, opacity: samPhone }}>
        <Phone3D height={680} pose={{ ry: -14, rx: 5, x: (1 - samPhone) * 200 }}>
          <MobileScreen title="Sam's phone">
            <div style={{ margin: "10px 16px", padding: 18, borderRadius: 20, background: "rgba(25,38,59,.95)", border: "1px solid rgba(124,192,255,.4)", display: "flex", gap: 12,
              transform: `translateY(${(1 - pop(f, fps, SPLIT_TAPS[1] + 34)) * -80}px)` }}>
              <Bell size={26} color={colors.accent} />
              <div><div style={{ fontWeight: 800, fontSize: 17 }}>StalkMoney · Weekend trip</div><div style={{ fontSize: 15, color: colors.muted, marginTop: 2 }}>You owe Alex $40.00 for Dinner at Luigi's</div></div>
            </div>
            {settled && (
              <div style={{ margin: "20px 16px", padding: 24, borderRadius: 20, textAlign: "center", background: "rgba(57,214,170,.12)", border: `1px solid ${colors.positive}` }}>
                <div style={{ width: 70, height: 70, margin: "0 auto 12px", borderRadius: "50%", background: colors.positive, display: "grid", placeItems: "center",
                  transform: `scale(${pop(f, fps, SPLIT_TAPS[2] + 4)})` }}><Check size={42} color="#04140e" strokeWidth={3} /></div>
                <div style={{ fontSize: 22, fontWeight: 800 }}>All settled</div><div style={{ color: colors.muted, fontSize: 15 }}>Paid Alex $40.00</div>
              </div>
            )}
          </MobileScreen>
        </Phone3D>
      </div>
      {/* confetti on settle */}
      {settled && Array.from({ length: 26 }, (_, i) => {
        const t = f - SPLIT_TAPS[2] - 4;
        const ang = (i / 26) * Math.PI * 2;
        const d = t * (9 + (i % 5));
        return <div key={i} style={{ position: "absolute", left: 300 + Math.cos(ang) * d, top: 420 + Math.sin(ang) * d + t * t * 0.08, width: 12, height: 6, borderRadius: 2,
          background: [colors.positive, colors.accent, "#f5b544", "#b6a9ff"][i % 4], transform: `rotate(${t * 20 + i * 30}deg)`, opacity: Math.max(0, 1 - t / 40) }} />;
      })}
    </ChapterScene>
  );
};

// ------------------------------------------------------------------ 05b Receipts → vault
export const RECEIPT_SNAP_F = 30;
export const VAULT_AT = 168;
export const ReceiptsVault: React.FC = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const scan = at(f, RECEIPT_SNAP_F + 2, RECEIPT_SNAP_F + 50);
  const flash = interpolate(f, [RECEIPT_SNAP_F, RECEIPT_SNAP_F + 2, RECEIPT_SNAP_F + 12], [0, 0.95, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const lock = at(f, RECEIPT_SNAP_F - 16, RECEIPT_SNAP_F);
  const toVault = at(f, VAULT_AT - 10, VAULT_AT + 10);
  const items = [["Bananas", "1.29"], ["Greek yogurt", "5.49"], ["Salmon fillet", "12.99"], ["Sourdough", "4.99"], ["Avocados x4", "6.00"], ["Coffee beans", "7.71"]];
  const fields = [["Store", "Trader Joe's"], ["Date", "Nov 26, 2026"], ["Total", "$38.47"], ["Category", "Groceries"]];
  const docs = [{ n: "Laptop warranty", s: "Expires in 214 days", m: true }, { n: "Car insurance.pdf", s: "Renews Mar 2027" }, { n: "Lease agreement.pdf", s: "Signed Jan 2026" },
    { n: "Trader Joe's receipt", s: "Just added", fresh: true }, { n: "Passport scan", s: "Personal" }, { n: "Tax return 2025.pdf", s: "Filed" }];
  const query = typed("warranty", f, VAULT_AT + 40, 0.5);
  const filter = at(f, VAULT_AT + 56, VAULT_AT + 70);
  return (
    <ChapterScene n={5} tag="Capture everything" title={toVault < 0.5 ? "Snap it. *It reads itself.*" : "Every document, *in seconds.*"}
      sub={toVault < 0.5 ? "Store, date and total pulled from the photo, then matched to the right transaction." : "Warranties, receipts and paperwork, safely in your vault."} hue="violet">
      {/* phone camera */}
      <div style={{ position: "absolute", left: 40, top: 0, opacity: 1 - toVault, transform: `translateX(${-toVault * 200}px)` }}>
        <Phone3D height={760} pose={{ ry: 12, rx: 4 }}>
          <div style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg,#1a1f27,#0b0e13)" }} />
          <div style={{ position: "absolute", left: 55, top: 120, width: 280, padding: "24px 22px", background: "#f7f5ef", color: "#1b1b1b", fontFamily: "'Courier New', monospace", fontSize: 16,
            lineHeight: 1.6, transform: "rotate(-3deg) perspective(600px) rotateX(8deg)", boxShadow: "0 30px 50px rgba(0,0,0,.6)" }}>
            <div style={{ textAlign: "center", fontWeight: 900, fontSize: 21 }}>TRADER JOE'S</div>
            <div style={{ textAlign: "center", fontSize: 13, marginBottom: 10 }}>11/26/2026 18:42</div>
            {items.map(([n, p]) => <div key={n} style={{ display: "flex", justifyContent: "space-between" }}><span>{n}</span><span>{p}</span></div>)}
            <div style={{ borderTop: "2px dashed #555", marginTop: 10, paddingTop: 8, display: "flex", justifyContent: "space-between", fontWeight: 900, fontSize: 20 }}><span>TOTAL</span><span>38.47</span></div>
          </div>
          {/* corner brackets lock on */}
          {[[0, 0], [1, 0], [0, 1], [1, 1]].map(([cx, cy], i) => (
            <div key={i} style={{ position: "absolute", width: 46, height: 46, left: cx ? 330 - 46 + (1 - lock) * 20 : 40 - (1 - lock) * 20, top: cy ? 600 - 46 + (1 - lock) * 20 : 100 - (1 - lock) * 20,
              borderColor: colors.accent, borderStyle: "solid", borderWidth: `${cy ? 0 : 5}px ${cx ? 5 : 0}px ${cy ? 5 : 0}px ${cx ? 0 : 5}px`, borderRadius: 10 }} />
          ))}
          <div style={{ position: "absolute", left: 40, right: 60, top: 100 + scan * 500, height: 4, background: colors.accent, boxShadow: `0 0 34px 10px ${colors.accent}`, opacity: scan > 0 && scan < 1 ? 1 : 0 }} />
          <div style={{ position: "absolute", left: "50%", bottom: 46, transform: `translateX(-50%) scale(${f >= RECEIPT_SNAP_F && f < RECEIPT_SNAP_F + 5 ? 0.88 : 1})`, width: 82, height: 82, borderRadius: "50%",
            border: "5px solid #fff", display: "grid", placeItems: "center", background: f >= RECEIPT_SNAP_F ? colors.accent : "rgba(255,255,255,.15)" }}><Camera size={34} color="#fff" /></div>
          <div style={{ position: "absolute", inset: 0, background: "#fff", opacity: flash }} />
          <Tap x={195} y={844 - 46 - 41} at={RECEIPT_SNAP_F} />
        </Phone3D>
      </div>
      {/* extracted fields fly out on the beat */}
      <GlowCard w={560} x={560} y={80} appear={pop(f, fps, RECEIPT_SNAP_F + 50) * (1 - toVault)} accent="#b6a9ff" shineAt={RECEIPT_SNAP_F + 60}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14, fontFamily: fonts.sans }}>
          <span style={{ fontSize: 24, fontWeight: 800 }}>Receipt details</span><Badge text="Read automatically" tone="violet" />
        </div>
        {fields.map(([k, v], i) => {
          const d = RECEIPT_SNAP_F + 56 + i * (BEAT / 2);
          const a = pop(f, fps, d);
          return (
            <div key={k} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "13px 4px", borderBottom: "1px solid rgba(130,170,230,.1)",
              fontFamily: fonts.sans, opacity: a, transform: `translateX(${(1 - a) * -120}px)` }}>
              <span style={{ fontSize: 18, color: colors.muted }}>{k}</span><span style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 22, fontWeight: 800 }}>{v}<Check size={22} color={colors.positive} /></span>
            </div>
          );
        })}
        <div style={{ marginTop: 18, padding: 14, borderRadius: 14, background: "rgba(57,214,170,.1)", border: "1px solid rgba(57,214,170,.45)", display: "flex", gap: 10, alignItems: "center",
          fontFamily: fonts.sans, fontSize: 18, opacity: at(f, RECEIPT_SNAP_F + 100, RECEIPT_SNAP_F + 110) }}>
          <ShieldCheck size={24} color={colors.positive} /> Matched to <b>Trader Joe's · −$38.47</b>
        </div>
      </GlowCard>
      {/* the vault on the laptop */}
      <div style={{ position: "absolute", left: 40, top: 40, opacity: toVault, transform: `translateX(${(1 - toVault) * 300}px)` }}>
        <Laptop3D width={1060} pose={{ ry: -6, rx: 4 }}>
          <div style={{ position: "absolute", inset: 0, background: "linear-gradient(160deg,#0d1a2b,#070b12 60%)", fontFamily: fonts.sans, color: colors.text, padding: 36, boxSizing: "border-box" }}>
            <div style={{ fontSize: 32, fontWeight: 800, marginBottom: 18 }}>Receipt Vault</div>
            <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "16px 20px", borderRadius: 16, background: "rgba(130,170,230,.08)", fontSize: 22, marginBottom: 24 }}>
              <Search size={22} color={colors.muted} />{query || <span style={{ color: colors.muted }}>Search documents</span>}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 20 }}>
              {docs.map((d, i) => {
                const dim = d.m ? 0 : filter;
                return (
                  <div key={d.n} style={{ padding: 22, borderRadius: 20, minHeight: 150, boxSizing: "border-box",
                    background: d.m ? `rgba(61,151,255,${0.06 + 0.16 * filter})` : d.fresh ? "rgba(182,169,255,.1)" : "rgba(130,170,230,.05)",
                    border: `1px solid ${d.m && filter > 0.5 ? colors.accent : d.fresh ? "rgba(182,169,255,.5)" : "rgba(130,170,230,.15)"}`,
                    opacity: at(f, VAULT_AT + i * 4, VAULT_AT + 10 + i * 4) * (1 - dim * 0.82), transform: `scale(${d.m ? 1 + 0.05 * filter : 1 - 0.05 * dim})`,
                    boxShadow: d.m ? `0 0 ${50 * filter}px rgba(61,151,255,.4)` : undefined }}>
                    <FileText size={34} color={d.m ? colors.accent : colors.muted} />
                    <div style={{ fontSize: 20, fontWeight: 800, marginTop: 12 }}>{d.n}</div>
                    <div style={{ marginTop: 8 }}>{d.m ? <Badge text={d.s} tone="amber" /> : <span style={{ fontSize: 15, color: colors.muted }}>{d.s}</span>}</div>
                  </div>
                );
              })}
            </div>
          </div>
        </Laptop3D>
      </div>
    </ChapterScene>
  );
};
