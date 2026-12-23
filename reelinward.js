/* Reel Inward - Vendor-wise (23-12-2026): reels received on GRN (incl. QC hold) per vendor and GRN for the chosen dates.
   Supabase reel_inward_vendor(p_from,p_to) over rc_erp_stock_reel_day (ERP GRN Reel Wise sync) - same basis as Reel Stock "Inward". Read-only. */
const URL_='https://axgyeppfrcmhwrpxztvv.supabase.co/rest/v1/rpc/',KEY_='sb_publishable_fVX7S1YB3Zank8FTUmlpXg_v0nkwLCT';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>Number(v)||0,kg=v=>Math.round(num(v)).toLocaleString('en-IN'),tn=v=>(num(v)/1000).toLocaleString('en-IN',{minimumFractionDigits:3,maximumFractionDigits:3});
const dmy=s=>s?String(s).slice(0,10).split('-').reverse().join('-'):'';
const iso=d=>new Date(d.getTime()-d.getTimezoneOffset()*6e4).toISOString().slice(0,10);
async function rpc(fn,body){const r=await fetch(URL_+fn,{method:'POST',headers:{apikey:KEY_,Authorization:'Bearer '+KEY_,'Content-Type':'application/json'},body:JSON.stringify(body||{})});const t=await r.text();let j=null;try{j=t?JSON.parse(t):null}catch{}if(!r.ok)throw Error((j&&(j.message||j.hint))||('Server error '+r.status));return j;}

// Mill names as used in the plant's Daily Unloading Report (vendor in ERP -> mill name). Others show the ERP vendor name.
const MILL={'New Rain Papers Pvt Ltd':'SRI ANDAL','Balaji Malts Private Limited':'BALAJI','OM SREE PAPERTEK PRIVATE LIMITED':'OM SREE','Krafton Papers India Private Limited':'KRAFTON'};
// Plant mill names (as in the Excel unloading report); all New Rain entities count as SRI ANDAL
const MR=[[/new\s*rain/i,'SRI ANDAL'],[/v\.?\s*v\.?\s*g\b/i,'V.V.G'],[/krafton/i,'KRAFTON'],[/sai\s*shakt/i,'SAI SHAKTI'],[/orchid/i,'ORCHID'],[/om\s*sree/i,'OM SREE'],[/venkatesw/i,'VENKATESWAR'],[/balaji/i,'BALAJI']];
const mill=v=>{const s=String(v||'');for(const [r,n] of MR)if(r.test(s))return n;return MILL[s]||s;};
const S={mode:'day',month:'',mrows:null,root:null,rows:[],from:'',to:'',busy:false,err:'',open:{}};
const CSS=`<style>
.riv .bar{display:flex;flex-wrap:wrap;gap:8px;align-items:end;margin:8px 0}.riv .bar label{display:flex;flex-direction:column;font-size:12px;color:#607d8b}
.riv .kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px;margin:10px 0}
.riv .kpi{background:#fff;border:1px solid #e0e6ea;border-top:3px solid #e67e22;border-radius:12px;padding:10px}.riv .kpi b{display:block;font-size:20px;color:#d35400}.riv .kpi small{color:#607d8b}
.riv table{width:100%;border-collapse:collapse;font-size:13px}.riv th,.riv td{padding:6px 8px;border-bottom:1px solid #eceff1;text-align:left;vertical-align:top}
.riv th{background:#263238;color:#fff;font-size:12px}.riv td.n,.riv th.n{text-align:right;white-space:nowrap}
.riv tr.v td{background:#fff7ef;font-weight:700}.riv tr.g td{background:#fafbfc}.riv tr.r td{font-size:12px;color:#455a64}
.riv a{cursor:pointer;color:#0d47a1;text-decoration:none}.riv .hold{color:#7b1fa2;font-weight:700}.riv .muted{color:#78909c;font-size:12px}
</style>`;

