/* Reel Inward - Vendor-wise (23-12-2026): reels received on GRN (incl. QC hold) per vendor and GRN for the chosen dates.
   Supabase reel_inward_vendor(p_from,p_to) over rc_erp_stock_reel_day (ERP GRN Reel Wise sync) - same basis as Reel Stock "Inward". Read-only. */
const URL_='https://axgyeppfrcmhwrpxztvv.supabase.co/rest/v1/rpc/',KEY_='sb_publishable_fVX7S1YB3Zank8FTUmlpXg_v0nkwLCT';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>Number(v)||0,kg=v=>Math.round(num(v)).toLocaleString('en-IN'),tn=v=>(num(v)/1000).toLocaleString('en-IN',{minimumFractionDigits:3,maximumFractionDigits:3});
const dmy=s=>s?String(s).slice(0,10).split('-').reverse().join('-'):'';
const iso=d=>new Date(d.getTime()-d.getTimezoneOffset()*6e4).toISOString().slice(0,10);
async function rpc(fn,body){const r=await fetch(URL_+fn,{method:'POST',headers:{apikey:KEY_,Authorization:'Bearer '+KEY_,'Content-Type':'application/json'},body:JSON.stringify(body||{})});const t=await r.text();let j=null;try{j=t?JSON.parse(t):null}catch{}if(!r.ok)throw Error((j&&(j.message||j.hint))||('Server error '+r.status));return j;}

const S={root:null,rows:[],from:'',to:'',busy:false,err:'',open:{}};
const CSS=`<style>
.riv .bar{display:flex;flex-wrap:wrap;gap:8px;align-items:end;margin:8px 0}.riv .bar label{display:flex;flex-direction:column;font-size:12px;color:#607d8b}
.riv .kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px;margin:10px 0}
.riv .kpi{background:#fff;border:1px solid #e0e6ea;border-top:3px solid #e67e22;border-radius:12px;padding:10px}.riv .kpi b{display:block;font-size:20px;color:#d35400}.riv .kpi small{color:#607d8b}
.riv table{width:100%;border-collapse:collapse;font-size:13px}.riv th,.riv td{padding:6px 8px;border-bottom:1px solid #eceff1;text-align:left;vertical-align:top}
.riv th{background:#263238;color:#fff;font-size:12px}.riv td.n,.riv th.n{text-align:right;white-space:nowrap}
.riv tr.v td{background:#fff7ef;font-weight:700}.riv tr.g td{background:#fafbfc}.riv tr.r td{font-size:12px;color:#455a64}
.riv a{cursor:pointer;color:#0d47a1;text-decoration:none}.riv .hold{color:#7b1fa2;font-weight:700}.riv .muted{color:#78909c;font-size:12px}
</style>`;

function vendors(){const V={};S.rows.forEach(g=>{const k=g.supplier;const v=V[k]=V[k]||{supplier:k,reels:0,kg:0,hold:0,grns:[]};v.reels+=num(g.reels);v.kg+=num(g.kg);v.hold+=num(g.hold);v.grns.push(g);});return Object.values(V).sort((a,b)=>b.kg-a.kg);}

function draw(){const el=S.root;if(!el)return;const V=vendors();const T=V.reduce((a,v)=>({reels:a.reels+v.reels,kg:a.kg+v.kg,hold:a.hold+v.hold,grn:a.grn+v.grns.length}),{reels:0,kg:0,hold:0,grn:0});
 const k=(v,l)=>`<div class="kpi"><b>${v}</b><small>${l}</small></div>`;
 el.innerHTML=CSS+`<div class="riv"><div class="card"><h2>Reel Inward — Vendor-wise</h2>
 <p class="muted">Reels received on GRN (including QC hold) for the selected dates, vendor-wise. Same numbers as "Inward (GRN)" in Reel Stock. Tap a vendor to see its GRNs, tap a GRN to see the reels.</p>
 <div class="bar"><label>From<input type="date" id="rivF" value="${S.from}"></label><label>To<input type="date" id="rivT" value="${S.to}"></label>
 <button type="button" data-q="0">Today</button><button type="button" data-q="1">Yesterday</button><button type="button" data-q="7">Last 7 days</button><button type="button" data-q="30">Last 30 days</button>
 <button type="button" class="pri" id="rivGo">${S.busy?'Loading…':'Show'}</button><button type="button" class="secondary" id="rivCsv">Download Excel (CSV)</button><button type="button" class="secondary" id="rivPdf">Print / PDF</button></div>
 ${S.err?`<p style="color:#c62828">${esc(S.err)}</p>`:''}
 <div class="kpis">${k(V.length,'Vendors')}${k(T.grn,'GRNs')}${k(kg(T.reels),'Reels')}${k(tn(T.kg)+' t','Weight')}${k(kg(T.hold),'Reels in QC hold')}</div>
 <div class="table-wrap"><table><thead><tr><th>Vendor / GRN / Reel</th><th>Date</th><th class="n">Reels</th><th class="n">Weight (kg)</th><th class="n">Weight (t)</th><th class="n">QC hold reels</th></tr></thead><tbody>
 ${V.map(v=>{const ok='v|'+v.supplier,op=S.open[ok];return `<tr class="v"><td><a data-k="${esc(ok)}">${op?'▾':'▸'} ${esc(v.supplier)}</a> <span class="muted">(${v.grns.length} GRN)</span></td><td></td><td class="n">${kg(v.reels)}</td><td class="n">${kg(v.kg)}</td><td class="n">${tn(v.kg)}</td><td class="n ${v.hold?'hold':''}">${kg(v.hold)}</td></tr>`+
  (op?v.grns.map(g=>{const gk='g|'+g.day+'|'+g.grn,gop=S.open[gk];return `<tr class="g"><td style="padding-left:26px"><a data-k="${esc(gk)}">${gop?'▾':'▸'} ${esc(g.grn||'(no GRN no)')}</a></td><td>${dmy(g.day)}</td><td class="n">${kg(g.reels)}</td><td class="n">${kg(g.kg)}</td><td class="n">${tn(g.kg)}</td><td class="n ${g.hold?'hold':''}">${kg(g.hold)}</td></tr>`+
   (gop?(g.list||[]).map(r=>`<tr class="r"><td style="padding-left:52px">Reel ${esc(r.reel)} <span class="muted">· mill ${esc(r.mill||'—')}</span></td><td>${esc(r.gsm)} GSM · ${esc(r.bf)} BF · ${esc(r.size)} cm · ${esc(r.shade||'')}</td><td></td><td class="n">${kg(r.kg)}</td><td></td><td class="n ${/hold/i.test(r.qc)?'hold':''}">${esc(r.qc||'')}</td></tr>`).join(''):'');}).join(''):'');}).join('')}
 </tbody>${V.length?`<tfoot><tr class="v"><td>Total</td><td></td><td class="n">${kg(T.reels)}</td><td class="n">${kg(T.kg)}</td><td class="n">${tn(T.kg)}</td><td class="n">${kg(T.hold)}</td></tr></tfoot>`:''}</table>
 ${V.length?'':`<p class="empty">${S.busy?'Loading…':'No reels received on GRN in these dates.'}</p>`}</div></div></div>`;
 el.querySelectorAll('[data-q]').forEach(b=>b.onclick=()=>{const n=+b.dataset.q,t=new Date();if(n===1){const y=new Date(t-864e5);S.from=S.to=iso(y);}else{S.to=iso(t);S.from=iso(new Date(t-(n?n-1:0)*864e5));}load();});
 el.querySelector('#rivGo').onclick=()=>{S.from=el.querySelector('#rivF').value;S.to=el.querySelector('#rivT').value;load();};
 el.querySelector('#rivCsv').onclick=csv;el.querySelector('#rivPdf').onclick=pdf;
 el.querySelectorAll('[data-k]').forEach(a=>a.onclick=()=>{S.open[a.dataset.k]=!S.open[a.dataset.k];draw();});}

