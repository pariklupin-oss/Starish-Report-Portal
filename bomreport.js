/* BOM reports (25-12-2026)
   1) BOM Created  — BOMs created in ERP on a date / date range, with who created and who last changed them.
   2) BOM Process Check — active BOMs whose process route looks wrong: a process added twice, the same machine used
      for two processes, a process set on the wrong machine (e.g. 2 COLOR PRINTING on OUTWARD QUALITY CHECK),
      missing Corrugation / OQC, or OQC not the last process.
   Data: ERP BOM pages read into Supabase table erp_bom_info (Production_entry). */
const URL_='https://axgyeppfrcmhwrpxztvv.supabase.co/rest/v1/rpc/',KEY_='sb_publishable_fVX7S1YB3Zank8FTUmlpXg_v0nkwLCT';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const iso=d=>new Date(d.getTime()-d.getTimezoneOffset()*6e4).toISOString().slice(0,10);
const dt=s=>{if(!s)return '';const t=String(s).replace('T',' ');const [d,h]=t.split(' ');return d.split('-').reverse().join('-')+(h?' '+h.slice(0,5):'');};
async function rpc(fn,body){const r=await fetch(URL_+fn,{method:'POST',headers:{apikey:KEY_,Authorization:'Bearer '+KEY_,'Content-Type':'application/json'},body:JSON.stringify(body||{})});const t=await r.text();let j=null;try{j=t?JSON.parse(t):null}catch{}if(!r.ok)throw Error((j&&(j.message||j.hint))||('Server error '+r.status));return j;}
const ERP='https://unitechsoftwares.org/cpms/crm/web/index.php?r=production%2Fbom-master%2Fview&id=';
const CSS=`<style>
.bomr .bar{display:flex;flex-wrap:wrap;gap:8px;align-items:end;margin:8px 0}.bomr .bar label{display:flex;flex-direction:column;font-size:12px;color:#607d8b}
.bomr .kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin:10px 0}
.bomr .kpi{background:#fff;border:1px solid #e0e6ea;border-top:3px solid #1f4e78;border-radius:12px;padding:10px;cursor:default}.bomr .kpi b{display:block;font-size:20px;color:#1f4e78}.bomr .kpi small{color:#607d8b}
.bomr .kpi.click{cursor:pointer}.bomr .kpi.on{background:#e3f2fd}
.bomr table{width:100%;border-collapse:collapse;font-size:13px}.bomr th,.bomr td{padding:6px 8px;border-bottom:1px solid #eceff1;text-align:left;vertical-align:top}
.bomr th{background:#1f4e78;color:#fff;font-size:12px}.bomr .muted{color:#78909c;font-size:12px}.bomr .n{text-align:right;white-space:nowrap}
.bomr .tag{display:inline-block;background:#ffebee;color:#c62828;border-radius:8px;padding:1px 7px;margin:1px 0;font-size:12px;font-weight:600}
.bomr .tag.o{background:#fff3e0;color:#e65100}.bomr ol{margin:0;padding-left:18px}.bomr li.bad{color:#c62828;font-weight:700}
.bomr a.code{font-weight:700;color:#1565c0;text-decoration:none}
@media print{.bomr .bar,.bomr .noprint{display:none!important}.bomr th{background:#ddd!important;color:#000!important}}
</style>`;
function csv(name,head,rows){const q=v=>'"'+String(v??'').replace(/"/g,'""')+'"';const b=new Blob(['\ufeff'+[head,...rows].map(r=>r.map(q).join(',')).join('\r\n')],{type:'text/csv'});const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000);}
async function statusLine(){try{const s=await rpc('bom_info_status');return `Data from ERP: ${s.n} BOMs, last read ${dt(String(s.last_fetch||'').slice(0,16).replace('T',' '))}.`;}catch{return '';}}

/* ---------- 1) BOM Created ---------- */
export function mountBomCreated(el){
 const t=iso(new Date());const S={from:t,to:t,q:'',by:'',rows:[],busy:false,err:'',st:''};
 const load=async()=>{S.busy=true;S.err='';draw();try{S.rows=await rpc('bom_created_list',{p_from:S.from,p_to:S.to})||[];S.st=await statusLine();}catch(e){S.err=e.message;S.rows=[];}S.busy=false;draw();};
 function draw(){
  const q=S.q.toLowerCase();const L=S.rows.filter(r=>(!S.by||r.cb===S.by)&&(!q||[r.code,r.cust,r.desc,r.cb].join(' ').toLowerCase().includes(q)));
  const by={};S.rows.forEach(r=>{by[r.cb||'(unknown)']=(by[r.cb||'(unknown)']||0)+1;});
  el.innerHTML=CSS+`<div class="bomr"><div class="card"><h2>BOM Created</h2>
  <p class="muted">New BOMs created in ERP in the selected dates, with the person who created them and who changed them last. ${esc(S.st)}</p>
  <div class="bar"><label>From<input type="date" id="bF" value="${S.from}"></label><label>To<input type="date" id="bT" value="${S.to}"></label>
  <button type="button" class="pri" id="bGo">${S.busy?'Loading…':'Show'}</button>
  <button type="button" class="secondary" id="bToday">Today</button><button type="button" class="secondary" id="b7">Last 7 days</button><button type="button" class="secondary" id="bM">This month</button>
  <label>Search<input id="bQ" value="${esc(S.q)}" placeholder="Item code / customer / name"></label>
  <button type="button" class="secondary" id="bCsv">Download Excel (CSV)</button><button type="button" class="secondary" id="bPdf">Print / PDF</button></div>
  ${S.err?`<p style="color:#c62828">${esc(S.err)}</p>`:''}
  <div class="kpis"><div class="kpi click ${S.by?'':'on'}" data-by=""><b>${S.rows.length}</b><small>BOMs created</small></div>
  ${Object.entries(by).sort((a,b)=>b[1]-a[1]).map(([n,c])=>`<div class="kpi click ${S.by===n?'on':''}" data-by="${esc(n)}"><b>${c}</b><small>${esc(n)}</small></div>`).join('')}</div>
  <div class="table-wrap"><table><thead><tr><th>#</th><th>Created on</th><th>Item Code</th><th>Customer</th><th>Item Description</th><th>Created by</th><th>Last changed</th><th>Changed by</th></tr></thead><tbody>
  ${L.map((r,i)=>`<tr><td>${i+1}</td><td style="white-space:nowrap">${dt(r.ca)}</td><td><a class="code" href="${ERP+r.id}" target="_blank" rel="noopener">${esc(r.code)}</a></td><td>${esc(r.cust)}</td><td>${esc(r.desc)}</td><td><b>${esc(r.cb)}</b></td><td style="white-space:nowrap">${r.ua&&r.ua!==r.ca?dt(r.ua):''}</td><td>${r.ua&&r.ua!==r.ca?esc(r.ub):''}</td></tr>`).join('')||`<tr><td colspan="8" class="muted">${S.busy?'Loading…':'No BOM created in these dates.'}</td></tr>`}
  </tbody></table></div></div></div>`;
  const $=s=>el.querySelector(s);
  $('#bGo').onclick=()=>{S.from=$('#bF').value||t;S.to=$('#bT').value||S.from;if(S.to<S.from)S.to=S.from;S.by='';load();};
  $('#bToday').onclick=()=>{S.from=S.to=iso(new Date());S.by='';load();};
  $('#b7').onclick=()=>{const d=new Date();d.setDate(d.getDate()-6);S.from=iso(d);S.to=iso(new Date());S.by='';load();};
  $('#bM').onclick=()=>{const d=new Date();S.from=iso(new Date(d.getFullYear(),d.getMonth(),1));S.to=iso(d);S.by='';load();};
  $('#bQ').oninput=e=>{S.q=e.target.value;const p=e.target.selectionStart;draw();const n=el.querySelector('#bQ');n.focus();n.setSelectionRange(p,p);};
  el.querySelectorAll('[data-by]').forEach(k=>k.onclick=()=>{S.by=k.dataset.by;draw();});
  $('#bCsv').onclick=()=>csv(`BOM_Created_${S.from}_to_${S.to}.csv`,['Created on','Item Code','Customer','Item Description','Created by','Last changed','Changed by'],L.map(r=>[dt(r.ca),r.code,r.cust,r.desc,r.cb,r.ua&&r.ua!==r.ca?dt(r.ua):'',r.ua&&r.ua!==r.ca?r.ub:'']));
  $('#bPdf').onclick=()=>window.print();
 }
 load();
}

/* ---------- 2) BOM Process Check ---------- */
const TYPES=['Process repeated','Machine repeated','Wrong machine','No process','Missing Corrugation','Missing OQC','Wrong order'];
export function mountBomCheck(el){
 const S={rows:[],n:0,f:'',q:'',busy:false,err:'',st:''};
 const load=async()=>{S.busy=true;S.err='';draw();try{const r=await rpc('bom_process_check');S.rows=r.rows||[];S.n=r.n_boms||0;S.st=await statusLine();}catch(e){S.err=e.message;}S.busy=false;draw();};
 function draw(){
  const q=S.q.toLowerCase();const cnt={};S.rows.forEach(r=>[...new Set((r.issues||[]).map(i=>i.t))].forEach(t=>cnt[t]=(cnt[t]||0)+1));
  const L=S.rows.filter(r=>(!S.f||(r.issues||[]).some(i=>i.t===S.f))&&(!q||[r.code,r.cust,r.desc,r.cb,r.ub].join(' ').toLowerCase().includes(q)));
  const badP=r=>{const s=new Set();(r.issues||[]).forEach(i=>{const m=i.d.match(/^(.+?) (added|on) /);if(m)s.add(m[1]);});return s;};
  el.innerHTML=CSS+`<div class="bomr"><div class="card"><h2>BOM Process Check</h2>
  <p class="muted">Active BOMs whose process route needs correction in ERP: the same process added twice, one machine used for two processes, a process set on the wrong machine (for example 2 COLOR PRINTING AND SLOTTING on another machine), Corrugation or OQC missing, or OQC not the last process. Click a count to filter. ${esc(S.st)}</p>
  <div class="bar"><button type="button" class="pri" id="cGo">${S.busy?'Loading…':'Refresh'}</button>
  <label>Search<input id="cQ" value="${esc(S.q)}" placeholder="Item code / customer"></label>
  <button type="button" class="secondary" id="cCsv">Download Excel (CSV)</button><button type="button" class="secondary" id="cPdf">Print / PDF</button></div>
  ${S.err?`<p style="color:#c62828">${esc(S.err)}</p>`:''}
  <div class="kpis"><div class="kpi click ${S.f?'':'on'}" data-f=""><b>${S.rows.length}</b><small>BOMs to correct (of ${S.n} checked)</small></div>
  ${TYPES.filter(t=>cnt[t]).map(t=>`<div class="kpi click ${S.f===t?'on':''}" data-f="${esc(t)}" style="border-top-color:${/Missing|order/.test(t)?'#e65100':'#c62828'}"><b>${cnt[t]}</b><small>${esc(t)}</small></div>`).join('')}</div>
  <div class="table-wrap"><table><thead><tr><th>#</th><th>Item Code</th><th>Customer / Item</th><th>Problem</th><th>Process route in ERP (process — machine)</th><th>Created / changed by</th></tr></thead><tbody>
  ${L.map((r,i)=>{const bp=badP(r);return `<tr><td>${i+1}</td><td><a class="code" href="${ERP+r.id}" target="_blank" rel="noopener">${esc(r.code)}</a></td><td>${esc(r.cust)}<div class="muted">${esc(r.desc)}</div></td>
  <td>${(r.issues||[]).map(x=>`<div><span class="tag ${/Missing|order/.test(x.t)?'o':''}">${esc(x.t)}</span><div class="muted">${esc(x.d)}</div></div>`).join('')}</td>
  <td><ol>${(r.procs||[]).map(p=>`<li class="${bp.has(p.p)?'bad':''}">${esc(p.p)} — <i>${esc(p.m||'(no machine)')}</i></li>`).join('')}</ol></td>
  <td>${esc(r.cb)}${r.ub&&r.ub!==r.cb?`<div class="muted">changed: ${esc(r.ub)} ${dt(r.ua)}</div>`:''}</td></tr>`;}).join('')||`<tr><td colspan="6" class="muted">${S.busy?'Loading…':'No problem found.'}</td></tr>`}
  </tbody></table></div></div></div>`;
  const $=s=>el.querySelector(s);
  $('#cGo').onclick=load;
  $('#cQ').oninput=e=>{S.q=e.target.value;const p=e.target.selectionStart;draw();const n=el.querySelector('#cQ');n.focus();n.setSelectionRange(p,p);};
  el.querySelectorAll('[data-f]').forEach(k=>k.onclick=()=>{S.f=k.dataset.f;draw();});
  $('#cCsv').onclick=()=>csv('BOM_Process_Check.csv',['Item Code','Customer','Item Description','Problem','Details','Process route','Created by','Changed by'],L.map(r=>[r.code,r.cust,r.desc,(r.issues||[]).map(x=>x.t).join('; '),(r.issues||[]).map(x=>x.d).join('; '),(r.procs||[]).map(p=>p.i+'. '+p.p+' - '+(p.m||'')).join(' | '),r.cb,r.ub]));
  $('#cPdf').onclick=()=>window.print();
 }
 load();
}