function vendors(){const V={};S.rows.forEach(g=>{const k=mill(g.supplier);const v=V[k]=V[k]||{supplier:'',sups:[],mill:k,reels:0,kg:0,hold:0,grns:[]};v.reels+=num(g.reels);v.kg+=num(g.kg);v.hold+=num(g.hold);v.grns.push(g);if(!v.sups.includes(g.supplier)){v.sups.push(g.supplier);v.supplier=v.sups.join(' + ');}});return Object.values(V).sort((a,b)=>b.kg-a.kg);}

function draw(){const el=S.root;if(!el)return;if(S.mode==='month')return drawMonth();const V=vendors();const T=V.reduce((a,v)=>({reels:a.reels+v.reels,kg:a.kg+v.kg,hold:a.hold+v.hold,grn:a.grn+v.grns.length}),{reels:0,kg:0,hold:0,grn:0});
 const k=(v,l)=>`<div class="kpi"><b>${v}</b><small>${l}</small></div>`;
 el.innerHTML=CSS+`<div class="riv"><div class="card"><h2>Reel Inward — Vendor-wise</h2>
 <p class="muted">Reels received on GRN (including QC hold) for the selected dates, vendor-wise. Same numbers as "Inward (GRN)" in Reel Stock. Tap a vendor to see its GRNs, tap a GRN to see the reels.</p>
 <div class="bar"><label>From<input type="date" id="rivF" value="${S.from}"></label><label>To<input type="date" id="rivT" value="${S.to}"></label>
 <button type="button" data-q="0">Today</button><button type="button" data-q="1">Yesterday</button><button type="button" data-q="7">Last 7 days</button><button type="button" data-q="30">Last 30 days</button>
 <button type="button" class="pri" id="rivGo">${S.busy?'Loading…':'Show'}</button><button type="button" class="secondary" id="rivCsv">Download Excel (CSV)</button><button type="button" class="secondary" id="rivPdf">Print / PDF</button><button type="button" class="secondary" id="rivMon">Month sheet</button></div>
 ${S.err?`<p style="color:#c62828">${esc(S.err)}</p>`:''}
 <p class="muted">Last refreshed ${S.at?S.at.toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'}):'\u2014'} \u00b7 refreshes by itself every 5 min while today is selected. A new GRN shows here after the ERP sync picks it up.</p>
 <div class="kpis">${k(V.length,'Vendors')}${k(T.grn,'GRNs')}${k(kg(T.reels),'Reels')}${k(tn(T.kg)+' t','Weight')}${k(kg(T.hold),'Reels in QC hold')}</div>
 ${V.length?`<h3 style="margin:6px 0">Daily Unloading Report — ${dmy(S.from)}${S.to!==S.from?' to '+dmy(S.to):''}</h3><div class="table-wrap" style="max-width:720px;margin-bottom:14px"><table><thead><tr><th>Sl No</th><th>Mill Name</th><th class="n">Vehicle No.</th><th class="n">Reel Qty</th><th class="n">Total Weight (kg)</th></tr></thead><tbody>${V.map((v,i)=>`<tr><td>${i+1}</td><td><b>${esc(v.mill)}</b>${v.mill!==v.supplier?`<div class="muted">${esc(v.supplier)}</div>`:''}</td><td class="n">${v.grns.length}</td><td class="n">${kg(v.reels)}</td><td class="n">${kg(v.kg)}</td></tr>`).join('')}</tbody><tfoot><tr class="v"><td></td><td>TOTAL</td><td class="n">${T.grn}</td><td class="n">${kg(T.reels)}</td><td class="n">${kg(T.kg)}</td></tr></tfoot></table></div><h3 style="margin:6px 0">Detail — vendor, GRN and reels</h3>`:''}
 <div class="table-wrap"><table><thead><tr><th>Vendor / GRN / Reel</th><th>Date</th><th class="n">Reels</th><th class="n">Weight (kg)</th><th class="n">Weight (t)</th><th class="n">QC hold reels</th></tr></thead><tbody>
 ${V.map(v=>{const ok='v|'+v.supplier,op=S.open[ok];return `<tr class="v"><td><a data-k="${esc(ok)}">${op?'▾':'▸'} ${esc(v.mill)}</a> <span class="muted">${v.mill!==v.supplier?esc(v.supplier)+' · ':''}(${v.grns.length} GRN)</span></td><td></td><td class="n">${kg(v.reels)}</td><td class="n">${kg(v.kg)}</td><td class="n">${tn(v.kg)}</td><td class="n ${v.hold?'hold':''}">${kg(v.hold)}</td></tr>`+
  (op?v.grns.map(g=>{const gk='g|'+g.day+'|'+g.grn,gop=S.open[gk];return `<tr class="g"><td style="padding-left:26px"><a data-k="${esc(gk)}">${gop?'▾':'▸'} ${esc(g.grn||'(no GRN no)')}</a>${v.sups.length>1?' <span class="muted">'+esc(g.supplier)+'</span>':''}</td><td>${dmy(g.day)}</td><td class="n">${kg(g.reels)}</td><td class="n">${kg(g.kg)}</td><td class="n">${tn(g.kg)}</td><td class="n ${g.hold?'hold':''}">${kg(g.hold)}</td></tr>`+
   (gop?(g.list||[]).map(r=>`<tr class="r"><td style="padding-left:52px">Reel ${esc(r.reel)} <span class="muted">· mill ${esc(r.mill||'—')}</span></td><td>${esc(r.gsm)} GSM · ${esc(r.bf)} BF · ${esc(r.size)} cm · ${esc(r.shade||'')}</td><td></td><td class="n">${kg(r.kg)}</td><td></td><td class="n ${/hold/i.test(r.qc)?'hold':''}">${esc(r.qc||'')}</td></tr>`).join(''):'');}).join(''):'');}).join('')}
 </tbody>${V.length?`<tfoot><tr class="v"><td>Total</td><td></td><td class="n">${kg(T.reels)}</td><td class="n">${kg(T.kg)}</td><td class="n">${tn(T.kg)}</td><td class="n">${kg(T.hold)}</td></tr></tfoot>`:''}</table>
 ${V.length?'':`<p class="empty">${S.busy?'Loading…':'No reels received on GRN in these dates.'}</p>`}</div></div></div>`;
 el.querySelectorAll('[data-q]').forEach(b=>b.onclick=()=>{const n=+b.dataset.q,t=new Date();if(n===1){const y=new Date(t-864e5);S.from=S.to=iso(y);}else{S.to=iso(t);S.from=iso(new Date(t-(n?n-1:0)*864e5));}load();});
 el.querySelector('#rivGo').onclick=()=>{S.from=el.querySelector('#rivF').value;S.to=el.querySelector('#rivT').value;load();};
 el.querySelector('#rivCsv').onclick=csv;el.querySelector('#rivPdf').onclick=pdf;el.querySelector('#rivMon').onclick=()=>{S.mode='month';loadMonth();};
 el.querySelectorAll('[data-k]').forEach(a=>a.onclick=()=>{S.open[a.dataset.k]=!S.open[a.dataset.k];draw();});}

