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
async function statusLine(){try{const s=await rpc('bom_info_status');return `Data from ERP: ${s.n} BOMs, last read ${s.last_fetch?new Date(s.last_fetch).toLocaleString('en-GB',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}):''}.`;}catch{return '';}}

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

/* ---------- 3) Print Machine Change (26-12-2026) ----------
   Supervisor picks JF / SMARTTECH / NEW on 2 COLOR PRINTING entries in Production V3.
   Here the manager approves the machine per item; the ERP console script then changes the BOM's printing machine. */
const MCS=['JF MACHINE','SMARTTECH MACHINE','NEW MACHINE'];
export function mountBomMc(el,opt){
 const S={rows:[],f:'todo',q:'',sel:{},pick:{},busy:false,err:'',msg:''};const by=(opt&&opt.user)||'';
 const stOf=r=>r.status||'new';
 const load=async()=>{S.busy=true;S.err='';draw();try{S.rows=await rpc('bom_mc_list')||[];}catch(e){S.err=e.message;}S.busy=false;draw();};
 const act=async(action)=>{const items=S.rows.filter(r=>S.sel[r.code]).map(r=>({code:r.code,machine:S.pick[r.code]||r.last}));if(!items.length){alert('Tick at least one item.');return;}
  if(action==='approve'&&!confirm(items.length+' item(s): the BOM printing machine will be changed in ERP when the ERP script runs. Approve?'))return;
  const pin=(prompt('Production Manager PIN:')||'').trim();if(!pin)return;
  try{await rpc('bom_mc_set',{p_pin:pin,p_items:items,p_action:action,p_by:by});S.sel={};S.msg=items.length+' item(s) '+(action==='approve'?'approved':action==='reject'?'rejected':'reset')+'.';await load();}catch(e){alert(e.message);}};
 function draw(){
  const q=S.q.toLowerCase();const cnt={todo:0,approved:0,done:0,error:0,rejected:0};
  S.rows.forEach(r=>{const s=stOf(r);if(s==='new')cnt.todo++;else if(cnt[s]!==undefined)cnt[s]++;});
  const L=S.rows.filter(r=>{const s=stOf(r);if(S.f==='todo'&&s!=='new')return false;if(S.f!=='todo'&&S.f!=='all'&&s!==S.f)return false;return !q||[r.code,r.cust,r.name,r.last].join(' ').toLowerCase().includes(q);});
  const tab=(k,l)=>`<div class="kpi click ${S.f===k?'on':''}" data-f="${k}"><b>${k==='all'?S.rows.length:cnt[k]}</b><small>${l}</small></div>`;
  el.innerHTML=CSS+`<div class="bomr"><div class="card"><h2>Print Machine Change (BOM)</h2>
  <p class="muted">Items printed on JF / SMARTTECH / NEW machine (chosen by the supervisor in the Production app). Tick items, check the machine, and Approve. Approved items are changed in the ERP BOM (2 COLOR PRINTING process) when the ERP script runs; new job cards then show that machine. Other processes are not changed.</p>
  <div class="bar"><button type="button" class="pri" id="mGo">${S.busy?'Loading…':'Refresh'}</button><label>Search<input id="mQ" value="${esc(S.q)}" placeholder="Item code / customer"></label>
  <button type="button" class="pri" id="mAp">✔ Approve selected</button><button type="button" class="secondary" id="mRj">✕ Reject selected</button><button type="button" class="secondary" id="mRs">↺ Reset selected</button></div>
  ${S.err?`<p style="color:#c62828">${esc(S.err)}</p>`:''}${S.msg?`<p style="color:#2e7d32">${esc(S.msg)}</p>`:''}
  <div class="kpis">${tab('todo','To approve')}${tab('approved','Approved – waiting for ERP')}${tab('done','Changed in ERP')}${tab('error','ERP error')}${tab('rejected','Rejected')}${tab('all','All')}</div>
  <div class="table-wrap"><table><thead><tr><th><input type="checkbox" id="mAll"></th><th>Item Code</th><th>Customer / Item</th><th>Runs (machine × times)</th><th>Last run</th><th>BOM machine now</th><th>Change BOM to</th><th>Status</th></tr></thead><tbody>
  ${L.map(r=>{const s=stOf(r),cur=S.pick[r.code]||r.new||r.last;return `<tr><td>${s==='done'?'':`<input type="checkbox" data-s="${esc(r.code)}" ${S.sel[r.code]?'checked':''}>`}</td>
  <td>${r.bom_id?`<a class="code" href="${ERP+r.bom_id}" target="_blank" rel="noopener">${esc(r.code)}</a>`:`<b>${esc(r.code)}</b>`}</td><td>${esc(r.cust)}<div class="muted">${esc(r.name)}</div></td>
  <td>${Object.entries(r.cnt||{}).map(([m,n])=>esc(m.replace(' MACHINE',''))+' × '+n).join('<br>')}</td><td>${esc(r.last)}<div class="muted">${esc(r.date||'')} · WO ${esc(r.wo||'')}</div></td>
  <td>${esc(r.bom_mc||'2 COLOR PRINTER AND SLOTTER')}</td>
  <td>${s==='done'?esc(r.new):`<select data-m="${esc(r.code)}">${MCS.map(m=>`<option ${m===cur?'selected':''}>${m}</option>`).join('')}</select>`}</td>
  <td>${s==='new'?'<span class="tag o">To approve</span>':s==='approved'?'<span class="tag o">Approved</span><div class="muted">'+esc(r.by||'')+'</div>':s==='done'?'<span class="tag" style="background:#e8f5e9;color:#2e7d32">Changed in ERP</span><div class="muted">'+dt(r.done_at)+'</div>':s==='error'?'<span class="tag">ERP error</span><div class="muted">'+esc(r.note||'')+'</div>':'<span class="tag">Rejected</span>'}${!r.bom_id&&s!=='done'?'<div class="muted">BOM id not known</div>':''}</td></tr>`;}).join('')||`<tr><td colspan="8" class="muted">${S.busy?'Loading…':'Nothing here yet. Items appear after supervisors pick the printing machine in Production entries.'}</td></tr>`}
  </tbody></table></div></div></div>`;
  const $=s=>el.querySelector(s);
  $('#mGo').onclick=load;$('#mAp').onclick=()=>act('approve');$('#mRj').onclick=()=>act('reject');$('#mRs').onclick=()=>act('reset');
  $('#mQ').oninput=e=>{S.q=e.target.value;const p=e.target.selectionStart;draw();const n=el.querySelector('#mQ');n.focus();n.setSelectionRange(p,p);};
  el.querySelectorAll('[data-f]').forEach(k=>k.onclick=()=>{S.f=k.dataset.f;S.sel={};draw();});
  el.querySelectorAll('[data-s]').forEach(c=>c.onchange=()=>{S.sel[c.dataset.s]=c.checked;});
  el.querySelectorAll('[data-m]').forEach(c=>c.onchange=()=>{S.pick[c.dataset.m]=c.value;});
  $('#mAll').onchange=e=>{L.forEach(r=>{if(stOf(r)!=='done')S.sel[r.code]=e.target.checked;});draw();};
 }
 load();
}

