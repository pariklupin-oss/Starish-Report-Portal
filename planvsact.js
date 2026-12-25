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
  if(r.checkSync)return {k:'wait',t:'Check invoice sync',plan,act};
  if(!r.planned)return {k:'un',t:'Not planned',plan,act};
  const today=iso(new Date());if(!act)return r.date>=today?{k:'wait',t:'Waiting',plan,act}:{k:'miss',t:'Not dispatched',plan,act};
  const met=items.reduce((a,i)=>a+Math.min(num(i.plan),num(i.actual)),0),p=plan?met/plan:0;
  return p>=1?{k:'ok',t:'As planned',plan,act,p}:{k:'part',t:'Partly',plan,act,p};}
const vehTxt=a=>(a||[]).map(v=>typeof v==='string'?v:((v.type||'?')+(v.no?' ('+v.no+')':''))).join(', ')||'—';

const plate=v=>{
 const s=String(typeof v==='string'?v:v?.no||v?.vehicle_no||v?.vehicleNo||'').toUpperCase().replace(/[^A-Z0-9]/g,'')
 return /^[A-Z]{2}\d{1,2}[A-Z]{0,3}\d{4}$/.test(s)?s:''
}
function daily(rows,invoices){
 const days=new Map()
 function get(date){
 const key=String(date).slice(0,10)
 if(!days.has(key))days.set(key,{date:key,planned:false,slots:new Set(),p:new Set(),a:new Set(),missing:0,blank:0,plan:0,actual:0,met:0,invoice:false,unpl:0})
 return days.get(key)
 }
 for(const r of rows){
 const d=get(r.date)
 if(r.planned){
 if(!r.plan_veh?.length)d.missing++
 d.planned=true
 for(const v of r.plan_veh||[]){const n=plate(v);if(n)d.p.add(n);else {d.missing++;if(/^V\d+$/.test(v?.type))d.slots.add(v.type)}}
 }
 for(const i of r.items||[]){
 const p=r.planned?Math.max(0,num(i.plan)):0,a=Math.max(0,num(i.actual))
 d.plan+=p;d.actual+=a;d.met+=Math.min(p,a);if(!p)d.unpl+=a
 }
 for(const v of r.act_veh||[]){const n=plate(v);if(n)d.a.add(n);else d.blank++}
 }
 for(const r of invoices||[]){
 const d=get(r.date)
 if(!d.invoice){d.sqlQty=d.actual;d.a.clear();d.blank=0;d.actual=0;d.invoice=true}
 const n=plate(r.no);if(n)d.a.add(n);else d.blank++
 d.actual+=Number(String(r.qty??0).replace(/,/g,''))||0
 }
 return [...days.values()].sort((a,b)=>a.date.localeCompare(b.date)).map(d=>{
 const matched=[...d.p].filter(x=>d.a.has(x))
 const absent=[...d.p].filter(x=>!d.a.has(x))
 const extra=[...d.a].filter(x=>!d.p.has(x))
 const pending=d.missing||Number(d.planned&&!d.p.size)
 const missingActual=d.blank||Number(d.actual>0&&!d.a.size)
 return {...d,matched,absent,extra,pending,missingActual,valid:d.planned&&(!d.invoice||d.sqlQty===d.actual)}
 })
}
function kpis(rows){
 if(S.busy||S.err)return ''
 const days=daily(rows,S.invoices)
 if(!days.length)return '<p>'+esc(S.warn||'No shared plan or invoice records returned.')+'</p>'
 const sum=fn=>days.reduce((n,d)=>n+fn(d),0)
 const plan=sum(d=>d.plan),met=sum(d=>d.met),actual=sum(d=>d.actual)
 const valid=plan>0&&days.every(d=>!d.planned||d.valid)
 const k=(v,l)=>'<div class="kpi"><b>'+v+'</b><small>'+l+'</small></div>'
 const has=days.some(d=>d.planned)
 const pv=sum(d=>d.p.size+d.slots.size),pending=sum(d=>d.pending),blank=sum(d=>d.missingActual)
 const list=a=>a.length?a.map(esc).join(', '):'—'
 return '<div class="kpis">'+[
 k(has?pv+(pending?' + ?':''):'—','Planned vehicles'),
 k(sum(d=>d.a.size)+(blank?' + ?':''),'Actual vehicles'),
 k(has&&!pending?sum(d=>d.matched.length):'—','Matched vehicles'),
 k(has&&!blank&&!pending?sum(d=>d.absent.length):'—','Planned, not dispatched'),
 k(has&&!pending&&!blank?sum(d=>d.planned?d.extra.length:0):'—','Unplanned vehicles'),
 k(has?fmt(plan):'—','Planned qty'),k(fmt(actual),'Actual invoice qty'),
 k(valid?fmt(plan-met):'—','Pending item qty'),
 k(valid?(100*met/plan).toFixed(1)+'%':'—','Dispatch achievement'),
 k(valid?fmt(sum(d=>d.planned?d.unpl:0)):'—','Qty outside plan'),
 k(valid?rows.filter(r=>r.planned&&status(r).k==='ok').length+' / '+rows.filter(r=>r.planned).length:'—','Customer plans met')
 ].join('')+'</div><p class="muted">One registration per day, plus numbered groups awaiting registration. Repeat trips count once. ? = missing or incomplete number. Achievement counts only matching item quantities up to plan. Days without a saved plan are excluded from comparisons.</p>'+
 (S.warn?'<p class="tag wait">'+esc(S.warn)+'</p>':'')+
 '<div class="table-wrap"><table><thead><tr><th>Date</th><th>Plan / Actual vehicles</th><th>Matched</th><th>Planned only</th><th>Actual only</th><th>Plan / Invoice qty</th><th>Pending qty</th><th>Achievement</th></tr></thead><tbody>'+
 days.map(d=>'<tr><td>'+esc(dmy(d.date))+'</td><td>'+(d.planned?d.p.size+d.slots.size+(d.pending?' + ?':''):'No plan')+' / '+d.a.size+(d.missingActual?' + ?':'')+'</td><td>'+list(d.matched)+'</td><td>'+list(d.absent)+'</td><td>'+(d.pending?'Awaiting registrations':list(d.extra))+'</td><td>'+(d.planned?fmt(d.plan):'—')+' / '+fmt(d.actual)+'</td><td>'+(d.valid?fmt(d.plan-d.met):d.planned?'Check invoice sync':'—')+'</td><td>'+(d.valid&&d.plan?(100*d.met/d.plan).toFixed(1)+'%':'—')+'</td></tr>').join('')+
 '</tbody></table></div><p class="muted">Vehicle numbers are provisional where ? appears. Click a customer below for item-wise pending qty.</p>'
}
function draw(){const el=S.root;if(!el)return;
  const rows=S.rows.filter(r=>S.f==='all'||status(r).k===S.f||(S.f==='gap'&&['part','miss'].includes(status(r).k)));
  const chip=(v,l)=>`<button type="button" data-f="${v}" class="${S.f===v?'on':''}">${l}</button>`;
  el.innerHTML=CSS+`<div class="pva"><div class="card"><h2>Dispatch Plan vs Actual</h2>
  <p class="muted">SQL daily plan · Includes items awaiting vehicles. Actual = same-day invoices. Loading sheets are shown separately.</p>
  <div class="bar"><label>From<input type="date" id="pvaFrom" value="${S.from}"></label><label>To<input type="date" id="pvaTo" value="${S.to}"></label>
  <button type="button" id="pvaGo">${S.busy?'Loading…':'Show'}</button><button type="button" class="secondary" id="pvaCsv">Download CSV</button>
  <a class="secondary" href="../Loading-Timestamp/#plan" target="_blank" rel="noopener" style="padding:6px 10px;border:1px solid #cfd8dc;border-radius:8px;text-decoration:none">Open Dispatch Planning ↗</a></div>
  ${S.err?`<p class="miss tag">${esc(S.err)}</p>`:''}
  ${kpis(S.rows)}
  <div class="chips bar">${chip('all','All')}${chip('gap','Gaps')}${chip('ok','As planned')}${chip('part','Partly')}${chip('miss','Not dispatched')}${chip('un','Not planned')}${chip('wait','Waiting')}</div>
  ${vehHtml()}<div class="table-wrap"><table><thead><tr><th>Date</th><th>Customer</th><th>Status</th><th class="n">Plan qty</th><th class="n">Invoiced qty</th><th>Invoice no.</th><th>Planned vehicles</th><th>Actual vehicles</th><th>Loading</th></tr></thead><tbody>
  ${rows.map((r,ix)=>{const s=status(r),key=r.date+'|'+r.customer,op=S.open[key];
    const sh=(r.sheets||[]).map(x=>`${esc(x.vehicle_no||'—')} · ${esc(x.status||'')}${x.weighment?' · '+fmt(x.weighment)+' kg':''}`).join('<br>')||'—';
    return `<tr><td>${dmy(r.date)}</td><td><a href="#" data-k="${esc(key)}">${op?'▾':'▸'} ${esc(r.customer)}</a></td><td><span class="tag ${s.k}">${s.t}${s.p!=null&&s.k!=='ok'?' '+Math.round(s.p*100)+'%':''}</span></td><td class="n">${fmt(s.plan)}</td><td class="n">${fmt(s.act)}</td><td>${(r.inv||[]).map(esc).join('<br>')||'—'}</td><td>${esc(vehTxt(r.plan_veh))}</td><td>${esc(vehTxt(r.act_veh))}</td><td>${sh}</td></tr>`+
    (op?(r.items||[]).map(i=>{const d=num(i.actual)-num(i.plan);return `<tr class="sub"><td></td><td colspan="2">${esc(i.name||i.code)} <span class="muted">${esc(i.code)}</span></td><td class="n">${i.plan==null?'—':fmt(i.plan)}</td><td class="n">${i.actual==null?'—':fmt(i.actual)}</td><td class="muted">${(i.inv||[]).map(esc).join(', ')||'—'}</td><td colspan="3" class="${d<0?'miss':d>0?'un':'ok'} tag" style="display:table-cell">${i.plan==null?'Not in plan':d<0?'Pending '+fmt(-d):d===0?'OK':'Extra '+fmt(d)}</td></tr>`;}).join(''):'');}).join('')}
  </tbody></table>${rows.length?'':`<p class="empty">${S.busy?'Loading…':'No SQL item comparisons found for these dates.'}</p>`}</div></div></div>`;
  el.querySelector('#pvaGo').onclick=()=>{S.from=el.querySelector('#pvaFrom').value;S.to=el.querySelector('#pvaTo').value;load();};
  el.querySelector('#pvaCsv').onclick=csv;
  el.querySelectorAll('[data-f]').forEach(b=>b.onclick=()=>{S.f=b.dataset.f;draw();});
  el.querySelectorAll('[data-vk]').forEach(a=>a.onclick=e=>{e.preventDefault();S.vopen=S.vopen||{};S.vopen[a.dataset.vk]=!S.vopen[a.dataset.vk];draw();});
  el.querySelectorAll('[data-k]').forEach(a=>a.onclick=e=>{e.preventDefault();S.open[a.dataset.k]=!S.open[a.dataset.k];draw();});}