function csv(){const q=v=>'"'+String(v??'').replace(/"/g,'""')+'"';const L=[['Date','Vendor','GRN No','Reel No','Mill No','GSM','BF','Size (cm)','Shade','Weight (kg)','QC Status'].map(q).join(',')];
 S.rows.forEach(g=>(g.list||[]).forEach(r=>L.push([dmy(g.day),g.supplier,g.grn,r.reel,r.mill,r.gsm,r.bf,r.size,r.shade,r.kg,r.qc].map(q).join(','))));
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+L.join('\n')],{type:'text/csv'}));a.download=`reel_inward_vendor_${S.from}_${S.to}.csv`;a.click();}

function pdf(){const V=vendors();if(!V.length){alert('Nothing to print.');return;}const T=V.reduce((a,v)=>({reels:a.reels+v.reels,kg:a.kg+v.kg,grn:a.grn+v.grns.length}),{reels:0,kg:0,grn:0});
 const dt=dmy(S.from)+(S.to!==S.from?' to '+dmy(S.to):'');
 const h=`<!doctype html><html><head><meta charset="utf-8"><title>Daily Unloading Report ${dt}</title><style>@page{size:A4;margin:14mm}body{font-family:Arial;font-size:13px}table{border-collapse:collapse;width:100%;max-width:640px}th,td{border:1.5px solid #000;padding:6px 8px}th{background:#c6efce}.t th{background:#c6efce;font-size:16px}.n{text-align:right}.c{text-align:center}tfoot td{background:#ffff00;font-weight:700}</style></head><body>
 <table class="t"><tr><th colspan="4" style="text-align:center">DAILY UNLOADING REPORT</th><th>DATE-${dt}</th></tr>
 <tr><th class="c">SL NO.</th><th>MILL NAME</th><th class="c">VEHICLE NO.</th><th class="c">REEL QTY</th><th class="c">TOTAL WEIGHT</th></tr>
 ${V.map((v,i)=>`<tr><td class="c">${i+1}</td><td>${esc(v.mill)}</td><td class="c">${v.grns.length}</td><td class="c">${kg(v.reels)}</td><td class="n">${kg(v.kg)}</td></tr>`).join('')}
 <tfoot><tr><td></td><td>TOTAL</td><td class="c">${T.grn}</td><td class="c">${kg(T.reels)}</td><td class="n">${kg(T.kg)}</td></tr></tfoot></table>
 <p style="font-size:10px;color:#555">Vehicle No. = number of GRNs. Source: ERP GRN (reels incl. QC hold).</p></body></html>`;
 const w=window.open('','_blank');if(w){w.document.write(h);w.document.close();setTimeout(()=>{w.focus();w.print();},400);}}

