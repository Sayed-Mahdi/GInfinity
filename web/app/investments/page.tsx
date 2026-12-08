"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { ArrowDownLeft, ArrowUpRight, CircleHelp, Landmark, Pencil, Plus, RefreshCw, ShieldCheck, Trash2, X } from "lucide-react";
import { investmentsApi, type InvestmentAsset, type InvestmentListing } from "@/lib/api";
import { InvestmentAssetLogo } from "@/components/investment-asset-logo";
import { marketPricesApi, type MarketPriceListing, type MarketQuote } from "@/lib/market-prices-api";
import s from "./investments.module.css";

const dollars = (v: string | number | null | undefined) => "$" + Number(v ?? 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const signedDollars = (v: number) => (v < 0 ? "−" : "+") + dollars(Math.abs(v));
const qtyText = (v: string | number) => Number(v).toLocaleString("en-US", { maximumFractionDigits: 8 });
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
type Dialog = "asset" | "trade" | "price" | "connect" | null;

export default function InvestmentsPage() {
  const [data, setData] = useState<InvestmentListing | null>(null);
  const [market, setMarket] = useState<MarketPriceListing | null>(null);
  const [marketError, setMarketError] = useState("");
  const [marketLoading, setMarketLoading] = useState(false);
  const [automatic, setAutomatic] = useState(true);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showAllTrades, setShowAllTrades] = useState(false);
  const [symbol, setSymbol] = useState("");
  const [name, setName] = useState("");
  const [assetType, setAssetType] = useState<InvestmentAsset["asset_type"]>("stock");
  const [side, setSide] = useState<"buy" | "sell">("buy");
  const [tradeQty, setTradeQty] = useState("");
  const [tradePrice, setTradePrice] = useState("");
  const [fee, setFee] = useState("0");
  const [tradeDate, setTradeDate] = useState(today);
  const [tradeNote, setTradeNote] = useState("");
  const [markPrice, setMarkPrice] = useState("");
  const [markDate, setMarkDate] = useState(today);

  // Quote overlay only: values from the ledger remain unchanged in PostgreSQL.
  // Unsupported assets, unavailable quotes and an unconfigured provider retain
  // manually entered prices. Missing both leaves holdings visibly unpriced.
  const marketBySymbol = useMemo(() => new Map(
    (market?.quotes ?? []).filter(q => q.status === "ok" && q.price && Number(q.price) > 0)
      .map(q => [q.symbol.toUpperCase(), q] as const)
  ), [market]);
  const effectiveAssets = useMemo(() => (data?.assets ?? []).map(asset => {
    const quote = automatic && (asset.asset_type === "stock" || asset.asset_type === "etf")
      ? marketBySymbol.get(asset.symbol.toUpperCase()) : undefined;
    if (!quote || !quote.price) return { ...asset, market_quote: undefined as MarketQuote | undefined };
    const qty = Number(asset.quantity);
    const unitPrice = Number(quote.price);
    const basis = Number(asset.cost_basis);
    if (!Number.isFinite(qty) || !Number.isFinite(basis) || !Number.isFinite(unitPrice) || unitPrice <= 0) {
      return { ...asset, market_quote: undefined as MarketQuote | undefined };
    }
    const mark = qty > 0 ? qty * unitPrice : null;
    return {
      ...asset,
      marked_price: quote.price,
      marked_value: mark === null ? null : mark.toFixed(2),
      unrealized: mark === null ? null : (mark - basis).toFixed(2),
      market_quote: quote as MarketQuote | undefined,
    };
  }), [data, automatic, marketBySymbol]);
  const selected = effectiveAssets.find(a => a.id === selectedId) ?? null;
  const cost = Number(data?.summary.open_cost_basis ?? 0);
  const realized = Number(data?.summary.realized ?? 0);
  const value = effectiveAssets.reduce((n, a) => n + (a.marked_value === null ? 0 : Number(a.marked_value)), 0);
  const unrealized = effectiveAssets.reduce((n, a) => n + (a.unrealized === null ? 0 : Number(a.unrealized)), 0);
  const unpriced = effectiveAssets.filter(a => Number(a.quantity) > 0 && a.marked_value === null).length;
  const marketCount = effectiveAssets.filter(a => a.market_quote && Number(a.quantity) > 0).length;

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const next = await investmentsApi.list();
      setData(next);
      setSelectedId(previous => previous !== null && next.assets.some(a => a.id === previous) ? previous : (next.assets[0]?.id ?? null));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const refreshMarket = useCallback(async () => {
    setMarketLoading(true);
    try {
      const next = await marketPricesApi.list();
      setMarket(next);
      setMarketError("");
    } catch (e) {
      // Keep any earlier observation, but surface that refresh failed.
      setMarketError((e as Error).message);
    } finally {
      setMarketLoading(false);
    }
  }, []);
  const symbolsSignature = data?.assets.map(a => `${a.symbol}:${a.asset_type}`).join("|") ?? "";
  useEffect(() => {
    if (!data) return;
    void refreshMarket();
    const timer = window.setInterval(() => { if (!document.hidden) void refreshMarket(); }, 90_000);
    const onVisible = () => { if (!document.hidden) void refreshMarket(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", onVisible); };
    // Refresh on a change to the list of tracked symbols, not price calculations.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshMarket, symbolsSignature]);

  const apply = (next: InvestmentListing) => {
    setData(next);
    setSelectedId(previous => previous !== null && next.assets.some(a => a.id === previous) ? previous : (next.assets[0]?.id ?? null));
  };
  const selectedGain = selected?.unrealized == null ? null : Number(selected.unrealized);
  const selectedCost = Number(selected?.cost_basis ?? 0);
  const selectedPct = selectedGain !== null && selectedCost > 0 ? 100 * selectedGain / selectedCost : null;
  // Percentage change must use only holdings with recorded prices. The API's
  // open_cost_basis includes unpriced positions, while unrealized P/L does not.
  const pricedBasis = effectiveAssets.reduce((sum, asset) =>
    asset.marked_value !== null && Number(asset.quantity) > 0
      ? sum + Number(asset.cost_basis)
      : sum, 0);
  const portfolioPercent = pricedBasis > 0 ? (100 * unrealized / pricedBasis) : null;
  const visibleTrades = useMemo(() => selected?.trades.slice(0, showAllTrades ? undefined : 3) ?? [], [selected, showAllTrades]);

  const select = (id: number) => { setSelectedId(id); setShowAllTrades(false); setNotice(""); };
  const openTrade = (asset: InvestmentAsset) => {
    setSelectedId(asset.id); setSide("buy"); setTradeQty(""); setTradePrice(""); setFee("0");
    setTradeDate(today()); setTradeNote(""); setError(""); setDialog("trade");
  };
  const openPrice = (asset: InvestmentAsset) => {
    setSelectedId(asset.id);
    setMarkPrice(data?.assets.find(item => item.id === asset.id)?.marked_price || "");
    setMarkDate(today()); setError(""); setDialog("price");
  };
  const closeDialog = () => { if (!busy) setDialog(null); };

  async function createAsset(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setError("");
    try {
      const next = await investmentsApi.asset({ symbol, name, asset_type: assetType });
      apply(next);
      const created = next.assets.find(a => a.symbol === symbol.trim().toUpperCase());
      if (created) setSelectedId(created.id);
      setSymbol(""); setName(""); setAssetType("stock"); setDialog(null);
      setNotice("Investment added to your manual portfolio. No trade was placed.");
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  async function recordTrade(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); if (!selected) return;
    setBusy(true); setError("");
    try {
      const next = await investmentsApi.trade(selected.id, {
        side, quantity: tradeQty, unit_price: tradePrice, fee: fee || "0", traded_on: tradeDate, note: tradeNote.trim() || null,
      });
      apply(next); setDialog(null); setShowAllTrades(false);
      setNotice(`${side === "buy" ? "Purchase" : "Sale"} recorded manually. No brokerage order was placed.`);
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  async function mark(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); if (!selected) return;
    setBusy(true); setError("");
    try {
      apply(await investmentsApi.mark(selected.id, { price: markPrice, marked_on: markDate }));
      setDialog(null); setNotice("Manual fallback price saved. An available market quote will take precedence in the dashboard.");
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  async function undoTrade(asset: InvestmentAsset, tradeId: number) {
    if (!window.confirm(`Undo the latest ${asset.symbol} trade? This will recalculate your manual cost basis.`)) return;
    setBusy(true); setError("");
    try {
      apply(await investmentsApi.undoTrade(asset.id, tradeId));
      setNotice("Latest trade removed.");
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  async function deleteAsset(asset: InvestmentAsset) {
    if (!window.confirm(`Delete ${asset.symbol}? An asset with trades must have those trades undone first.`)) return;
    setBusy(true); setError("");
    try {
      apply(await investmentsApi.removeAsset(asset.id));
      setNotice("Empty asset removed.");
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }

  return <div className={s.page}>
    <header className={s.heading}>
      <h1>Investments</h1>
      <div className={s.headingActions}>
        <button className={s.iconButton} type="button" onClick={() => void load()} title="Refresh portfolio" aria-label="Refresh portfolio" disabled={loading}><RefreshCw size={15}/></button>
        <button className={s.outlineButton} type="button" onClick={() => { setError(""); setDialog("connect"); }}><Landmark size={15}/> Connect Brokerage</button>
        <button className={s.primaryButton} type="button" onClick={() => { setError(""); setDialog("asset"); }}><Plus size={15}/> Add Asset</button>
      </div>
    </header>
    {error && !dialog && <div className={s.error} role="alert">{error}</div>}
    {notice && <div className={s.notice} role="status">{notice}<button type="button" onClick={() => setNotice("")} aria-label="Dismiss notice"><X size={13}/></button></div>}
    <div className={s.marketBar} role="status">
      <div className={s.marketStatus}>
        <span className={marketCount ? s.marketDot : s.marketIdle}/>
        <strong>{!market ? (marketError ? "Market prices unavailable" : "Checking market prices…") : !market.configured ? "Market prices not configured" : !automatic ? "Using manual prices" : marketCount ? `${marketCount} holding${marketCount === 1 ? "" : "s"} using market quotes` : "No market quotes available"}</strong>
        <small>{market?.provider ?? "Manual fallback"} · Auto-check every 90s · Price timing depends on data plan</small>
        {marketError && <small className={s.negative}>Refresh failed: {marketError}</small>}
      </div>
      <div className={s.marketButtons}>
        <button className={s.outlineButton} type="button" disabled={!market?.configured} aria-pressed={automatic} onClick={() => setAutomatic(v => !v)}>{automatic ? "Automatic prices on" : "Manual prices only"}</button>
        <button className={s.iconButton} type="button" title="Refresh market quotes" aria-label="Refresh market quotes" disabled={marketLoading} onClick={() => void refreshMarket()}><RefreshCw size={15}/></button>
      </div>
    </div>


    <section className={s.summary} aria-label="Portfolio overview">
      <div className={s.metric}>
        <span>Portfolio Value</span><strong>{dollars(value)}</strong>
        {portfolioPercent !== null ? <small className={unrealized < 0 ? s.negative : unrealized > 0 ? s.positive : ""}>
          {signedDollars(unrealized)} ({portfolioPercent >= 0 ? "+" : ""}{portfolioPercent.toFixed(2)}%) <span className={s.returnQualifier}>unrealized</span>
        </small> : <small>No priced positions yet</small>}
        {unpriced > 0 && <small>{unpriced} unpriced holding{unpriced === 1 ? "" : "s"} excluded</small>}
      </div>
      <div className={s.metric}><span>Total Invested</span><strong>{dollars(cost)}</strong><small>Open cost basis, including fees</small></div>
      <div className={s.metric}><span>Realized P/L</span><strong className={realized < 0 ? s.negative : realized > 0 ? s.positive : ""}>{realized === 0 ? dollars(0) : signedDollars(realized)}</strong><small>From recorded sales</small></div>
      <div className={s.metric}><span>Holdings</span><strong>{data?.assets.length ?? 0}</strong><small>Assets in your portfolio</small></div>
    </section>

    <div className={s.portfolioWorkspace}>
      <section className={`${s.panel} ${s.portfolioPanel}`} aria-label="Portfolio holdings">
        <div className={s.sectionHeading}><h2>My Holdings</h2><span>Select an asset</span></div>
        {loading && !data ? <div className={s.empty}>Loading holdings…</div>
          : !data?.assets.length ? <div className={s.empty}><strong>No investments recorded yet</strong><p>Add an asset, then record a purchase and a price snapshot.</p><button className={s.outlineButton} type="button" onClick={() => setDialog("asset")}><Plus size={14}/> Add first asset</button></div>
          : <div className={s.holdingsScroll} tabIndex={0} aria-label="Scrollable portfolio holdings list">
            {effectiveAssets.map(a => {
              const gain = a.unrealized === null ? null : Number(a.unrealized);
              const basis = Number(a.cost_basis);
              const percentage = gain !== null && basis > 0 ? (100 * gain / basis) : null;
              return <button type="button" key={a.id} className={s.holding} data-selected={selectedId === a.id} aria-pressed={selectedId === a.id} onClick={() => select(a.id)}>
                <InvestmentAssetLogo symbol={a.symbol} name={a.name} className={s.logo}/>
                <div className={s.holdingIdentity}><strong>{a.symbol}</strong><small>{a.name} · {qtyText(a.quantity)} {a.asset_type === "stock" || a.asset_type === "etf" ? "shares" : "units"}</small></div>
                <div className={s.holdingAmounts}>
                  <strong>{Number(a.quantity) === 0 ? "No position" : a.marked_value === null ? "Unpriced" : dollars(a.marked_value)}</strong>
                  <small className={gain === null ? "" : gain < 0 ? s.negative : gain > 0 ? s.positive : ""}>{Number(a.quantity) === 0 ? "Record a buy" : gain === null ? "Set a price" : `${percentage !== null ? `${percentage >= 0 ? "+" : ""}${percentage.toFixed(2)}%` : signedDollars(gain)}`}</small>
                </div>
                {a.market_quote && <span className={s.quoteIndicator} title={`Finnhub quote as of ${new Date(a.market_quote.quoted_at!).toLocaleString()}`}>Market</span>}
              </button>;
            })}
          </div>}
      </section>

      <section className={`${s.panel} ${s.selectedPanel}`} aria-label={selected ? `${selected.symbol} holding details and trade history` : "Holding details"}>
        {selected ? <>
          <div className={s.detailTitle}>
            <InvestmentAssetLogo symbol={selected.symbol} name={selected.name} className={s.largeLogo}/>
            <div className={s.detailIdentity}><h2>{selected.symbol} <span>· Holding Details</span></h2><p>{selected.name}</p></div>
            <span className={s.assetTag}>{selected.asset_type.toUpperCase()}</span>
          </div>
          <div className={s.detailStats}>
            <div><span>{selected.asset_type === "stock" || selected.asset_type === "etf" ? "Shares owned" : "Units owned"}</span><strong>{qtyText(selected.quantity)}</strong></div>
            <div><span>Average buy</span><strong>{selected.average_cost == null ? "—" : dollars(selected.average_cost)}</strong></div>
            <div><span>{selected.market_quote ? "Market price" : "Recorded price"}</span><strong>{selected.marked_price == null ? "—" : dollars(selected.marked_price)}</strong></div>
            <div><span>Unrealized return</span><strong className={selectedGain === null ? "" : selectedGain < 0 ? s.negative : selectedGain > 0 ? s.positive : ""}>{Number(selected.quantity) === 0 ? "No position" : selectedGain === null ? "Unpriced" : `${signedDollars(selectedGain)}${selectedPct !== null ? ` (${selectedPct >= 0 ? "+" : ""}${selectedPct.toFixed(2)}%)` : ""}`}</strong></div>
          </div>
          <div className={s.detailActions}>
            <button type="button" className={s.primaryButton} onClick={() => openTrade(selected)}><Plus size={15}/> Record Trade</button>
            <button type="button" className={s.outlineButton} onClick={() => openPrice(selected)}><Pencil size={15}/> Update Price</button>
            {selected.trades.length === 0 && <button className={s.deleteButton} type="button" onClick={() => void deleteAsset(selected)} disabled={busy}><Trash2 size={14}/> Delete empty asset</button>}
          </div>
          <div className={s.priceNote}><CircleHelp size={14}/> {selected.market_quote
            ? `Finnhub quote as of ${new Date(selected.market_quote.quoted_at!).toLocaleString()} · Last retrieved ${new Date(selected.market_quote.retrieved_at!).toLocaleTimeString()} · May be delayed`
            : selected.marked_on ? `Manual price recorded ${selected.marked_on} · Used as fallback`
            : "Unpriced · No available market quote or manual price"}</div>
          <div className={s.historySection}>
            <div className={s.sectionHeading}>
              <h2>Trade History</h2>
              {selected.trades.length > 3 && <button className={s.textButton} type="button" onClick={() => setShowAllTrades(v => !v)}>{showAllTrades ? "Show Less" : "View All"}</button>}
            </div>
            <div className={s.historyScroll} tabIndex={0} aria-label={`${selected.symbol} scrollable trade history`}>
              {visibleTrades.length === 0 ? <div className={s.emptySmall}>No trades recorded for this investment yet.</div> : <div className={s.tradeList}>
                {visibleTrades.map((trade, i) => <div className={s.tradeRow} key={trade.id}>
                  <span className={s.tradeIcon}>{trade.side === "buy" ? <ArrowDownLeft size={17}/> : <ArrowUpRight size={17}/>}</span>
                  <div className={s.tradeInfo}><strong>{trade.side === "buy" ? "Bought" : "Sold"} {qtyText(trade.quantity)} {selected.asset_type === "stock" || selected.asset_type === "etf" ? "shares" : "units"}</strong><small>{trade.traded_on} · {dollars(trade.unit_price)} / unit · Fee {dollars(trade.fee)}</small>{trade.note && <small>{trade.note}</small>}</div>
                  <div className={s.tradeAmount}><strong>{dollars(Number(trade.quantity) * Number(trade.unit_price))}</strong>{i === 0 && <button type="button" disabled={busy} className={s.textButton} onClick={() => void undoTrade(selected, trade.id)}>Undo latest</button>}</div>
                </div>)}
              </div>}
            </div>
          </div>
        </> : <div className={s.emptySmall}>Select a holding on the left to view its details and trade history.</div>}
      </section>
    </div>

    <p className={s.disclaimer}><ShieldCheck size={15}/> Holdings and trades are manually recorded. When enabled, market quotes update portfolio valuations without overwriting saved manual prices. Quote freshness depends on the provider. StalkMoney never places brokerage orders or moves money.</p>

    {dialog && <div className={s.overlay} onMouseDown={e => { if (e.target === e.currentTarget) closeDialog(); }}>
      <div className={s.modal} role="dialog" aria-modal="true" aria-label={dialog === "asset" ? "Add asset" : dialog === "trade" ? "Record trade" : dialog === "price" ? "Update price" : "Connect brokerage"}>
        <div className={s.modalHead}><h2>{dialog === "asset" ? "Add Asset" : dialog === "trade" ? `Record Trade · ${selected?.symbol ?? ""}` : dialog === "price" ? `Update Price · ${selected?.symbol ?? ""}` : "Connect Brokerage"}</h2><button className={s.iconButton} type="button" onClick={closeDialog} disabled={busy} aria-label="Close"><X size={17}/></button></div>
        {error && <div role="alert" className={s.error}>{error}</div>}
        {dialog === "connect" ? <div className={s.connectInfo}>
          <Landmark size={25}/><strong>Brokerage linking is coming later</strong>
          <p>StalkMoney currently supports manual holdings and buy/sell records. The separate market-prices integration can update valuations, but it does not connect a brokerage, import trades, or place orders.</p>
          <button className={s.primaryButton} type="button" onClick={() => { setDialog("asset"); setError(""); }}><Plus size={15}/> Add Asset Manually</button>
        </div>
        : dialog === "asset" ? <form className={s.form} onSubmit={createAsset}>
          <label>Symbol<input required maxLength={24} placeholder="NVDA" value={symbol} onChange={e => setSymbol(e.target.value)}/></label>
          <label>Asset type<select value={assetType} onChange={e => setAssetType(e.target.value as InvestmentAsset["asset_type"])}><option value="stock">Stock</option><option value="etf">ETF</option><option value="crypto">Crypto</option><option value="fund">Fund</option><option value="other">Other</option></select></label>
          <label className={s.wide}>Asset / Company name<input required maxLength={120} placeholder="NVIDIA Corporation" value={name} onChange={e => setName(e.target.value)}/></label>
          <div className={s.formActions}><button type="submit" className={s.primaryButton} disabled={busy}>{busy ? "Saving…" : "Add Asset"}</button></div>
        </form> : dialog === "trade" ? <form className={s.form} onSubmit={recordTrade}>
          <label>Trade type<select value={side} onChange={e => setSide(e.target.value as "buy" | "sell")}><option value="buy">Buy</option><option value="sell">Sell</option></select></label>
          <label>Trade date<input required type="date" value={tradeDate} onChange={e => setTradeDate(e.target.value)}/></label>
          <label>Quantity<input required type="number" step="0.00000001" min="0.00000001" value={tradeQty} onChange={e => setTradeQty(e.target.value)} placeholder="10"/></label>
          <label>Price per unit ($)<input required type="number" step="0.00000001" min="0.00000001" value={tradePrice} onChange={e => setTradePrice(e.target.value)} placeholder="100.00"/></label>
          <label>Fee ($)<input type="number" step="0.01" min="0" value={fee} onChange={e => setFee(e.target.value)}/></label>
          <label>Note (optional)<input maxLength={250} value={tradeNote} onChange={e => setTradeNote(e.target.value)}/></label>
          <div className={s.formActions}><button className={s.primaryButton} disabled={busy} type="submit">{busy ? "Saving…" : `Record ${side === "buy" ? "Purchase" : "Sale"}`}</button></div>
        </form> : <form className={s.form} onSubmit={mark}>
          <label>Recorded price ($)<input required type="number" min="0.00000001" step="0.00000001" value={markPrice} onChange={e => setMarkPrice(e.target.value)}/></label>
          <label>Price observed on<input required type="date" value={markDate} onChange={e => setMarkDate(e.target.value)}/></label>
          <div className={s.formActions}><button className={s.primaryButton} disabled={busy} type="submit">{busy ? "Saving…" : "Save Price"}</button></div>
        </form>}
        <p className={s.disclaimer}><ShieldCheck size={14}/> For tracking only. These forms do not execute trades or move money. Price edits save manual fallback values.</p>
      </div>
    </div>}
  </div>;
}
