/* Manual Job Sheet (17-12-2026, format confirmed 18-12-2026): pending jobs for manual / semi-auto machines, process-wise, printed on A4
   so operators can write today's qty on paper. Data: Supabase manual_pending() over production_planning_test (Production V3).
   Done qty = production already entered for that process, so the next day's sheet shows only the balance. Read-only. */
const URL_='https://axgyeppfrcmhwrpxztvv.supabase.co/rest/v1/rpc/',KEY_='sb_publishable_fVX7S1YB3Zank8FTUmlpXg_v0nkwLCT';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>Number(v)||0,fmt=v=>v==null||v===''?'—':Math.round(num(v)).toLocaleString('en-IN');
const dmy=s=>s?String(s).slice(0,10).split('-').reverse().join('-'):'—';
const today=()=>{const d=new Date();return d.toLocaleDateString('en-GB').replace(/\//g,'-');};
const tc=s=>String(s||'').toLowerCase().replace(/\b\w/g,c=>c.toUpperCase());
async function rpc(fn,body){const r=await fetch(URL_+fn,{method:'POST',headers:{apikey:KEY_,Authorization:'Bearer '+KEY_,'Content-Type':'application/json'},body:JSON.stringify(body||{})});const t=await r.text();let j=null;try{j=t?JSON.parse(t):null}catch{}if(!r.ok)throw Error((j&&(j.message||j.hint))||('Server error '+r.status));return j;}

const S={root:null,rows:[],closed:[],busy:false,err:'',off:{},ready:false,q:'',blank:5};
const CSS=`<style>
.mjs .bar{display:flex;flex-wrap:wrap;gap:8px;align-items:end;margin:8px 0}
.mjs .bar label{display:flex;flex-direction:column;font-size:12px;color:#607d8b}
.mjs .chips{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0}
.mjs .chips label{display:flex;align-items:center;gap:6px;border:1px solid #cfd8dc;border-radius:16px;padding:4px 10px;font-size:13px;cursor:pointer;background:#fff}
.mjs .chips label.on{background:#e3f2fd;border-color:#90caf9}
.mjs h3{margin:14px 0 6px;font-size:15px}
.mjs table{width:100%;border-collapse:collapse;font-size:13px}
.mjs th,.mjs td{padding:5px 7px;border-bottom:1px solid #eceff1;text-align:left;vertical-align:top}
.mjs td.n,.mjs th.n{text-align:right;white-space:nowrap}.mjs td small{display:block;color:#78909c;font-size:11.5px}
.mjs .wait{display:inline-block;background:#fff3e0;color:#b26a00;border-radius:8px;padding:0 6px;font-size:11px;font-weight:700}
.mjs .muted{color:#78909c;font-size:12px}
</style>`;

const groups=()=>{const G={};S.rows.forEach(r=>{(G[r.process]=G[r.process]||[]).push(r);});return G;};
function shown(){const q=S.q.trim().toLowerCase();return S.rows.filter(r=>!S.off[r.process]&&(!S.ready||r.ready)&&(!q||[r.wo,r.jc,r.customer,r.code,r.item].join(' ').toLowerCase().includes(q)));}
function byGroup(L){const G={};L.forEach(r=>{(G[r.process]=G[r.process]||[]).push(r);});return G;}

function draw(){const el=S.root;if(!el)return;const G=groups(),L=shown(),B=byGroup(L);
  el.innerHTML=CSS+`<div class="mjs"><div class="card"><h2>Manual Job Sheet</h2>
  <p class="muted">Pending jobs on manual machines (plan date today or earlier). Qty is based on what Corrugation actually made: Balance = Corrugation qty minus Done here (a job drops off when 98% of the Corrugation qty is done). Done = qty already entered in the Production app. Tap <b>Complete</b> on a job that is finished at the qty made (e.g. old job cards) to remove it from the sheet.</p>
  <div class="chips">${Object.keys(G).map(p=>`<label class="${S.off[p]?'':'on'}"><input type="checkbox" data-g="${esc(p)}" ${S.off[p]?'':'checked'}>${esc(tc(p))} (${G[p].length})</label>`).join('')||'<span class="muted">'+(S.busy?'Loading…':'No pending manual jobs.')+'</span>'}</div>
  <div class="bar"><label>Search<input id="mjsQ" value="${esc(S.q)}" placeholder="WO, job card, customer, item"></label>
   <label style="flex-direction:row;align-items:center;gap:6px;color:#263238"><input type="checkbox" id="mjsReady" ${S.ready?'checked':''}>Only jobs where the previous process has qty</label>
   <label>Blank rows<input id="mjsBlank" type="number" min="0" max="20" value="${S.blank}" style="width:70px"></label>
   <button type="button" id="mjsPrint" class="pri">Print / Save PDF (A4)</button><button type="button" class="secondary" id="mjsCsv">Download Excel (CSV)</button><button type="button" class="secondary" id="mjsRe">${S.busy?'Loading…':'Refresh'}</button></div>
  ${S.err?`<p style="color:#c62828">${esc(S.err)}</p>`:''}
  ${Object.entries(B).map(([p,rows])=>`<h3>${esc(tc(p))} · ${rows.length} jobs · balance ${fmt(rows.reduce((a,r)=>a+num(r.balance),0))}</h3><div class="table-wrap"><table><thead><tr><th>Job card</th><th>Customer</th><th>Item</th><th>Plan date</th><th class="n">Plan qty</th><th class="n">Corrugation qty</th><th>Previous process</th><th class="n">Done</th><th class="n">Balance</th><th></th></tr></thead><tbody>${rows.map(r=>`<tr><td>${esc(r.jc)}</td><td>${esc(r.customer)}</td><td>${esc(r.item)}<small>${esc(r.code)}</small></td><td>${dmy(r.plan_date)}</td><td class="n">${fmt(r.plan)}</td><td class="n"><b>${fmt(r.corr)}</b></td><td>${esc(tc(r.prev_process||'—'))}<small>${r.prev_process?fmt(r.prev_qty)+' done':''}${r.ready?'':' <span class="wait">Waiting</span>'}</small></td><td class="n">${fmt(r.done)}</td><td class="n"><b>${fmt(r.balance)}</b></td><td><button type="button" class="secondary mjsDone" data-wo="${esc(r.wo)}" data-p="${esc(r.process)}" title="Job finished at the qty made: remove it from the sheet">Complete</button></td></tr>`).join('')}</tbody></table></div>`).join('')}
  ${!L.length&&S.rows.length?'<p class="muted">No job matches.</p>':''}
  ${S.closed.length?`<details class="mjsC" style="margin-top:14px"><summary style="cursor:pointer;font-weight:600">Completed jobs (${S.closed.length}) &mdash; marked Complete here in the last 60 days</summary><div class="table-wrap"><table><thead><tr><th>Job card</th><th>Process</th><th>Customer</th><th>Item</th><th class="n">Corrugation qty</th><th class="n">Done</th><th>Completed on</th><th></th></tr></thead><tbody>${S.closed.map(c=>`<tr><td>${esc(c.jc)}</td><td>${esc(tc(c.process))}</td><td>${esc(c.customer)}</td><td>${esc(c.item)}</td><td class="n">${fmt(c.corr)}</td><td class="n">${fmt(c.done)}</td><td>${dmy(String(c.closed_at).slice(0,10))}</td><td><button type="button" class="secondary mjsUndo" data-wo="${esc(c.wo)}" data-p="${esc(c.process)}">Undo</button></td></tr>`).join('')}</tbody></table></div></details>`:''}</div></div>`;
  el.querySelectorAll('[data-g]').forEach(c=>c.onchange=()=>{S.off[c.dataset.g]=!c.checked;draw();});
  const q=el.querySelector('#mjsQ');q.oninput=()=>{S.q=q.value;const p=q.selectionStart;draw();const n=S.root.querySelector('#mjsQ');n.focus();n.setSelectionRange(p,p);};
  el.querySelector('#mjsReady').onchange=e=>{S.ready=e.target.checked;draw();};
  el.querySelector('#mjsBlank').onchange=e=>{S.blank=Math.max(0,Math.min(20,Math.round(num(e.target.value))));};
  el.querySelector('#mjsPrint').onclick=print;el.querySelector('#mjsCsv').onclick=csv;el.querySelector('#mjsRe').onclick=load;
  el.querySelectorAll('.mjsDone').forEach(b=>b.onclick=async()=>{const r=S.rows.find(x=>x.wo===b.dataset.wo&&x.process===b.dataset.p)||{};if(!confirm('Mark job card '+(r.jc||'')+' ('+tc(b.dataset.p)+') as complete?\nDone '+fmt(r.done)+' of '+fmt(r.corr)+'. It will be removed from the Manual Job Sheet.'))return;b.disabled=true;b.textContent='Saving…';try{await rpc('manual_close',{p_wo:b.dataset.wo,p_process:b.dataset.p});await load();}catch(e){alert('Could not complete: '+e.message);b.disabled=false;b.textContent='Complete';}});
  el.querySelectorAll('.mjsUndo').forEach(b=>b.onclick=async()=>{b.disabled=true;try{await rpc('manual_reopen',{p_wo:b.dataset.wo,p_process:b.dataset.p});await load();}catch(e){alert('Could not undo: '+e.message);b.disabled=false;}});}

function sheet(B){const cols=12;let n=0;
  const body=Object.entries(B).map(([p,rows])=>`<tr class="grp"><td colspan="${cols}">${esc(tc(p))} — ${rows.length} jobs</td></tr>`+rows.map(r=>`<tr><td>${++n}</td><td>${esc(r.jc)}</td><td>${esc(r.customer)}</td><td>${esc(r.item)}<br><span class="c">${esc(r.code)}</span></td><td>${dmy(r.plan_date)}</td><td class="n">${fmt(r.plan)}<br><b>${fmt(r.corr)}</b></td><td>${esc(tc(r.prev_process||'—'))}${r.prev_process?'<br><b>'+fmt(r.prev_qty)+'</b>':''}${r.ready?'':' <i>(waiting)</i>'}</td><td class="n">${fmt(r.done)}</td><td class="n"><b>${fmt(r.balance)}</b></td><td></td><td class="box"></td><td></td></tr>`).join('')).join('');
  const blank=Array.from({length:S.blank},()=>`<tr class="bl">${'<td></td>'.repeat(10)}<td class="box"></td><td></td></tr>`).join('');
  return `<section><div class="hd"><div><b>STARISH AUTOPAC PVT LTD</b><h1>Manual Job Sheet</h1></div>
  <table class="info"><tr><td>Date: <b>${today()}</b></td><td>Shift: ________</td></tr><tr><td>Operator: ____________________</td><td>Machine: ____________</td></tr></table></div>
  <table class="t"><thead><tr><th style="width:3%">#</th><th style="width:5%">Job card</th><th style="width:14%">Customer</th><th>Item</th><th style="width:7%">Plan date</th><th style="width:7%">Plan qty /<br>Corrugation qty</th><th style="width:13%">Previous process (qty)</th><th style="width:6%">Done</th><th style="width:6%">Balance</th><th style="width:7%">Time</th><th style="width:9%">Today's qty<br>(today only)</th><th style="width:8%">Remarks</th></tr></thead>
  <tbody>${body}${blank}</tbody></table>
  <div class="ft"><span>Operator sign: ______________</span><span>Supervisor sign: ______________</span><span>Entered in app by: ______________</span></div></section>`;}

function print(){const B=byGroup(shown());if(!Object.keys(B).length){alert('No job to print.');return;}
  const html=`<!doctype html><html><head><meta charset="utf-8"><title>Manual Job Sheet ${today()}</title><style>
  @page{size:A4 landscape;margin:9mm}*{box-sizing:border-box}body{font-family:Arial,Helvetica,sans-serif;color:#000;margin:0}
  section{page-break-after:always}section:last-child{page-break-after:auto}
  .hd{display:flex;justify-content:space-between;align-items:flex-end;margin-bottom:6px}.hd b{font-size:11px}.hd h1{font-size:17px;margin:2px 0 0}
  .info td{font-size:11.5px;padding:2px 10px}
  table.t{width:100%;border-collapse:collapse;table-layout:fixed}.t th,.t td{border:1px solid #000;padding:4px 4px;font-size:10.5px;vertical-align:top;word-wrap:break-word}
  .t th{background:#e8e8e8;font-size:10px;text-align:left}.t td.n{text-align:right}.t .c{color:#444;font-size:9.5px}.t td.box{background:#fff;border:2px solid #000}
  .t tr{page-break-inside:avoid;height:30px}.t tr.grp td{background:#d9d9d9;font-weight:700;font-size:11px;height:auto;padding:3px 5px}.t tr.bl td{height:28px}thead{display:table-header-group}
  .ft{display:flex;justify-content:space-between;margin-top:14px;font-size:11px}
  </style></head><body>${sheet(B)}</body></html>`;
  const w=window.open('','_blank');if(w){w.document.write(html);w.document.close();setTimeout(()=>{w.focus();w.print();},400);return;}
  const f=document.createElement('iframe');f.style.cssText='position:fixed;width:0;height:0;border:0';document.body.appendChild(f);f.contentDocument.write(html);f.contentDocument.close();setTimeout(()=>{f.contentWindow.print();setTimeout(()=>f.remove(),2000);},400);}

function csv(){const q=v=>'"'+String(v??'').replace(/"/g,'""')+'"';const L=[['Process','Job card','Customer','Item code','Item','Plan date','Plan qty','Previous process','Previous process qty','Done','Balance',"Today's qty",'Remarks'].map(q).join(',')];
  shown().forEach(r=>L.push([tc(r.process),r.jc,r.customer,r.code,r.item,dmy(r.plan_date),r.plan,tc(r.prev_process||''),r.prev_qty,r.done,r.balance,'',''].map(q).join(',')));
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+L.join('\n')],{type:'text/csv'}));a.download='manual_job_sheet_'+today()+'.csv';a.click();}

async function load(){S.busy=true;S.err='';draw();try{S.rows=await rpc('manual_pending',{})||[];S.closed=await rpc('manual_closed_list',{}).catch(()=>[])||[];}catch(e){S.err='Could not load: '+e.message;}S.busy=false;draw();}
export function mountManualSheet(el){S.root=el;draw();load();}
