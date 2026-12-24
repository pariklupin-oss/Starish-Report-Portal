/* Customer wise Reel Consumption (24-12-2026): one row per job card + layer + reel, in the owner's Excel format ("Job Reel Details").
   Supabase rc_customer_reels(p_from,p_to), read-only, 1 call per date range; customer / search filters work in the browser.
   Date = corrugation production (shift) date, same job cards and reels as Paper P&L (reel split included). */
const URL_='https://axgyeppfrcmhwrpxztvv.supabase.co/rest/v1/rpc/',KEY_='sb_publishable_fVX7S1YB3Zank8FTUmlpXg_v0nkwLCT';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>Number(v)||0,int=v=>Math.round(num(v)).toLocaleString('en-IN');
const dmy=s=>s?String(s).slice(0,10).split('-').reverse().join('-'):'';
const iso=d=>new Date(d.getTime()-d.getTimezoneOffset()*6e4).toISOString().slice(0,10);
async function rpc(fn,body,n=0){try{const r=await fetch(URL_+fn,{method:'POST',headers:{apikey:KEY_,Authorization:'Bearer '+KEY_,'Content-Type':'application/json'},body:JSON.stringify(body||{})});const t=await r.text();let j=null;try{j=t?JSON.parse(t):null}catch{}if(!r.ok)throw Error((j&&(j.message||j.hint))||('Server error '+r.status));return j;}
 catch(e){if(n<2&&/timeout|50[234]|Failed to fetch/i.test(e.message)){await new Promise(x=>setTimeout(x,1500*(n+1)));return rpc(fn,body,n+1);}throw e;}}

export const COLS=['Customer name','Item name','Job card','Production date','Reel no','GSM','BF','Shade','Size','Mill name','Layer'];
const PAGE=300;
const S={root:null,jobs:[],from:'',to:'',cust:'',q:'',busy:false,err:'',consTo:'',syncedAt:'',show:PAGE,seq:0};
// Branches of one customer (KA / TN, Hosur...) share a group: name without brackets and Pvt/Ltd, first 2 words (same rule as Paper P&L)
const words=n=>String(n||'').replace(/\(.*?\)/g,' ').replace(/[.,&]/g,' ').replace(/\b(pvt|private|ltd|limited|unit-?\w*)\b/gi,' ').split(/\s+/).filter(Boolean).slice(0,2);
export const groupKey=n=>words(n).join(' ').toLowerCase();

/* Flat rows. A job card with no reel booked in ERP stays as one row with blank reel fields. */
export function buildRows(jobs,cust,q){
 const list=(jobs||[]).filter(j=>!cust||(cust.startsWith('g:')?groupKey(j.c)===cust.slice(2):j.c===cust.slice(2)));
 // Job card numbers restart every month (2627/12/0048): show 0048, or 12/0048 when the list has more than one month
 const multi=new Set(list.map(j=>String(j.w).split('/').slice(0,-1).join('/'))).size>1;
 const jc=w=>{const p=String(w||'').split('/');return multi&&p.length>1?p.slice(-2).join('/'):p[p.length-1];};
 const rows=[];
 for(const j of list){const head={wo:j.w,none:!j.r.length};
  if(!j.r.length)rows.push({...head,kg:0,v:[j.c,j.i,jc(j.w),j.d,'','','','','','','']});
  for(const r of j.r)rows.push({...head,kg:num(r[7]),v:[j.c,j.i,jc(j.w),j.d,r[0],r[1],r[2],r[3],r[4],r[5]||'Unknown',r[6]]});}
 const s=String(q||'').trim().toLowerCase();
 return s?rows.filter(r=>(r.wo+' '+r.v.join(' ')+' '+dmy(r.v[3])).toLowerCase().includes(s)):rows;}

export function customerOptions(jobs){const names=[...new Set((jobs||[]).map(j=>j.c).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'en',{sensitivity:'base'})),g={};
 names.forEach(n=>(g[groupKey(n)]=g[groupKey(n)]||[]).push(n));
 const out=[],done=new Set();
 for(const n of names){const k=groupKey(n);if(g[k].length>1&&!done.has(k)){done.add(k);out.push(['g:'+k,words(n).join(' ')+' (all '+g[k].length+' branches)']);}out.push(['c:'+n,n]);}
 return out;}