function csv(){const q=v=>'"'+String(v??'').replace(/"/g,'""')+'"';const L=[['Date','Vendor','GRN No','Reel No','Mill No','GSM','BF','Size (cm)','Shade','Weight (kg)','QC Status'].map(q).join(',')];
 S.rows.forEach(g=>(g.list||[]).forEach(r=>L.push([dmy(g.day),g.supplier,g.grn,r.reel,r.mill,r.gsm,r.bf,r.size,r.shade,r.kg,r.qc].map(q).join(','))));
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+L.join('\n')],{type:'text/csv'}));a.download=`reel_inward_vendor_${S.from}_${S.to}.csv`;a.click();}

function pdf(){const V=vendors();if(!V.length){alert('Nothing to print.');return;}const T=V.reduce((a,v)=>({reels:a.reels+v.reels,kg:a.kg+v.kg,hold:a.hold+v.hold}),{reels:0,kg:0,hold:0});
 const rows=V.map(v=>`<tr class="v"><td>${esc(v.supplier)}</td><td></td><td class="n">${kg(v.reels)}</td><td class="n">${kg(v.kg)}</td><td class="n">${kg(v.hold)}</td></tr>`+v.grns.map(g=>`<tr><td style="padding-left:16px">${esc(g.grn||'')}</td><td>${dmy(g.day)}</td><td class="n">${kg(g.reels)}</td><td class="n">${kg(g.kg)}</td><td class="n">${kg(g.hold)}</td></tr>`).join('')).join('');
 const h=`<!doctype html><html><head><meta charset="utf-8"><title>Reel Inward Vendor-wise ${dmy(S.from)} to ${dmy(S.to)}</title><style>@page{size:A4;margin:12mm}body{font-family:Arial;font-size:11px}h1{font-size:16px;margin:0 0 4px}table{width:100%;border-collapse:collapse;margin-top:8px}th,td{border:1px solid #999;padding:4px 5px}th{background:#e8e8e8;text-align:left}.n{text-align:right}tr.v td{background:#fff1e3;font-weight:700}</style></head><body>
 <b>STARISH AUTOPAC PVT LTD</b><h1>Reel Inward — Vendor-wise</h1><div>${dmy(S.from)} to ${dmy(S.to)} · ${V.length} vendors · ${kg(T.reels)} reels · ${tn(T.kg)} t · QC hold ${kg(T.hold)} reels</div>
 <table><thead><tr><th>Vendor / GRN</th><th>Date</th><th class="n">Reels</th><th class="n">Weight (kg)</th><th class="n">QC hold reels</th></tr></thead><tbody>${rows}</tbody><tfoot><tr class="v"><td>Total</td><td></td><td class="n">${kg(T.reels)}</td><td class="n">${kg(T.kg)}</td><td class="n">${kg(T.hold)}</td></tr></tfoot></table></body></html>`;
 const w=window.open('','_blank');if(w){w.document.write(h);w.document.close();setTimeout(()=>{w.focus();w.print();},400);}}

async function load(){S.busy=true;S.err='';draw();try{S.rows=await rpc('reel_inward_vendor',{p_from:S.from,p_to:S.to})||[];}catch(e){S.err='Could not load: '+e.message;S.rows=[];}S.busy=false;draw();}
export function mountReelInward(el,opt){S.root=el;if(!S.to){const t=iso(new Date());S.from=(opt&&opt.from)||t;S.to=(opt&&opt.to)||t;}draw();load();}