// ---- Month sheet (UNLOADING REPORT <MONTH>) in the plant's Excel layout: date rows x mill columns, kg per cell ----
const MCOLS=['V.V.G','KRAFTON','SAI SHAKTI','ORCHID','OM SREE','SRI ANDAL','VENKATESWAR','BALAJI'];
const DAYS=['SUNDAY','MONDAY','TUESDAY','WEDNESDAY','THURSDAY','FRIDAY','SATURDAY'];
function monthData(){const [y,m]=S.month.split('-').map(Number),n=new Date(y,m,0).getDate(),D={},extra=[];
 S.mrows.forEach(g=>{const ml=mill(g.supplier);if(!MCOLS.includes(ml)&&!extra.includes(ml))extra.push(ml);const d=D[g.day]=D[g.day]||{veh:0,kg:0,c:{}};d.veh++;d.kg+=num(g.kg);d.c[ml]=(d.c[ml]||0)+num(g.kg);});
 const cols=MCOLS.concat(extra),rows=[];for(let i=1;i<=n;i++){const ds=`${y}-${String(m).padStart(2,'0')}-${String(i).padStart(2,'0')}`,wd=new Date(y,m-1,i).getDay();rows.push({ds,day:DAYS[wd],sun:wd===0,d:D[ds]});}
 const T={veh:0,kg:0,c:{}};rows.forEach(r=>{if(!r.d)return;T.veh+=r.d.veh;T.kg+=r.d.kg;cols.forEach(c=>{if(r.d.c[c])T.c[c]=(T.c[c]||0)+r.d.c[c];});});
 const title='UNLOADING REPORT '+new Date(y,m-1,1).toLocaleString('en-US',{month:'long'}).toUpperCase()+' - '+y;return {cols,rows,T,title};}
function monthTable(M,pr){const f=v=>v?kg(v):'\u2013';
 return `<table class="mt"><thead><tr><th colspan="${M.cols.length+4}" class="ttl">${esc(M.title)}</th></tr><tr><th>DATE</th><th>DAY</th><th>VEHICLE<br>NO.</th>${M.cols.map(c=>`<th>${esc(c)}</th>`).join('')}<th class="tw">TOTAL<br>WEIGHT</th></tr></thead><tbody>
 ${M.rows.map(r=>`<tr${r.sun?' class="sun"':''}><td class="dt">${dmy(r.ds)}</td><td class="dy">${r.day}</td>${r.sun&&!r.d?`<td class="band" colspan="${M.cols.length+1}"></td>`:`<td class="c">${r.d?r.d.veh:''}</td>${M.cols.map(c=>`<td class="n">${f(r.d&&r.d.c[c])}</td>`).join('')}`}<td class="n tw">${f(r.d&&r.d.kg)}</td></tr>`).join('')}
 </tbody><tfoot><tr><td colspan="2">TOTAL-</td><td class="c">${M.T.veh}</td>${M.cols.map(c=>`<td class="n">${M.T.c[c]?kg(M.T.c[c]):''}</td>`).join('')}<td class="n">${kg(M.T.kg)}</td></tr></tfoot></table>`;}