/* ---- Real .xlsx (CSV would drop the zeros of job card 0048). Small uncompressed zip, no library. ---- */
const CRC=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0;}return t;})();
const crc=b=>{let c=~0;for(let i=0;i<b.length;i++)c=CRC[(c^b[i])&255]^(c>>>8);return ~c>>>0;};
function zip(files){const te=new TextEncoder(),parts=[],cen=[];let off=0,csz=0;
 for(const [name,text] of files){const n=te.encode(name),b=te.encode(text),k=crc(b);
  const h=new DataView(new ArrayBuffer(30));h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(6,0x0800,true);h.setUint16(12,0x21,true);h.setUint32(14,k,true);h.setUint32(18,b.length,true);h.setUint32(22,b.length,true);h.setUint16(26,n.length,true);
  const c=new DataView(new ArrayBuffer(46));c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(8,0x0800,true);c.setUint16(14,0x21,true);c.setUint32(16,k,true);c.setUint32(20,b.length,true);c.setUint32(24,b.length,true);c.setUint16(28,n.length,true);c.setUint32(42,off,true);
  parts.push(new Uint8Array(h.buffer),n,b);cen.push(new Uint8Array(c.buffer),n);off+=30+n.length+b.length;csz+=46+n.length;}
 const e=new DataView(new ArrayBuffer(22));e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,csz,true);e.setUint32(16,off,true);
 return new Blob([...parts,...cen,new Uint8Array(e.buffer)],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});}