/* ---------- 4) Total BOM (26-12-2026) — all active ERP BOMs, refreshed by the Admin PC every 2 hours ---------- */
export function mountBomTotal(el){
 const S={d:null,q:'',cust:'',busy:false,err:'',lim:300};
 const load=async()=>{S.busy=true;S.err='';draw();try{S.d=await rpc('bom_total');}catch(e){S.err=e.message;}S.busy=false;draw();};
 function draw(){
  const d=S.d||{rows:[],by_cust:[],by_ply:[]};const q=S.q.toLowerCase();
  const L=(d.rows||[]).filter(r=>(!S.cust||(r[2]||'(no customer)')===S.cust)&&(!q||[r[1],r[2],r[3],r[11]].join(' ').toLowerCase().includes(q)));
  const k=(v,l,c)=>`<div class="kpi"${c?` style="border-top-color:${c}"`:''}><b>${v??'—'}</b><small>${l}</small></div>`;
  el.innerHTML=CSS+`<div class="bomr"><div class="card"><h2>Total BOM</h2>
  <p class="muted">All active BOMs in ERP. The Admin PC reads the ERP BOM list every 2 hours (new BOMs are added, deactivated BOMs are removed). Last read: ${d.last_sync?new Date(d.last_sync).toLocaleString('en-GB',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}):'—'}.</p>
  <div class="kpis">${k(d.active,'Active BOMs in ERP')}${k(d.today,'Created today','#2e7d32')}${k(d.month,'Created this month','#2e7d32')}${k(d.inactive,'Deactivated (removed from ERP list)','#78909c')}${k((d.detail||0)+' / '+(d.active||0),'Creator & process read','#e65100')}</div>
  <div class="bar"><button type="button" class="pri" id="tGo">${S.busy?'Loading…':'Refresh'}</button><label>Customer<select id="tC"><option value="">All customers</option>${(d.by_cust||[]).map(c=>`<option value="${esc(c.c)}" ${S.cust===c.c?'selected':''}>${esc(c.c)} (${c.n})</option>`).join('')}</select></label>
  <label>Search<input id="tQ" value="${esc(S.q)}" placeholder="Item code / customer / name"></label><button type="button" class="secondary" id="tCsv">Download Excel (CSV)</button></div>
  ${S.err?`<p style="color:#c62828">${esc(S.err)}</p>`:''}
  <details><summary class="muted" style="cursor:pointer">Customer-wise and ply-wise count</summary><div style="display:flex;gap:16px;flex-wrap:wrap;margin:8px 0">
  <table style="width:auto"><thead><tr><th>Customer</th><th class="n">BOMs</th></tr></thead><tbody>${(d.by_cust||[]).map(c=>`<tr><td>${esc(c.c)}</td><td class="n">${c.n}</td></tr>`).join('')}</tbody></table>
  <table style="width:auto"><thead><tr><th>Ply</th><th class="n">BOMs</th></tr></thead><tbody>${(d.by_ply||[]).map(c=>`<tr><td>${esc(c.c)}</td><td class="n">${c.n}</td></tr>`).join('')}</tbody></table></div></details>
  <p class="muted">${L.length} BOM${L.length>S.lim?' — showing first '+S.lim+' (search or pick a customer, or download Excel for all)':''}</p>
  <div class="table-wrap"><table><thead><tr><th>#</th><th>Item Code</th><th>Customer</th><th>Item Description</th><th>Size (L×W×H)</th><th>Box</th><th>Ply</th><th>Printing</th><th>Created on</th><th>Created by</th></tr></thead><tbody>
  ${L.slice(0,S.lim).map((r,i)=>`<tr><td>${i+1}</td><td><a class="code" href="${ERP+r[0]}" target="_blank" rel="noopener">${esc(r[1])}</a></td><td>${esc(r[2])}</td><td>${esc(r[3])}</td><td style="white-space:nowrap">${esc([r[4],r[5],r[6]].filter(Boolean).join(' × '))}</td><td>${esc(r[7])}</td><td>${esc(r[8])}</td><td>${esc(r[9])}</td><td style="white-space:nowrap">${dt(r[10])}</td><td>${esc(r[11])}</td></tr>`).join('')||`<tr><td colspan="10" class="muted">${S.busy?'Loading…':'No BOM.'}</td></tr>`}
  </tbody></table></div></div></div>`;
  const $=s=>el.querySelector(s);
  $('#tGo').onclick=load;$('#tC').onchange=e=>{S.cust=e.target.value;draw();};
  $('#tQ').oninput=e=>{S.q=e.target.value;const p=e.target.selectionStart;draw();const n=el.querySelector('#tQ');n.focus();n.setSelectionRange(p,p);};
  $('#tCsv').onclick=()=>csv('Total_BOM.csv',['Item Code','Customer','Item Description','Length','Width','Height','Box Type','Ply','Printing','Created on','Created by'],L.map(r=>[r[1],r[2],r[3],r[4],r[5],r[6],r[7],r[8],r[9],dt(r[10]),r[11]]));
 }
 load();
}

