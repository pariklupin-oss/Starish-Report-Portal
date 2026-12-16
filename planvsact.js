/* Dispatch Plan vs Actual (16-12-2026): the day plan made in the Vehicle Planner (dsp_dayplan)
   compared with invoices (pv3_dispatch_line, same date) and loading sheets (dsp_sheet). Read-only. */
const URL_='https://axgyeppfrcmhwrpxztvv.supabase.co/rest/v1/rpc/',KEY_='sb_publishable_fVX7S1YB3Zank8FTUmlpXg_v0nkwLCT';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>Number(v)||0,fmt=v=>Math.round(num(v)).toLocaleString('en-IN');
const dmy=s=>s?String(s).slice(0,10).split('-').reverse().join('-'):'—';
const iso=d=>new Date(d.getTime()-d.getTimezoneOffset()*6e4).toISOString().slice(0,10);
async function rpc(fn,body){const r=await fetch(URL_+fn,{method:'POST',headers:{apikey:KEY_,Authorization:'Bearer '+KEY_,'Content-Type':'application/json'},body:JSON.stringify(body||{})});const t=await r.text();let j=null;try{j=t?JSON.parse(t):null}catch{}if(!r.ok)throw Error((j&&(j.message||j.hint))||('Server error '+r.status));return j;}

const S={root:null,rows:[],from:'',to:'',busy:false,err:'',f:'all',open:{}};
const CSS=`<style>
.pva .bar{display:flex;flex-wrap:wrap;gap:8px;align-items:end;margin-bottom:10px}
.pva .bar label{display:flex;flex-direction:column;font-size:12px;color:#607d8b}
.pva .kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin-bottom:10px}
.pva .kpi{background:#fff;border:1px solid #e0e6ea;border-radius:12px;padding:10px}
.pva .kpi b{display:block;font-size:20px}.pva .kpi small{color:#607d8b}
.pva table{width:100%;border-collapse:collapse;font-size:13px}
.pva th,.pva td{padding:6px 8px;border-bottom:1px solid #eceff1;text-align:left;vertical-align:top}
.pva td.n,.pva th.n{text-align:right}
.pva .tag{display:inline-block;padding:1px 7px;border-radius:9px;font-size:11.5px;font-weight:600}
.pva .ok{background:#e8f5e9;color:#2e7d32}.pva .part{background:#fff8e1;color:#b26a00}.pva .miss{background:#ffebee;color:#c62828}.pva .un{background:#e3f2fd;color:#1565c0}.pva .wait{background:#eceff1;color:#455a64}
.pva tr.sub td{background:#fafbfc;font-size:12.5px}
.pva .chips button{border-radius:16px;padding:4px 10px}.pva .chips button.on{background:#1565c0;color:#fff}
.pva .muted{color:#78909c;font-size:12px}
</style>`;

function status(r){const items=r.items||[],plan=items.reduce((a,i)=>a+num(i.plan),0),act=items.reduce((a,i)=>a+num(i.actual),0);
  if(!r.planned)return {k:'un',t:'Not planned',plan,act};
  const today=iso(new Date());if(!act)return r.date>=today?{k:'wait',t:'Waiting',plan,act}:{k:'miss',t:'Not dispatched',plan,act};
  const met=items.reduce((a,i)=>a+Math.min(num(i.plan),num(i.actual)),0),p=plan?met/plan:0;
  return p>=0.95?{k:'ok',t:'As planned',plan,act,p}:{k:'part',t:'Partly',plan,act,p};}
const vehTxt=a=>(a||[]).map(v=>typeof v==='string'?v:((v.type||'?')+(v.no?' ('+v.no+')':''))).join(', ')||'—';

function kpis(rows){const pl=rows.filter(r=>r.planned);let plan=0,met=0,act=0,unpl=0,pv=0,av=0;
  rows.forEach(r=>{(r.items||[]).forEach(i=>{if(r.planned){plan+=num(i.plan);met+=Math.min(num(i.plan),num(i.actual));if(!num(i.plan))unpl+=num(i.actual);}else unpl+=num(i.actual);act+=num(i.actual);});
    if(r.planned)pv+=(r.plan_veh||[]).length;av+=(r.act_veh||[]).length;});
  const ok=pl.filter(r=>status(r).k==='ok').length;
  const k=(v,l)=>`<div class="kpi"><b>${v}</b><small>${l}</small></div>`;
  return `<div class="kpis">${k(pl.length,'Customer plans')}${k(plan?Math.round(met/plan*100)+'%':'—','Plan qty dispatched')}${k(pl.length?ok+' / '+pl.length:'—','Plans met fully')}${k(pv+' / '+av,'Vehicles planned / used')}${k(fmt(plan),'Planned qty')}${k(fmt(act),'Invoiced qty')}${k(fmt(unpl),'Qty sent without plan')}</div>`;}

