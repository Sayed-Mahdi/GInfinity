"use client";
import {useCallback,useEffect,useMemo,useState,type FormEvent} from 'react';
import {ArrowDownRight,ArrowUpRight,BriefcaseBusiness,Calendar,Plus,ShieldCheck,Trash2,X} from 'lucide-react';
import {investmentsApi,type InvestmentAsset,type InvestmentListing} from '@/lib/api';
import styles from '../planning.module.css';
const cash=(s:string|number)=>'$'+Number(s).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const localDate=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
const quantity=(s:string)=>Number(s).toLocaleString('en-US',{maximumFractionDigits:8});

type Dialog='asset'|'trade'|'price'|null;
export default function InvestmentsPage(){
 const [data,setData]=useState<InvestmentListing|null>(null);const [selectedId,setSelectedId]=useState<number|null>(null);
 const [busy,setBusy]=useState(false);const [loading,setLoading]=useState(true);const [error,setError]=useState('');const [notice,setNotice]=useState('');
 const [dialog,setDialog]=useState<Dialog>(null);
 const [symbol,setSymbol]=useState('');const [name,setName]=useState('');const [assetType,setAssetType]=useState<InvestmentAsset['asset_type']>('stock');
 const [side,setSide]=useState<'buy'|'sell'>('buy');const [qty,setQty]=useState('');const [tradePrice,setTradePrice]=useState('');const [fee,setFee]=useState('0');const [tradeDate,setTradeDate]=useState(localDate);const [tradeNote,setTradeNote]=useState('');
 const [markPrice,setMarkPrice]=useState('');const [markDate,setMarkDate]=useState(localDate);
 const selected=data?.assets.find(a=>a.id===selectedId)??null;
 const load=useCallback(async()=>{setLoading(true);setError('');try{const next=await investmentsApi.list();setData(next);setSelectedId(previous=>previous!==null&&next.assets.some(a=>a.id===previous)?previous:(next.assets[0]?.id??null));}catch(e){setError((e as Error).message);}finally{setLoading(false);}},[]);
 useEffect(()=>{void load();},[load]);
 const apply=(next:InvestmentListing)=>{setData(next);setSelectedId(previous=>previous!==null&&next.assets.some(a=>a.id===previous)?previous:(next.assets[0]?.id??null));};
 const {openCost,unpriced}=useMemo(()=>({openCost:Number(data?.summary.open_cost_basis??0),unpriced:data?.summary.unpriced_holdings??0}),[data]);
 function openTrade(a:InvestmentAsset){setSelectedId(a.id);setQty('');setTradePrice('');setFee('0');setSide('buy');setTradeNote('');setTradeDate(localDate());setDialog('trade');setError('');}
 function openMark(a:InvestmentAsset){setSelectedId(a.id);setMarkPrice(a.marked_price||'');setMarkDate(localDate());setDialog('price');setError('');}
 async function createAsset(e:FormEvent){e.preventDefault();setBusy(true);setError('');try{const next=await investmentsApi.asset({symbol,name,asset_type:assetType});apply(next);const created=next.assets.find(a=>a.symbol===symbol.trim().toUpperCase());if(created)setSelectedId(created.id);setDialog(null);setSymbol('');setName('');setNotice('Asset added. No actual trade was placed.');}catch(ex){setError((ex as Error).message);}finally{setBusy(false);}}
 async function recordTrade(e:FormEvent){e.preventDefault();if(!selected)return;setBusy(true);setError('');try{const next=await investmentsApi.trade(selected.id,{side,quantity:qty,unit_price:tradePrice,fee:fee||'0',traded_on:tradeDate,note:tradeNote.trim()||null});apply(next);setDialog(null);setNotice(`${side==='buy'?'Purchase':'Sale'} recorded manually. No brokerage order was placed.`);}catch(ex){setError((ex as Error).message);}finally{setBusy(false);}}
 async function mark(e:FormEvent){e.preventDefault();if(!selected)return;setBusy(true);setError('');try{apply(await investmentsApi.mark(selected.id,{price:markPrice,marked_on:markDate}));setDialog(null);setNotice('Manual price snapshot updated. This is not a live quote.');}catch(ex){setError((ex as Error).message);}finally{setBusy(false);}}
 async function undoTrade(asset:InvestmentAsset,tradeId:number){if(!window.confirm('Undo the latest trade? This recalculates your manual cost basis.'))return;setBusy(true);setError('');try{apply(await investmentsApi.undoTrade(asset.id,tradeId));setNotice('Latest trade removed.');}catch(ex){setError((ex as Error).message);}finally{setBusy(false);}}
 async function deleteAsset(asset:InvestmentAsset){if(!window.confirm(`Delete ${asset.symbol}? Assets with trades must have their trades undone first.`))return;setBusy(true);setError('');try{apply(await investmentsApi.removeAsset(asset.id));setNotice('Empty asset removed.');}catch(ex){setError((ex as Error).message);}finally{setBusy(false);}}
 return <div className={styles.page}>
  <header className={styles.top}><div><div className={styles.headingSmall}>GINFINITY / PORTFOLIO</div><h1>Investments<span>.</span></h1><p>A clear view of your manually recorded holdings.</p></div><div className={styles.actions}><button className={styles.softButton} type="button" onClick={()=>void load()}>Refresh</button><button className={styles.button} onClick={()=>{setDialog('asset');setError('');}}><Plus size={15}/> Add asset</button></div></header>
  {error&&<div className={styles.alert} role="alert">{error}</div>}{notice&&<div className={styles.success} role="status">{notice}</div>}
  <section className={styles.metrics} aria-label="Portfolio overview">
   <div><span>Open cost basis</span><strong>{cash(openCost)}</strong><small>Includes recorded buy fees</small></div>
   <div><span>Marked market value</span><strong>{cash(data?.summary.marked_value??0)}</strong><small>{unpriced?`${unpriced} holding(s) unpriced`:'Manual price estimates only'}</small></div>
   <div><span>Unrealized P/L</span><strong className={Number(data?.summary.unrealized_on_priced_assets??0)<0?styles.over:styles.positive}>{cash(data?.summary.unrealized_on_priced_assets??0)}</strong><small>Only holdings with prices</small></div>
   <div><span>Realized P/L</span><strong className={Number(data?.summary.realized??0)<0?styles.over:styles.positive}>{cash(data?.summary.realized??0)}</strong><small>Moving-average cost basis</small></div>
  </section>
  <div className={styles.split}>
    <section className={styles.panel}><div className={styles.panelTitle}><h2>My holdings</h2><span>{data?.assets.length??0} tracked assets</span></div>
     {loading?<div className={styles.empty}>Loading portfolio…</div>:!data?.assets.length?<div className={styles.empty}><strong>No investments recorded yet</strong>Add an asset, then enter a purchase and a manual price.</div>:<div className={styles.rows}>
      {data.assets.map(a=><button type="button" key={a.id} className={styles.assetLine} aria-pressed={selectedId===a.id} onClick={()=>setSelectedId(a.id)}>
       <div className={styles.itemLeft}><strong>{a.symbol}</strong><small>{a.name} · {a.asset_type.toUpperCase()}</small><small>{quantity(a.quantity)} units · Cost {cash(a.cost_basis)}</small></div>
       <div className={styles.itemRight}><strong>{a.marked_value===null?'Unpriced':cash(a.marked_value)}</strong><small>{a.marked_on?`Price as of ${a.marked_on}`:'Set a manual price'}</small></div>
      </button>)}</div>}
     {data?.assets.some(a=>Number(a.marked_value)>0)&&<><div className={styles.panelTitle} style={{marginTop:20}}><h2>Valuation breakdown</h2><span>Priced holdings only</span></div>
      {data.assets.filter(a=>Number(a.marked_value)>0).map(a=>{const total=Number(data.summary.marked_value);const part=Number(a.marked_value);return <div key={a.id} style={{marginBottom:12}}><div className={styles.toolbar}><span className={styles.muted}>{a.symbol}</span><strong style={{fontSize:11}}>{total>0?(part/total*100).toFixed(1):'0'}%</strong></div><div className={styles.bar}><div className={styles.fill} style={{width:`${total>0?part/total*100:0}%`}}/></div></div>;})}</>}
    </section>
    <section className={styles.panel}>{selected?<>
      <div className={styles.panelTitle}><h2>{selected.symbol} <span style={{fontWeight:400}}>· {selected.name}</span></h2><span className={styles.tag}>{selected.asset_type}</span></div>
      <div className={styles.metrics} style={{gridTemplateColumns:'repeat(2,minmax(0,1fr))'}}><div><span>Units held</span><strong>{quantity(selected.quantity)}</strong></div><div><span>Average unit cost</span><strong>{selected.average_cost?cash(selected.average_cost):'—'}</strong></div></div>
      <div className={styles.actions} style={{margin:'13px 0'}}><button className={styles.button} type="button" onClick={()=>openTrade(selected)}><Plus size={13}/> Record trade</button><button className={styles.softButton} type="button" onClick={()=>openMark(selected)}><Calendar size={13}/> Set price</button>{selected.trades.length===0&&<button className={styles.tinyButton} type="button" disabled={busy} onClick={()=>void deleteAsset(selected)}><Trash2 size={12}/></button>}</div>
      <div className={styles.panelTitle}><h2>Trade history</h2><span>Newest first</span></div>
      <div className={styles.rows} style={{maxHeight:260}}>{selected.trades.length?selected.trades.map((t,i)=><div className={styles.item} key={t.id}>
       <div className={styles.itemLeft}><strong>{t.side==='buy'?<ArrowDownRight size={13} style={{verticalAlign:'middle'}}/>:<ArrowUpRight size={13} style={{verticalAlign:'middle'}}/>} {t.side==='buy'?'Buy':'Sell'} · {quantity(t.quantity)} units</strong><small>{t.traded_on} · {cash(t.unit_price)}/unit · Fee {cash(t.fee)}</small>{t.note&&<small>{t.note}</small>}</div>
       <div className={styles.itemRight}><strong>{cash(Number(t.quantity)*Number(t.unit_price))}</strong>{i===0&&<button className={styles.tinyButton} type="button" disabled={busy} onClick={()=>void undoTrade(selected,t.id)}>Undo latest</button>}</div>
      </div>):<div className={styles.empty}>No trades recorded yet.</div>}</div>
    </>:<div className={styles.empty}><strong>Choose a holding</strong>See trades, cost basis, and manually marked prices.</div>}</section>
  </div>
  <p className={styles.hint}><ShieldCheck size={14}/>{data?.note||'These are manual records, not broker connections or real-time market quotes.'} Charts show allocation from entered price snapshots, not historical performance.</p>
  {dialog&&<div className={styles.overlay} role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setDialog(null);}}><div className={styles.modal} role="dialog" aria-modal="true" aria-label={dialog==='asset'?'Add investment':dialog==='trade'?'Record trade':'Set price'}>
   <div className={styles.modalHead}><h2>{dialog==='asset'?'Add investment':dialog==='trade'?`Record ${selected?.symbol} trade`:`Price snapshot · ${selected?.symbol}`}</h2><button type="button" onClick={()=>setDialog(null)} className={styles.softButton} aria-label="Close"><X size={16}/></button></div>
   {dialog==='asset'?<form className={styles.form} onSubmit={createAsset}>
      <label>Symbol<input required maxLength={24} placeholder="AAPL" value={symbol} onChange={e=>setSymbol(e.target.value)}/></label>
      <label>Asset type<select value={assetType} onChange={e=>setAssetType(e.target.value as InvestmentAsset['asset_type'])}><option value="stock">Stock</option><option value="etf">ETF</option><option value="crypto">Crypto</option><option value="fund">Fund</option><option value="other">Other</option></select></label>
      <label className={styles.wide}>Name<input required maxLength={120} placeholder="Apple Inc." value={name} onChange={e=>setName(e.target.value)}/></label>
      <div className={styles.formActions}><button className={styles.button} type="submit" disabled={busy}>{busy?'Adding…':'Add asset'}</button></div>
    </form>:dialog==='trade'?<form className={styles.form} onSubmit={recordTrade}>
      <label>Side<select value={side} onChange={e=>setSide(e.target.value as 'buy'|'sell')}><option value="buy">Buy</option><option value="sell">Sell</option></select></label>
      <label>Date<input type="date" required value={tradeDate} onChange={e=>setTradeDate(e.target.value)}/></label>
      <label>Quantity<input required type="number" step="0.00000001" min="0.00000001" value={qty} onChange={e=>setQty(e.target.value)} placeholder="2"/></label>
      <label>Price per unit ($)<input required type="number" min="0.00000001" step="0.00000001" value={tradePrice} onChange={e=>setTradePrice(e.target.value)} placeholder="125.00"/></label>
      <label>Fee ($)<input type="number" step="0.01" min="0" value={fee} onChange={e=>setFee(e.target.value)}/></label>
      <label>Note (optional)<input maxLength={250} value={tradeNote} onChange={e=>setTradeNote(e.target.value)}/></label>
      <div className={styles.formActions}><button type="submit" className={styles.button} disabled={busy}>{busy?'Saving…':'Record '+side}</button></div>
    </form>:<form className={styles.form} onSubmit={mark}>
      <label>Manual unit price ($)<input type="number" required min="0.00000001" step="0.00000001" value={markPrice} onChange={e=>setMarkPrice(e.target.value)}/></label>
      <label>Price observed on<input type="date" required value={markDate} onChange={e=>setMarkDate(e.target.value)}/></label>
      <div className={styles.formActions}><button type="submit" className={styles.button} disabled={busy}>{busy?'Saving…':'Save snapshot'}</button></div>
    </form>}
    <p className={styles.hint}><ShieldCheck size={14}/>For record-keeping only. No real securities, transfers, deposits, or brokerage orders are created.</p>
   </div></div>}
 </div>;
}
