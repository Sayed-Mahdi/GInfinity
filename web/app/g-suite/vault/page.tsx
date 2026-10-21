"use client";

import Link from "next/link";
import {
  ArrowLeft, ArrowUpRight, Check, Download, FileImage, FileText, FolderOpen,
  Heart, LoaderCircle, Plus, Search, ShieldCheck, SlidersHorizontal, Star,
  Trash2, Upload, X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { fetchSmartReceiptFile, fetchVaultDocumentFile, vaultApi, type VaultEdit, type VaultEntry } from "@/lib/api";
import styles from "./vault.module.css";

type Kind = 'all' | 'receipt' | 'document';
const money = (amount: string) => '$' + Number(amount).toLocaleString('en-US', {minimumFractionDigits:2,maximumFractionDigits:2});
const friendlyDate = (date: string) => {
  const bits = date.split('-').map(Number);
  return bits.length === 3 && bits.every(Number.isFinite)
    ? new Date(Date.UTC(bits[0],bits[1]-1,bits[2])).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'})
    : date;
};

export default function ReceiptVaultPage() {
  const [entries, setEntries] = useState<VaultEntry[]>([]);
  const [folders, setFolders] = useState<string[]>(['Unfiled']);
  const [search, setSearch] = useState('');
  const [kind, setKind] = useState<Kind>('all');
  const [folder, setFolder] = useState('');
  const [favorites, setFavorites] = useState(false);
  const [selected, setSelected] = useState<VaultEntry | null>(null);
  const [draft, setDraft] = useState<VaultEdit>({folder:'Unfiled',tags:[],favorite:false,note:null});
  const [tagsText, setTagsText] = useState('');
  const [titleDraft, setTitleDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [hasMore, setHasMore] = useState(false);
  const [preview, setPreview] = useState('');
  const [mime, setMime] = useState('');
  const [previewBusy, setPreviewBusy] = useState(false);
  const [previewError, setPreviewError] = useState('');
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadFolder, setUploadFolder] = useState('Unfiled');
  const [uploadTags, setUploadTags] = useState('');
  const [uploadNote, setUploadNote] = useState('');
  const [uploading, setUploading] = useState(false);
  const requestSequence = useRef(0);

  const load = useCallback(async (query: string, view: Kind, currentFolder: string, liked: boolean) => {
    const id = ++requestSequence.current;
    setLoading(true);
    try {
      const result = await vaultApi.list({q:query,kind:view,folder:currentFolder,favorites:liked});
      if (id !== requestSequence.current) return;
      setEntries(result.entries);
      setFolders(result.folders);
      setHasMore(result.has_more);
      setSelected(previous => {
        if (!previous) return null;
        return result.entries.find(row => row.kind === previous.kind && row.id === previous.id) ?? null;
      });
    } catch (e) {
      if (id === requestSequence.current) setError((e as Error).message);
    } finally {
      if (id === requestSequence.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => { void load(search, kind, folder, favorites); }, 230);
    return () => clearTimeout(timer);
  }, [search,kind,folder,favorites,load]);

  useEffect(() => {
    if (!selected) return;
    setDraft({folder:selected.folder,tags:selected.tags,favorite:selected.favorite,note:selected.note});
    setTagsText(selected.tags.join(', '));
    setTitleDraft(selected.title);
  }, [selected]);

  useEffect(() => {
    if (!selected || !selected.has_file) { setPreview(''); setPreviewError(''); return; }
    let active = true;
    let url = '';
    setPreview(''); setPreviewError(''); setPreviewBusy(true);
    const fetcher = selected.kind === 'receipt' ? fetchSmartReceiptFile : fetchVaultDocumentFile;
    fetcher(selected.id).then(blob => {
      if (!active) return;
      url = URL.createObjectURL(blob);
      setMime(blob.type);
      setPreview(url);
    }).catch((e: Error) => {if (active) setPreviewError(e.message);})
      .finally(() => {if (active) setPreviewBusy(false);});
    return () => { active = false; if (url) URL.revokeObjectURL(url); };
  }, [selected?.kind,selected?.id,selected?.has_file]);

  function openEntry(entry: VaultEntry) {
    setError('');setNotice('');setSelected(entry);
  }

  async function saveDetails(event: FormEvent) {
    event.preventDefault();
    if (!selected) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const body: VaultEdit = {...draft, tags:tagsText.split(',').map(t => t.trim()).filter(Boolean)};
      if (selected.kind === 'receipt') {
        const updated = await vaultApi.updateReceipt(selected.id,body);
        setSelected(updated);
      } else {
        const updated = await vaultApi.updateDocument(selected.id,{...body,title:titleDraft});
        setSelected(updated);
      }
      await load(search,kind,folder,favorites);
      setNotice('Saved in your private vault.');
    } catch (e) {setError((e as Error).message);}
    finally {setBusy(false);}
  }

  async function submitDocument(event: FormEvent) {
    event.preventDefault();
    if (!uploadFile) {setError('Choose a document first.');return;}
    setUploading(true);setError('');setNotice('');
    try {
      const body = new FormData();
      body.set('file',uploadFile);body.set('title',uploadTitle);
      body.set('folder',uploadFolder);body.set('tags',uploadTags);body.set('note',uploadNote);
      const created = await vaultApi.uploadDocument(body);
      setSearch('');setKind('all');setFolder('');setFavorites(false);
      await load('','all','',false);
      setSelected(created);
      setUploadOpen(false);setUploadFile(null);setUploadTitle('');setUploadNote('');setUploadTags('');
      setNotice('Document saved privately. No financial transaction was created.');
    } catch(e) {setError((e as Error).message);}
    finally {setUploading(false);}
  }

  async function removeDocument() {
    if (!selected || selected.kind !== 'document') return;
    if (!window.confirm('Permanently delete this document from your private Vault? This cannot be undone.')) return;
    setBusy(true);setError('');setNotice('');
    try {
      await vaultApi.deleteDocument(selected.id);
      setSelected(null);
      await load(search,kind,folder,favorites);
      setNotice('Document permanently deleted.');
    } catch(e) {setError((e as Error).message);}
    finally {setBusy(false);}
  }

  async function downloadSelected() {
    if (!selected?.has_file) return;
    try {
      setError('');
      const blob = selected.kind === 'receipt'
        ? await fetchSmartReceiptFile(selected.id) : await fetchVaultDocumentFile(selected.id);
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = selected.filename || `receipt-${selected.id}.${blob.type==='application/pdf'?'pdf':blob.type==='image/png'?'png':blob.type==='image/webp'?'webp':'jpg'}`;
      document.body.appendChild(link);link.click();link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl),1000);
    } catch(e) {setError((e as Error).message);}
  }

  const receiptCount = entries.filter(e=>e.kind==='receipt').length;
  const docCount = entries.filter(e=>e.kind==='document').length;

  return <div className={styles.page}>
    <div className={styles.header}>
      <div>
        <Link href="/g-suite" className={styles.back}><ArrowLeft size={14}/> G Suite</Link>
        <h1>Receipt Vault<span>.</span></h1>
        <p>Everything worth keeping, neatly in one place.</p>
      </div>
      <div className={styles.headerActions}>
        <Link className={styles.secondary} href="/g-suite/receipts"><Plus size={15}/> Scan receipt</Link>
        <button className={styles.primary} type="button" onClick={()=>{setError('');setUploadOpen(true);}}><Upload size={15}/> Add document</button>
      </div>
    </div>

    <div className={styles.metrics}>
      <div><FolderOpen size={17}/><strong>{entries.length}</strong><span>Matching files</span></div>
      <div><FileImage size={17}/><strong>{receiptCount}</strong><span>Receipts</span></div>
      <div><FileText size={17}/><strong>{docCount}</strong><span>Documents</span></div>
      <div><Star size={17}/><strong>{entries.filter(e=>e.favorite).length}</strong><span>Starred</span></div>
    </div>

    <div className={styles.filters}>
      <label className={styles.search}><Search size={16}/><input aria-label="Search vault" placeholder="Find merchants, products, notes or tags…" value={search} onChange={e=>setSearch(e.target.value)} maxLength={80}/>{search && <button aria-label="Clear search" onClick={()=>setSearch('')}><X size={14}/></button>}</label>
      <div className={styles.typeFilters}>
        {(['all','receipt','document'] as Kind[]).map(value=><button key={value} aria-pressed={kind===value} onClick={()=>setKind(value)}>{value==='all'?'All files':value==='receipt'?'Receipts':'Documents'}</button>)}
        <button aria-pressed={favorites} onClick={()=>setFavorites(v=>!v)} title="Show favorites"><Star size={14}/> Starred</button>
      </div>
      <label className={styles.folder}><SlidersHorizontal size={15}/><select aria-label="Filter by folder" value={folder} onChange={e=>setFolder(e.target.value)}><option value="">All folders</option>{folders.map(name=><option key={name} value={name}>{name}</option>)}</select></label>
    </div>

    {error && <div className={styles.error} role="alert">{error}<button aria-label="Dismiss error" onClick={()=>setError('')}><X size={15}/></button></div>}
    {notice && <div className={styles.notice} role="status"><Check size={15}/>{notice}<button aria-label="Dismiss notice" onClick={()=>setNotice('')}><X size={15}/></button></div>}
    {hasMore && <p className={styles.limit}>Showing the latest 250 matches per file type. Narrow the search to find older files.</p>}

    <div className={styles.workspace}>
      <section className={styles.results} aria-label="Vault files">
        <div className={styles.panelTitle}><strong>My files</strong><span>{loading?'Updating…':`${entries.length} found`}</span></div>
        <div className={styles.fileList}>
          {loading && !entries.length && <p className={styles.empty}><LoaderCircle className={styles.spin} size={19}/> Loading your Vault…</p>}
          {!loading && entries.length===0 && <div className={styles.empty}><FolderOpen size={28}/><strong>No matching files</strong><span>Try another search or add your first document.</span></div>}
          {entries.map(entry=><button type="button" key={`${entry.kind}-${entry.id}`} className={`${styles.fileRow} ${selected?.id===entry.id && selected.kind===entry.kind ? styles.selected : ''}`} onClick={()=>openEntry(entry)}>
            <span className={styles.fileIcon}>{entry.kind==='receipt'?<FileImage size={18}/>:<FileText size={18}/>}</span>
            <span className={styles.fileCopy}><strong>{entry.title}</strong><small>{friendlyDate(entry.date)} · {entry.folder}{entry.kind==='receipt' && entry.total?` · ${money(entry.total)}`:''}</small></span>
            {entry.favorite && <Star className={styles.fav} size={14} fill="currentColor"/>}
            <ArrowUpRight size={16} className={styles.rowArrow}/>
          </button>)}
        </div>
      </section>

      <section className={styles.details} aria-label="Selected file details">
        {!selected ? <div className={styles.placeholder}><div className={styles.placeholderIcon}><FolderOpen size={27}/></div><strong>Select a file to preview</strong><p>View documents, add folders and tags, or mark important receipts as favorites.</p></div>
        : <>
          <div className={styles.detailTitle}><div><small>{selected.kind==='receipt'?'SMART RECEIPT':'PRIVATE DOCUMENT'}</small><h2>{selected.title}</h2><span>{friendlyDate(selected.date)}{selected.total?` · ${money(selected.total)}`:''}</span></div><button aria-label="Close details" className={styles.iconButton} onClick={()=>setSelected(null)}><X size={17}/></button></div>
          <div className={styles.preview}>
            {previewBusy ? <span><LoaderCircle className={styles.spin} size={18}/> Loading original…</span>
              : previewError ? <span>{previewError}</span>
              : !selected.has_file ? <span>Original file unavailable for this older receipt.</span>
              : mime==='application/pdf' && preview ? <iframe title={`Preview of ${selected.title}`} src={preview}/>
              : preview ? <img src={preview} alt={`Original receipt or document: ${selected.title}`}/>
              : <span>No preview available</span>}
          </div>
          <div className={styles.previewActions}><span><ShieldCheck size={13}/> Private to your account</span><button disabled={!selected.has_file} onClick={()=>void downloadSelected()}><Download size={14}/> Download original</button></div>
          <form className={styles.editForm} onSubmit={e=>void saveDetails(e)}>
            {selected.kind==='document' && <label>Title<input value={titleDraft} onChange={e=>setTitleDraft(e.target.value)} maxLength={140} required minLength={2}/></label>}
            <div className={styles.formGrid}>
              <label>Folder<input list="vault-folder-list" value={draft.folder} onChange={e=>setDraft(v=>({...v,folder:e.target.value}))} maxLength={60} placeholder="Unfiled"/><datalist id="vault-folder-list">{folders.map(name=><option key={name} value={name}/>)}</datalist></label>
              <label>Tags (comma-separated)<input value={tagsText} onChange={e=>setTagsText(e.target.value)} placeholder="Tax, Warranty, Travel"/></label>
            </div>
            <label>Notes<textarea value={draft.note??''} rows={2} maxLength={500} onChange={e=>setDraft(v=>({...v,note:e.target.value}))} placeholder="Optional private note"/></label>
            <div className={styles.formActions}>
              <label className={styles.starCheck}><input type="checkbox" checked={draft.favorite} onChange={e=>setDraft(v=>({...v,favorite:e.target.checked}))}/><Star size={15}/> Star this file</label>
              <button className={styles.primary} type="submit" disabled={busy}>{busy?<LoaderCircle className={styles.spin} size={15}/>:<Check size={15}/>} Save changes</button>
            </div>
          </form>
          {selected.kind==='document' && <button type="button" className={styles.danger} onClick={()=>void removeDocument()} disabled={busy}><Trash2 size={14}/> Delete document permanently</button>}
          {selected.kind==='receipt' && <p className={styles.receiptHint}>Receipt details are maintained in <Link href="/g-suite/receipts">Smart Receipts <ArrowUpRight size={12}/></Link>. Organizing it here never adds a transaction.</p>}
        </>}
      </section>
    </div>

    {uploadOpen && <div className={styles.overlay} role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget && !uploading)setUploadOpen(false);}}>
      <div role="dialog" aria-modal="true" aria-labelledby="vault-upload-heading" className={styles.dialog}>
        <div className={styles.dialogHeader}><div><small>NEW PRIVATE FILE</small><h2 id="vault-upload-heading">Add document</h2></div><button disabled={uploading} aria-label="Close upload" className={styles.iconButton} onClick={()=>setUploadOpen(false)}><X size={19}/></button></div>
        <form onSubmit={e=>void submitDocument(e)} className={styles.uploadForm}>
          <label className={styles.filePicker}><Upload size={23}/><strong>{uploadFile?.name ?? 'Select image or PDF'}</strong><span>JPG, PNG, WEBP, or PDF · Maximum 5 MB</span><input type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/*" onChange={(e:ChangeEvent<HTMLInputElement>)=>{const file=e.target.files?.[0]??null;setUploadFile(file);if(file)setUploadTitle(file.name.replace(/\.[^.]+$/,'').replace(/[_-]/g,' ').slice(0,140));}} required/></label>
          <label>Document title<input value={uploadTitle} onChange={e=>setUploadTitle(e.target.value)} required minLength={2} maxLength={140}/></label>
          <div className={styles.formGrid}><label>Folder<input value={uploadFolder} onChange={e=>setUploadFolder(e.target.value)} list="vault-folder-list" maxLength={60}/></label><label>Tags<input value={uploadTags} onChange={e=>setUploadTags(e.target.value)} placeholder="Warranty, Tax"/></label></div>
          <label>Notes (optional)<textarea value={uploadNote} onChange={e=>setUploadNote(e.target.value)} rows={2} maxLength={500}/></label>
          <p className={styles.privacy}><ShieldCheck size={15}/> Saved privately to your account. No AI scan, group sharing, or expense creation.</p>
          <button className={styles.primary} disabled={uploading||!uploadFile} type="submit">{uploading?<LoaderCircle className={styles.spin} size={15}/>:<Upload size={15}/>} {uploading?'Saving…':'Save document'}</button>
        </form>
      </div>
    </div>}
  </div>;
}