function csv(){const q=v=>'"'+String(v??'').replace(/"/g,'""')+'"';const L=[['Date','Customer','Status','Item code','Item','Plan qty','Invoiced qty','Invoice no.','Difference','Pending qty','Planned vehicles','Actual vehicles'].map(q).join(',')];
  S.rows.forEach(r=>{const s=status(r);(r.items&&r.items.length?r.items:[{}]).forEach(i=>L.push([dmy(r.date),r.customer,s.t,i.code,i.name,i.plan,i.actual,(i.inv||[]).join(' / '),(i.plan!=null||i.actual!=null)?num(i.actual)-num(i.plan):'',Math.max(0,num(i.plan)-num(i.actual)),vehTxt(r.plan_veh),vehTxt(r.act_veh)].map(q).join(',')));});
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['﻿'+L.join('\n')],{type:'text/csv'}));a.download=`dispatch_plan_vs_actual_${S.from}_${S.to}.csv`;a.click();}

let serial=0
function mergePlan(rows,date,raw){
 const norm=v=>String(v??'').trim().toUpperCase()
 const dayRows=rows.filter(r=>r.date===date)
 for(const r of dayRows){
 r.planned=false;r.plan_veh=[]
 r.items=(r.items||[]).filter(i=>num(i.actual)).map(i=>({...i,plan:0}))
 }
 for(const [customer,g] of Object.entries(raw||{})){
 if(!g?.items)throw Error('Unexpected saved data')
 const codes=Object.keys(g.items).filter(k=>num(g.items[k])>0)
 if(!codes.length)continue
 let r=dayRows.find(x=>!x.planned&&norm(x.customer)===norm(customer))
 if(!r){r={date,customer,items:[]};rows.push(r)}
 r.planned=true
 const groups=new Map()
 let pending=false
 for(const code of codes){
 const meta=g.meta?.[code],qty=num(g.items[code])
 let item=r.items.find(i=>norm(i.code)===norm(code))
 if(!item){item={code,name:meta?.name||code,actual:0};r.items.push(item)}
 item.plan=num(item.plan)+qty
 if(!meta?.parts?.length){pending=true;continue}
 meta.parts.forEach(([v],j)=>groups.set(v,meta.vehicleNumbers?.[j]||groups.get(v)||''))
 }
 r.plan_veh=[...groups].map(([v,no])=>({type:'V'+v,no}))
 if(!groups.size&&g.trucks?.length)r.plan_veh=g.trucks.map(t=>({type:t.group||t.vehicle,no:t.vehicle_no||t.no}))
 else if(pending)r.plan_veh.push({type:'Unassigned',no:''})
 }
}
function vehHtml(){
 const V=S.veh;if(V===null)return '<p class="muted">Vehicle-wise report unavailable.</p>';if(!V||!V.length)return ''
 const op=S.vopen||{},c=t=>V.filter(v=>v.status===t).length,cls={Gone:'ok','Not gone':'miss','Unplanned vehicle':'un'}
 const rows=V.map(v=>{const key=v.date+'|'+v.veh,o=op[key],p=num(v.plan),a=num(v.actual)
  return `<tr><td>${dmy(v.date)}</td><td><a href="#" data-vk="${esc(key)}">${o?'▾':'▸'} ${esc(v.veh)}</a>${v.groups?' <span class="muted">'+esc(v.groups)+'</span>':''}</td><td><span class="tag ${cls[v.status]||''}">${esc(v.status)}</span></td><td class="n">${v.plan==null?'—':fmt(p)}</td><td class="n">${v.actual==null?'—':fmt(a)}</td><td class="n">${v.plan==null?'—':Math.max(0,p-a)?fmt(Math.max(0,p-a)):'0'}</td><td>${(v.invoices||[]).map(esc).join('<br>')||'—'}</td></tr>`+
  (o?(v.items||[]).map(i=>{const d=num(i.actual)-num(i.plan);return `<tr class="sub"><td></td><td colspan="2">${esc(i.customer||'')}<br><b>${esc(i.name||i.code)}</b> <span class="muted">${esc(i.code||'')}</span></td><td class="n">${i.plan==null?'—':fmt(i.plan)}</td><td class="n">${i.actual==null?'—':fmt(i.actual)}</td><td class="n ${d<0?'miss':d>0?'un':'ok'}">${i.plan==null?'Not in plan':d<0?'Pending '+fmt(-d):d===0?'OK':'Extra '+fmt(d)}</td><td class="muted">${(i.inv||[]).map(esc).join(', ')||'—'}</td></tr>`}).join(''):'')}).join('')
 return `<h3 style="margin:18px 0 6px">Vehicle-wise</h3><p class="muted">Planned ${c('Gone')+c('Not gone')} · Gone ${c('Gone')} · Not gone ${c('Not gone')} · Unplanned vehicles ${c('Unplanned vehicle')}. Click a vehicle for customer, item and qty. Date = dispatch day (plan saved the evening before, 5–6 pm). V.V.G and freight lines excluded.</p>
 <div class="table-wrap"><table><thead><tr><th>Date</th><th>Vehicle</th><th>Status</th><th class="n">Plan qty</th><th class="n">Invoiced qty</th><th class="n">Pending qty</th><th>Invoice no.</th></tr></thead><tbody>${rows}</tbody></table></div><h3 style="margin:18px 0 6px">Customer-wise</h3>`
}
async function load(){
 const id=++serial,from=S.from,to=S.to
 S.busy=true;S.err='';S.rows=[];S.invoices=[];S.warn='';draw()
 try{
 if(!from||!to||from>to)throw Error('Check report dates.')
 const [report,inv,_veh]=await Promise.allSettled([rpc('dsp_plan_vs_actual',{p_from:from,p_to:to}),rpc('dsp_vehicle_pva',{p_from:from,p_to:to}).then(v=>{if(id===serial)S.veh=Array.isArray(v)?v:[]}).catch(()=>{if(id===serial)S.veh=null}),S.invoiceReader?S.invoiceReader(from,to):Promise.resolve([])])
 if(id!==serial)return
 if(report.status==='rejected')throw report.reason
 const rows=report.value||[]
 const dates=[]
 for(let t=Date.parse(from);t<=Date.parse(to);t+=86400000)dates.push(new Date(t).toISOString().slice(0,10))
 let warning=''
 for(let i=0;i<dates.length;i+=4){
 if(id!==serial)return
 await Promise.all(dates.slice(i,i+4).map(async date=>{
 try{
 const raw=await rpc('dsp_dayplan_get',{p_date:date})
 mergePlan(rows,date,raw)
 }catch(e){throw Error('SQL plan unavailable for '+date+' · '+e.message)}

 }))
 }
 if(id!==serial)return
 S.rows=rows;S.invoices=inv.value||[];S.warn=inv.status==='rejected'?'Daily Dispatch unavailable. Showing SQL invoice records only.':warning
 const inconsistent=new Set(daily(rows,S.invoices).filter(d=>d.planned&&!d.valid).map(d=>d.date));for(const r of rows)r.checkSync=inconsistent.has(r.date)
 }catch(e){if(id===serial)S.err=e.message}
 if(id===serial){S.busy=false;draw()}
}
export function mountPlanVsActual(el,invoiceReader){S.invoiceReader=invoiceReader;S.root=el;if(!S.to){const t=new Date();S.to=iso(t);S.from=iso(new Date(t.getTime()-6*864e5));}draw();load();}