const xe=v=>esc(String(v??'').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,''));
export function xlsxBlob(rows,title,note){
 const L='ABCDEFGHIJK',s=(r,c,v,st)=>v===''||v==null?`<c r="${L[c]}${r}" s="${st}"/>`:`<c r="${L[c]}${r}" s="${st}" t="inlineStr"><is><t xml:space="preserve">${xe(v)}</t></is></c>`;
 const isN=v=>/^\d+(\.\d+)?$/.test(String(v)),day=d=>Math.round((Date.parse(d+'T00:00:00Z')-Date.UTC(1899,11,30))/864e5);
 const body=rows.map((x,i)=>{const r=i+5;return `<row r="${r}">`+x.v.map((v,c)=>c===3&&v?`<c r="D${r}" s="4"><v>${day(v)}</v></c>`:(c===5||c===6||c===8)&&isN(v)?`<c r="${L[c]}${r}" s="3"><v>${v}</v></c>`:s(r,c,v,3)).join('')+'</row>';}).join('');
 const X='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n',M='http://schemas.openxmlformats.org/spreadsheetml/2006/main',R='http://schemas.openxmlformats.org/officeDocument/2006/relationships',P='http://schemas.openxmlformats.org/package/2006/',end=rows.length+4;
 const sheet=X+`<worksheet xmlns="${M}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0"><pane ySplit="4" topLeftCell="A5" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${[38,54,12,16,12,8,8,14,10,42,12].map((w,i)=>`<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData><row r="1">${s(1,0,title,1)}</row><row r="2">${s(2,0,note,0)}</row><row r="4">${COLS.map((c,i)=>s(4,i,c,2)).join('')}</row>${body}</sheetData><autoFilter ref="A4:K${end}"/><pageSetup paperSize="9" orientation="landscape" fitToHeight="0"/></worksheet>`;
 const bd='<border><left style="thin"><color rgb="FFBFBFBF"/></left><right style="thin"><color rgb="FFBFBFBF"/></right><top style="thin"><color rgb="FFBFBFBF"/></top><bottom style="thin"><color rgb="FFBFBFBF"/></bottom><diagonal/></border>';
 const styles=X+`<styleSheet xmlns="${M}"><numFmts count="1"><numFmt numFmtId="164" formatCode="dd\\-mm\\-yyyy"/></numFmts><fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="14"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1F4E78"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>${bd}</borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="5"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="2" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
 return zip([['[Content_Types].xml',X+`<Types xmlns="${P}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`],
  ['_rels/.rels',X+`<Relationships xmlns="${P}relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
  ['xl/workbook.xml',X+`<workbook xmlns="${M}" xmlns:r="${R}"><sheets><sheet name="Job Reel Details" sheetId="1" r:id="rId1"/></sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">'Job Reel Details'!$A$4:$K$${end}</definedName><definedName name="_xlnm.Print_Titles" localSheetId="0">'Job Reel Details'!$4:$4</definedName></definedNames></workbook>`],
  ['xl/_rels/workbook.xml.rels',X+`<Relationships xmlns="${P}relationships"><Relationship Id="rId1" Type="${R}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${R}/styles" Target="styles.xml"/></Relationships>`],
  ['xl/styles.xml',styles],['xl/worksheets/sheet1.xml',sheet]]);}

const CSS=`<style>
.crr .bar{display:flex;flex-wrap:wrap;gap:8px;align-items:end;margin:8px 0}.crr .bar label{display:flex;flex-direction:column;font-size:12px;color:#546e7a}.crr .bar select{max-width:340px}
.crr .kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin:10px 0}
.crr .kpi{background:#fff;border:1px solid #e0e6ea;border-top:3px solid #1f4e78;border-radius:12px;padding:10px}.crr .kpi b{display:block;font-size:20px;color:#1f4e78}.crr .kpi small{color:#546e7a}
.crr table{width:100%;border-collapse:collapse;font-size:13px}.crr th,.crr td{padding:6px 8px;border-bottom:1px solid #e3e8eb;text-align:left;vertical-align:top}
.crr th{background:#1f4e78;color:#fff;font-size:12px;white-space:nowrap}.crr td.w{white-space:nowrap}.crr td.i{min-width:200px}.crr tr.first td{border-top:2px solid #90a4ae}
.crr tr.none td{background:#fff8e1}.crr .muted{color:#607d8b;font-size:12px}
</style>`;
const cell=(v,c)=>c===3?dmy(v):v;
const label=()=>S.cust?(customerOptions(S.jobs).find(o=>o[0]===S.cust)||['',''])[1]:'All customers';
const period=()=>dmy(S.from)+(S.to!==S.from?' to '+dmy(S.to):'');
const view=()=>buildRows(S.jobs,S.cust,S.q);

function bodyHtml(){const rows=view(),jobs=new Set(rows.map(r=>r.wo)),none=new Set(rows.filter(r=>r.none).map(r=>r.wo)),reels=new Set(rows.filter(r=>!r.none).map(r=>r.v[4])),kgs=rows.reduce((a,r)=>a+r.kg,0);
 const k=(v,l)=>`<div class="kpi"><b>${v}</b><small>${l}</small></div>`,shown=rows.slice(0,S.show);
 return `<div class="kpis">${k(int(jobs.size),'Job cards')}${k(int(reels.size),'Reels used')}${k(int(kgs),'Paper used (kg)')}${k(int(none.size),'Job cards with no reel in ERP yet')}</div>
 <div class="table-wrap"><table><thead><tr>${COLS.map(c=>`<th>${c}</th>`).join('')}</tr></thead><tbody>${shown.map((r,i)=>`<tr class="${i&&shown[i-1].wo!==r.wo?'first':''}${r.none?' none':''}">${r.none?r.v.slice(0,4).map((v,c)=>`<td class="${c===1?'i':'w'}">${esc(cell(v,c))}</td>`).join('')+'<td colspan="7">No reel booked in ERP yet</td>':r.v.map((v,c)=>`<td class="${c===1?'i':c===0||c===9?'':'w'}">${esc(cell(v,c))}</td>`).join('')}</tr>`).join('')}</tbody></table>
 ${rows.length?'':`<p class="empty">${S.busy?'Loading…':S.err?'':'No job cards found for this selection.'}</p>`}</div>
 ${rows.length>shown.length?`<p class="muted">Showing ${int(shown.length)} of ${int(rows.length)} rows. <button type="button" class="secondary" id="crrAll">Show all</button> Excel and PDF always have all rows.</p>`:''}`;}
function drawBody(){const b=S.root.querySelector('#crrBody');b.innerHTML=bodyHtml();const a=b.querySelector('#crrAll');if(a)a.onclick=()=>{S.show=Infinity;drawBody();};}
function draw(){const el=S.root;if(!el)return;const opts=customerOptions(S.jobs);if(S.cust&&S.jobs.length&&!opts.some(o=>o[0]===S.cust))opts.unshift([S.cust,S.cust.slice(2)+' (no job in these dates)']);
 el.innerHTML=CSS+`<div class="crr"><div class="card"><h2>Customer wise Reel Consumption</h2>
 <p class="muted">Every reel used on each job card, layer by layer. Date = corrugation production date (night shift counts on the day it started). Reels come from ERP paper consumption${S.consTo?', available up to '+dmy(S.consTo):''}${S.syncedAt?' (last sync '+esc(S.syncedAt)+')':''}. Mill "Unknown" = supplier not found for that reel.</p>
 <div class="bar"><label>From<input type="date" id="crrF" value="${S.from}"></label><label>To<input type="date" id="crrT" value="${S.to}"></label><button type="button" id="crrGo" ${S.busy?'disabled':''}>${S.busy?'Loading…':'Show'}</button>
 <button type="button" class="secondary" data-q="m">This month</button><button type="button" class="secondary" data-q="p">Last month</button><button type="button" class="secondary" data-q="7">Last 7 days</button></div>
 <div class="bar"><label>Customer<select id="crrC"><option value="">All customers</option>${opts.map(o=>`<option value="${esc(o[0])}"${o[0]===S.cust?' selected':''}>${esc(o[1])}</option>`).join('')}</select></label>
 <label>Search<input id="crrQ" placeholder="Job card, reel, item, mill…" value="${esc(S.q)}"></label><button type="button" class="secondary" id="crrX">Download Excel</button><button type="button" class="secondary" id="crrP">Print / PDF</button></div>
 ${S.err?`<p style="color:#c62828">${esc(S.err)}</p>`:''}<div id="crrBody"></div></div></div>`;
 drawBody();const $=q=>el.querySelector(q);
 $('#crrGo').onclick=()=>{S.from=$('#crrF').value;S.to=$('#crrT').value;load();};
 el.querySelectorAll('[data-q]').forEach(b=>b.onclick=()=>{const t=new Date(),q=b.dataset.q;if(q==='7'){S.from=iso(new Date(t-6*864e5));S.to=iso(t);}else if(q==='m'){S.from=iso(t).slice(0,8)+'01';S.to=iso(t);}else{S.from=iso(new Date(t.getFullYear(),t.getMonth()-1,1));S.to=iso(new Date(t.getFullYear(),t.getMonth(),0));}load();});
 $('#crrC').onchange=e=>{S.cust=e.target.value;S.show=PAGE;drawBody();};
 $('#crrQ').oninput=e=>{S.q=e.target.value;S.show=PAGE;drawBody();};
 $('#crrX').onclick=excel;$('#crrP').onclick=pdf;}

const note=()=>'Production date '+period()+'. Blank reel fields = no reel booked in ERP yet.'+(S.consTo?' ERP reel consumption available up to '+dmy(S.consTo)+'.':'');
function excel(){const rows=view();if(!rows.length){alert('Nothing to download.');return;}
 const a=document.createElement('a');a.href=URL.createObjectURL(xlsxBlob(rows,'Customer wise reel consumption - '+label(),note()));a.download=`Reel_Consumption_${label().replace(/[^A-Za-z0-9]+/g,'_').replace(/^_|_$/g,'')}_${S.from}_${S.to}.xlsx`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);}