const MCSS=`.mt{border-collapse:collapse;font-family:Arial,sans-serif;font-size:12px;width:100%}.mt th,.mt td{border:1px solid #444;padding:3px 6px}.mt th{background:#92d050;color:#000;text-align:center;font-weight:700}.mt th.ttl{font-size:15px}.mt td{background:#d9d9d9}.mt td.dt,.mt td.dy{font-weight:700;white-space:nowrap}.mt .n{text-align:right;white-space:nowrap}.mt .c{text-align:center}.mt td.tw{background:#f4b183;font-weight:700}.mt th.tw{background:#92d050}.mt tr.sun td.band{background:#c9c900}.mt tfoot td{background:#c9a227;font-weight:700}`;
function drawMonth(){const el=S.root;const M=S.mrows?monthData():null;
 el.innerHTML=CSS+`<style>${MCSS}</style><div class="riv"><div class="card"><h2>Reel Inward \u2014 Month sheet</h2>
 <p class="muted">Date-wise unloading weight (kg) per mill for the month, from ERP GRN. Vehicle No. = number of GRNs that day. All New Rain entities are counted under SRI ANDAL.</p>
 <div class="bar"><label>Month<input type="month" id="rivM" value="${S.month}"></label><button type="button" class="pri" id="rivMGo">${S.busy?'Loading\u2026':'Show'}</button><button type="button" class="secondary" id="rivMPdf">Print / PDF</button><button type="button" class="secondary" id="rivDay">Back to day view</button></div>
 ${S.err?`<p style="color:#c62828">${esc(S.err)}</p>`:''}<div class="table-wrap">${M?monthTable(M):''}</div></div></div>`;
 el.querySelector('#rivMGo').onclick=()=>{S.month=el.querySelector('#rivM').value||S.month;loadMonth();};
 el.querySelector('#rivDay').onclick=()=>{S.mode='day';draw();};
 el.querySelector('#rivMPdf').onclick=()=>{const w=window.open('','_blank');if(!w)return;w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(M.title)}</title><style>@page{size:A4 landscape;margin:8mm}body{margin:0}${MCSS}.mt{font-size:11px}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}</style></head><body>${monthTable(M)}</body></html>`);w.document.close();setTimeout(()=>{w.focus();w.print();},400);};}
async function loadMonth(){if(!S.month)S.month=iso(new Date()).slice(0,7);const [y,m]=S.month.split('-').map(Number);S.busy=true;S.err='';drawMonth();
 try{S.mrows=await rpc('reel_inward_vendor',{p_from:`${S.month}-01`,p_to:`${S.month}-${String(new Date(y,m,0).getDate()).padStart(2,'0')}`})||[];}catch(e){S.err='Could not load: '+e.message;S.mrows=[];}S.busy=false;drawMonth();}

async function load(){S.busy=true;S.err='';draw();try{S.rows=await rpc('reel_inward_vendor',{p_from:S.from,p_to:S.to})||[];}catch(e){S.err='Could not load: '+e.message;S.rows=[];}S.busy=false;S.at=new Date();draw();}
function autoRefresh(){if(!S.root||!S.root.isConnected||document.hidden||S.busy)return;const t=iso(new Date());if(S.mode==='month'){if(S.month===t.slice(0,7))loadMonth();}else if(S.to>=t)load();}
export function mountReelInward(el,opt){S.root=el;if(!S.tm){S.tm=setInterval(autoRefresh,300000);document.addEventListener('visibilitychange',()=>{if(!document.hidden&&S.at&&Date.now()-S.at>60000)autoRefresh();});}if(!S.to){const t=iso(new Date());S.from=(opt&&opt.from)||t;S.to=(opt&&opt.to)||t;}draw();load();}