function draw(){const el=S.root;if(!el)return;
  const rows=S.rows.filter(r=>S.f==='all'||status(r).k===S.f||(S.f==='gap'&&['part','miss'].includes(status(r).k)));
  const chip=(v,l)=>`<button type="button" data-f="${v}" class="${S.f===v?'on':''}">${l}</button>`;
  el.innerHTML=CSS+`<div class="pva"><div class="card"><h2>Dispatch Plan vs Actual</h2>
  <p class="muted">Plan = day plan made in the Vehicle Planner (Loading app → Planning). Actual = invoices of the same date. Loading = loading sheets saved in the planner.</p>
  <div class="bar"><label>From<input type="date" id="pvaFrom" value="${S.from}"></label><label>To<input type="date" id="pvaTo" value="${S.to}"></label>
  <button type="button" id="pvaGo">${S.busy?'Loading…':'Show'}</button><button type="button" class="secondary" id="pvaCsv">Download CSV</button>
  <a class="secondary" href="vehicle.html" target="_blank" rel="noopener" style="padding:6px 10px;border:1px solid #cfd8dc;border-radius:8px;text-decoration:none">Open Vehicle Planner ↗</a></div>
  ${S.err?`<p class="miss tag">${esc(S.err)}</p>`:''}
  ${kpis(S.rows)}
  <div class="chips bar">${chip('all','All')}${chip('gap','Gaps')}${chip('ok','As planned')}${chip('part','Partly')}${chip('miss','Not dispatched')}${chip('un','Not planned')}${chip('wait','Waiting')}</div>
  <div class="table-wrap"><table><thead><tr><th>Date</th><th>Customer</th><th>Status</th><th class="n">Plan qty</th><th class="n">Invoiced qty</th><th>Planned vehicles</th><th>Actual vehicles</th><th>Loading</th></tr></thead><tbody>
  ${rows.map((r,ix)=>{const s=status(r),key=r.date+'|'+r.customer,op=S.open[key];
    const sh=(r.sheets||[]).map(x=>`${esc(x.vehicle_no||'—')} · ${esc(x.status||'')}${x.weighment?' · '+fmt(x.weighment)+' kg':''}`).join('<br>')||'—';
    return `<tr><td>${dmy(r.date)}</td><td><a href="#" data-k="${esc(key)}">${op?'▾':'▸'} ${esc(r.customer)}</a></td><td><span class="tag ${s.k}">${s.t}${s.p!=null&&s.k!=='ok'?' '+Math.round(s.p*100)+'%':''}</span></td><td class="n">${fmt(s.plan)}</td><td class="n">${fmt(s.act)}</td><td>${esc(vehTxt(r.plan_veh))}</td><td>${esc(vehTxt(r.act_veh))}</td><td>${sh}</td></tr>`+
    (op?(r.items||[]).map(i=>{const d=num(i.actual)-num(i.plan);return `<tr class="sub"><td></td><td colspan="2">${esc(i.name||i.code)} <span class="muted">${esc(i.code)}</span></td><td class="n">${i.plan==null?'—':fmt(i.plan)}</td><td class="n">${i.actual==null?'—':fmt(i.actual)}</td><td colspan="3" class="${d<0?'miss':d>0?'un':'ok'} tag" style="display:table-cell">${i.plan==null?'Not in plan':i.actual==null?'Not invoiced':d===0?'OK':(d>0?'+':'')+fmt(d)}</td></tr>`;}).join(''):'');}).join('')}
  </tbody></table>${rows.length?'':`<p class="empty">${S.busy?'Loading…':'No plans in this date range yet. Plans appear here once the Dispatch Manager makes a day plan in the Vehicle Planner.'}</p>`}</div></div></div>`;
  el.querySelector('#pvaGo').onclick=()=>{S.from=el.querySelector('#pvaFrom').value;S.to=el.querySelector('#pvaTo').value;load();};
  el.querySelector('#pvaCsv').onclick=csv;
  el.querySelectorAll('[data-f]').forEach(b=>b.onclick=()=>{S.f=b.dataset.f;draw();});
  el.querySelectorAll('[data-k]').forEach(a=>a.onclick=e=>{e.preventDefault();S.open[a.dataset.k]=!S.open[a.dataset.k];draw();});}

function csv(){const q=v=>'"'+String(v??'').replace(/"/g,'""')+'"';const L=[['Date','Customer','Status','Item code','Item','Plan qty','Invoiced qty','Difference','Planned vehicles','Actual vehicles'].map(q).join(',')];
  S.rows.forEach(r=>{const s=status(r);(r.items&&r.items.length?r.items:[{}]).forEach(i=>L.push([dmy(r.date),r.customer,s.t,i.code,i.name,i.plan,i.actual,(i.plan!=null||i.actual!=null)?num(i.actual)-num(i.plan):'',vehTxt(r.plan_veh),vehTxt(r.act_veh)].map(q).join(',')));});
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['﻿'+L.join('\n')],{type:'text/csv'}));a.download=`dispatch_plan_vs_actual_${S.from}_${S.to}.csv`;a.click();}

async function load(){S.busy=true;S.err='';draw();try{S.rows=await rpc('dsp_plan_vs_actual',{p_from:S.from,p_to:S.to})||[];}catch(e){S.err=e.message;S.rows=[];}S.busy=false;draw();}

export function mountPlanVsActual(el){S.root=el;if(!S.to){const t=new Date();S.to=iso(t);S.from=iso(new Date(t.getTime()-6*864e5));}draw();load();}