function pdf(){const rows=view();if(!rows.length){alert('Nothing to print.');return;}const w=window.open('','_blank');if(!w)return;
 w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Reel consumption ${esc(label())} ${period()}</title><style>@page{size:A4 landscape;margin:8mm}body{font-family:Arial,sans-serif;font-size:9.5px;color:#000;margin:0}h1{font-size:15px;margin:0 0 3px}p{margin:0 0 6px}table{border-collapse:collapse;width:100%}th,td{border:1px solid #000;padding:2px 4px;text-align:left;vertical-align:top}th{font-weight:700;border-bottom-width:2px}thead{display:table-header-group}tr{break-inside:avoid}.n{white-space:nowrap}</style></head><body><h1>Customer wise reel consumption: ${esc(label())}</h1><p>${esc(note())}</p><table><thead><tr>${COLS.map(c=>`<th>${c}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.v.map((v,c)=>`<td${c===2||c===3||c===10?' class="n"':''}>${esc(cell(v,c))}</td>`).join('')}</tr>`).join('')}</tbody></table></body></html>`);
 w.document.close();setTimeout(()=>{w.focus();w.print();},400);}

async function load(){if(!S.from||!S.to){S.err='Please select both dates.';draw();return;}const seq=++S.seq;S.busy=true;S.err='';S.show=PAGE;draw();
 try{const d=await rpc('rc_customer_reels',{p_from:S.from,p_to:S.to});if(seq!==S.seq)return;S.jobs=d?.jobs||[];S.consTo=d?.consTo||'';S.syncedAt=d?.syncedAt||'';}
 catch(e){if(seq!==S.seq)return;S.err='Could not load: '+(/timeout/i.test(e.message)?'server busy, please press Show again after 1 minute.':e.message);S.jobs=[];}
 S.busy=false;draw();}
export function mountCustomerReels(el){S.root=el;if(!S.to){S.to=iso(new Date());S.from=S.to.slice(0,8)+'01';}draw();load();}