/* ---------- 5) Duplicate BOM (26-12-2026) — same ITEM NAME (spaces, dots, dashes, brackets and case ignored) ---------- */
export function mountBomDup(el){
 const S={g:[],q:'',multi:false,busy:false,err:''};
 const load=async()=>{S.busy=true;S.err='';draw();try{S.g=await rpc('bom_duplicates')||[];}catch(e){S.err=e.message;}S.busy=false;draw();};
 function draw(){
  const q=S.q.toLowerCase();const L=S.g.filter(g=>(!S.multi||g.custs<=1)&&(!q||JSON.stringify(g).toLowerCase().includes(q)));
  const extra=S.g.reduce((n,g)=>n+(g.items||[]).length-1,0),same=S.g.filter(g=>g.custs<=1).length;
  el.innerHTML=CSS+`<div class="bomr"><div class="card"><h2>Duplicate BOM</h2>
  <p class="muted">Active BOMs with the same item name (spaces, dots, dashes, brackets and capital/small letters are ignored). Check each group: if it is really the same box, keep one BOM and deactivate the extra ones in ERP.</p>
  <div class="kpis"><div class="kpi"><b>${S.g.length}</b><small>Duplicate groups</small></div><div class="kpi" style="border-top-color:#c62828"><b>${extra}</b><small>Extra BOMs (could be removed)</small></div><div class="kpi click ${S.multi?'on':''}" id="dSame" style="border-top-color:#e65100"><b>${same}</b><small>Groups within the same customer (click to filter)</small></div></div>
  <div class="bar"><button type="button" class="pri" id="dGo">${S.busy?'Loading…':'Refresh'}</button><label>Search<input id="dQ" value="${esc(S.q)}" placeholder="Item name / code / customer"></label><button type="button" class="secondary" id="dCsv">Download Excel (CSV)</button></div>
  ${S.err?`<p style="color:#c62828">${esc(S.err)}</p>`:''}
  <div class="table-wrap"><table><thead><tr><th>#</th><th>Item Name</th><th>BOMs with this name (item code · customer · size · ply)</th></tr></thead><tbody>
  ${L.map((g,i)=>`<tr><td>${i+1}</td><td><b>${esc(g.name)}</b><div class="muted">${(g.items||[]).length} BOMs · ${g.custs} customer${g.custs>1?'s':''}</div></td>
  <td>${(g.items||[]).map(x=>`<div><a class="code" href="${ERP+x.id}" target="_blank" rel="noopener">${esc(x.code)}</a> ${esc(x.cust)} <span class="muted">· ${esc(x.size||'—')} · ${esc(x.ply||'')}${x.part?' · '+esc(x.part):''}${x.ca?' · '+dt(x.ca)+' '+esc(x.cb||''):''}</span></div>`).join('')}</td></tr>`).join('')||`<tr><td colspan="3" class="muted">${S.busy?'Loading…':'No duplicate BOM found.'}</td></tr>`}
  </tbody></table></div></div></div>`;
  const $=s=>el.querySelector(s);
  $('#dGo').onclick=load;$('#dSame').onclick=()=>{S.multi=!S.multi;draw();};
  $('#dQ').oninput=e=>{S.q=e.target.value;const p=e.target.selectionStart;draw();const n=el.querySelector('#dQ');n.focus();n.setSelectionRange(p,p);};
  $('#dCsv').onclick=()=>{const rows=[];L.forEach((g,i)=>(g.items||[]).forEach(x=>rows.push([i+1,g.name,x.code,x.desc,x.cust,x.size,x.ply,x.box,x.print,x.part,dt(x.ca),x.cb])));csv('Duplicate_BOM.csv',['Group','Item Name','Item Code','Item Description','Customer','Size','Ply','Box Type','Printing','Part Code','Created on','Created by'],rows);};
 }
 load();
}
