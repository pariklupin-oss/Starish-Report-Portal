/* Production Plan vs Actual (27-12-2026): the daily PRD Planning sheet (Corrugation) against the Corrugation entries of Production V3.
   Day wise, week wise (Mon-Sun) and month wise. The plan is filled from a photo of the sheet (plan-photo.js), checked by the person and saved.
   Production day = 08:00 to 08:00 next day. Done = 95% or more of the plan qty (or of the ERP qty when that is lower).
   Boardline mtrs and tonnage (31-12-2026) = the shift totals of the Boardline report, all jobs of the day. A day with a shift report missing uses the job entries x BOM weight, shown with *. */
import {readPlanPhoto,checkRow} from './plan-photo.js?v=2';
const URL_='https://axgyeppfrcmhwrpxztvv.supabase.co/rest/v1/rpc/',KEY_='sb_publishable_fVX7S1YB3Zank8FTUmlpXg_v0nkwLCT',CODE='jobstat.code',START='2026-12-01';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const n=v=>{const x=Number(String(v??'').replace(/,/g,''));return Number.isFinite(x)?x:0;},f0=v=>Math.round(n(v)).toLocaleString('en-IN'),pct=(a,b)=>b?Math.round(a/b*100)+'%':'–';
const dmy=s=>s?s.slice(0,10).split('-').reverse().join('-'):'',DAYS=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'],MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const wday=s=>new Date(s+'T00:00:00Z').getUTCDay(),addDay=(s,k)=>{const d=new Date(s+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+k);return d.toISOString().slice(0,10);};
const today=()=>new Date(Date.now()+5.5*3600e3).toISOString().slice(0,10),prodDay=()=>new Date(Date.now()-2.5*3600e3).toISOString().slice(0,10); // 08:00 IST
const weekOf=d=>addDay(d,-((wday(d)+6)%7)),dm=d=>Number(d.slice(8))+' '+MON[Number(d.slice(5,7))-1];
const lsGet=k=>{try{return localStorage.getItem(k)}catch{return null}},lsSet=(k,v)=>{try{localStorage.setItem(k,v)}catch{}};
async function rpc(fn,body){const r=await fetch(URL_+fn,{method:'POST',headers:{apikey:KEY_,Authorization:'Bearer '+KEY_,'Content-Type':'application/json'},body:JSON.stringify(body||{})});const t=await r.text();let j=null;try{j=t?JSON.parse(t):null}catch{}if(!r.ok)throw Error((j&&(j.message||j.hint))||('Server error '+r.status));return j;}

const S={root:null,admin:false,view:'day',from:'',to:'',busy:false,err:'',days:[],open:'',msg:'',edit:null};

// Cut length from the box size in the item name when ERP has none: 2 x (L + W) + 35 mm.
export function boxCut(name){const m=String(name||'').match(/(\d+(?:\.\d+)?)\s*[xX*]\s*(\d+(?:\.\d+)?)\s*[xX*]\s*\d+(?:\.\d+)?\s*-?\s*(mm|cm|inch)/i);if(!m||/board|plate/i.test(name))return 0;const k={mm:1,cm:10,inch:25.4}[m[3].toLowerCase()];return Math.round((Number(m[1])+Number(m[2]))*2*k+35);}
// Work out every day of the period from {plan,runs,stops}.
export function compute(data,from,to,now){
 const byWo={};for(const r of data.runs)(byWo[r.wo]=byWo[r.wo]||[]).push(r);
 const P={};for(const p of data.plan)(P[p.plan_date]=P[p.plan_date]||[]).push(p);
 const out=[];
 for(let d=from;d<=to;d=addDay(d,1)){const plan=P[d]||[],ran=data.runs.filter(r=>r.day===d),st=data.stops.filter(s=>s.day===d),x={d,has:plan.length>0,jobs:[],extra:[],running:d>=now};
  for(const p of plan){const all=byWo[p.wo]||[],on=all.filter(r=>r.day===d),k=n(p.factor)||1,box=n(p.box),erp=n(p.erp)||box,j={...p,qty:0,am:0,status:'',note:''};
   if(on.length){j.qty=on.reduce((a,r)=>a+n(r.qty),0)*k;const cuts=k!==1||!n(p.ups)?on.reduce((a,r)=>a+n(r.inp),0):on.reduce((a,r)=>a+n(r.qty)+n(r.rej),0)/n(p.ups);j.am=cuts*n(p.cl)/1000;j.kg=on.reduce((a,r)=>a+n(r.qty)*n(r.kg),0);j.st=on[0].st;j.en=on[on.length-1].en;
    const before=all.filter(r=>r.day<d).reduce((a,r)=>a+n(r.qty),0)*k;
    j.status=j.qty+before>=.95*Math.min(box,erp)?'Done':'Short';if(j.status==='Short')j.note='Balance '+f0(box-j.qty-before);else if(j.qty>1.1*Math.max(box,erp))j.note='Excess '+f0(j.qty-Math.max(box,erp));
    if(erp!==box)j.note+=(j.note?' · ':'')+'ERP qty '+f0(erp);}
   else{const late=all.find(r=>r.day>d),early=[...all].reverse().find(r=>r.day<d);
    if(late){j.status='Late';j.note='Ran on '+DAYS[wday(late.day)]+' '+dm(late.day);}else if(early){j.status='Ran before';j.note='Already run on '+dm(early.day);}
    else if(!p.wo){j.status='No job card';j.note='JC not found in ERP';}else if(x.running){j.status='Waiting';}else{j.status='Pending';j.note=p.closed?'Closed in ERP':'Not run yet';}}
   x.jobs.push(j);}
  const inPlan=new Set(plan.map(p=>p.wo));
  x.extra=ran.filter(r=>!inPlan.has(r.wo)).map(r=>{const cl=n(r.cl)||boxCut(r.item);return {...r,est:r.est||!n(r.cl),am:n(r.inp)*cl/1000,wt:n(r.qty)*n(r.kg)};});
  const J=x.jobs,L=J.filter(j=>j.loading),onDay=j=>j.status==='Done'||j.status==='Short';
  const bd=st.flatMap(s=>s.bd||[]),space=bd.filter(b=>/space|pallet/i.test(b.r||''));
  Object.assign(x,{planned:J.length,run:J.filter(onDay).length,short:J.filter(j=>j.status==='Short').length,not:J.filter(j=>!onDay(j)).length,load:L.length,loadRun:L.filter(onDay).length,pm:J.reduce((a,j)=>a+n(j.mtrs),0),am:J.reduce((a,j)=>a+j.am,0),ex:x.extra.length,exm:x.extra.reduce((a,r)=>a+r.am,0),
   stop:st.reduce((a,s)=>a+n(s.min),0),space:space.reduce((a,b)=>a+n(b.m),0),why:[...new Set(bd.map(b=>String(b.r||'').trim()).filter(Boolean))].join(', '),ranAny:ran.length});
  const rep=st.filter(s=>n(s.ton)>0),rk=rep.reduce((a,s)=>a+n(s.ton),0),ek=ran.reduce((a,r)=>a+n(r.qty)*n(r.kg),0);
  x.be=ran.length>0&&(!rep.length||(new Set(rep.map(s=>s.shift)).size<2&&ek>1.15*rk));x.bk=x.be?ek:rk;x.bm=x.be?(x.am+x.exm):rep.reduce((a,s)=>a+n(s.meter),0);
  if(x.be&&!x.running)x.why+=(x.why?' · ':'')+(rep.length?'Boardline report of one shift missing':'Boardline report missing')+', tonnage from job entries';
  out.push(x);}
 return out;}
// Note for * : which days have a Boardline shift report missing.
export const estNote=L=>{const d=L.filter(x=>x.be&&!x.running&&(x.has||x.ranAny)).map(x=>dmy(x.d));return d.length?'* Boardline report is missing for '+d.join(', ')+'. For '+(d.length>1?'these days':'this day')+' mtrs and tonnage come from job entries and BOM weight. Fill the missing report and the * goes away.':'';};
// Totals use finished days that have a plan; other days are counted as "no plan" / "running".
export function total(list){const g=list.filter(x=>x.has&&!x.running),t={days:g.length,noPlan:list.filter(x=>!x.has&&x.ranAny&&!x.running).length};
 for(const k of ['planned','run','short','not','load','loadRun','pm','am','ex','exm','bm','bk','stop','space'])t[k]=g.reduce((a,x)=>a+x[k],0);t.be=g.some(x=>x.be);return t;}
export function groups(days,key){const g=new Map();for(const x of days){const k=key(x.d);if(!g.has(k))g.set(k,[]);g.get(k).push(x);}return [...g].map(([k,l])=>({k,l,...total(l)})).filter(x=>x.days||x.noPlan);}
// Latest position of every planned job that has never run or is still short.
export function followUp(days){const m=new Map();for(const x of days)if(!x.running)for(const j of x.jobs){if(!['Pending','Short','No job card'].includes(j.status)||j.closed)continue;const o=m.get(j.wo||j.jc);m.set(j.wo||j.jc,{...j,d:x.d,first:o?o.first:x.d,times:(o?o.times:0)+1});}
 for(const x of days)for(const j of x.jobs)if(j.status==='Done'||j.status==='Waiting')m.delete(j.wo||j.jc);return [...m.values()].sort((a,b)=>Number(b.loading)-Number(a.loading)||a.first.localeCompare(b.first));}

const col=(a,b)=>!b?'':a/b>=.85?'g':a/b>=.7?'o':'r';
const HEAD=['Jobs planned','Ran same day','Not run','Plan followed','Extra jobs','Loading planned','Loading done','Plan mtrs','Actual mtrs','Mtrs %','Boardline mtrs (all jobs)','Boardline tonnage kg','Stop min'];
const cells=x=>[x.planned,x.run,x.not,pct(x.run,x.planned),x.ex,x.load,x.loadRun,f0(x.pm),f0(x.am),pct(x.am,x.pm),f0(x.bm)+(x.be?'*':''),f0(x.bk)+(x.be?'*':''),f0(x.stop)];
const tds=x=>{const c=cells(x);return c.map((v,i)=>`<td class="n ${i===3?col(x.run,x.planned):i===6?(x.load&&x.loadRun<x.load?'r':''):i===9?col(x.am,x.pm):''}">${v}</td>`).join('');};
const TAG={Done:'g',Short:'o',Late:'o',Pending:'r','No job card':'r','Ran before':'b',Waiting:'b'};
function rowsFor(){const wk=S.view==='week';return groups(S.days,wk?weekOf:d=>d.slice(0,7)).map(g=>({...g,label:wk?`${dm(g.k)} – ${dm(addDay(g.k,6))}`:MON[Number(g.k.slice(5))-1]+' '+g.k.slice(0,4)})).reverse();}

function chart(){const R=(S.view==='day'?S.days.filter(x=>x.has&&!x.running).map(x=>({...x,label:dm(x.d)})):[...rowsFor()].reverse().filter(x=>x.days)).slice(-31);if(!R.length)return '';
 const H=190,L=40,step=Math.max(34,Math.min(110,900/R.length)),w=L+R.length*step+10,y=v=>12+130*(1-v),b=Math.min(20,step*.34);
 let s='';for(const v of [0,.25,.5,.75,1])s+=`<line x1="${L}" x2="${w}" y1="${y(v)}" y2="${y(v)}" stroke="#e6ecef"/><text x="${L-6}" y="${y(v)+4}" text-anchor="end">${v*100}%</text>`;
 R.forEach((r,i)=>{const c=L+i*step+step/2,p=r.planned?r.run/r.planned:0,q=r.pm?Math.min(1,r.am/r.pm):0;s+=`<g><title>${esc(r.label)}: ${r.run} of ${r.planned} jobs, ${f0(r.am)} of ${f0(r.pm)} mtrs, stop ${r.stop} min</title><rect x="${c-b-1}" y="${y(p)}" width="${b}" height="${y(0)-y(p)}" rx="2" fill="#1976a8"/><rect x="${c+1}" y="${y(q)}" width="${b}" height="${y(0)-y(q)}" rx="2" fill="#9ccbb0"/></g><text x="${c}" y="${H-26}" text-anchor="middle">${esc(r.label)}</text><text x="${c}" y="${H-11}" text-anchor="middle" fill="${r.stop?'#c62828':'#8a96a0'}">${r.stop} min</text>`;});
 return `<div class="pp-ch"><svg viewBox="0 0 ${w} ${H}" width="${w}" height="${H}" role="img" aria-label="Plan followed and metres achieved">${s}</svg></div><div class="pp-lg"><i style="background:#1976a8"></i>Jobs run on the planned day <i style="background:#9ccbb0"></i>Mtrs achieved <span style="color:#c62828">min</span> = Boardline stop</div>`;}

function jobs(x){return `<div class="table-wrap"><table class="in"><thead><tr><th>JC</th><th>Customer</th><th>Item</th><th>Deckle</th><th>Loading</th><th class="n">Plan qty</th><th class="n">Actual qty</th><th class="n">Plan mtrs</th><th class="n">Actual mtrs</th><th class="n">Actual kg</th><th>Start – End</th><th>Status</th><th>Note</th></tr></thead><tbody>
 ${x.jobs.map(j=>`<tr><td>${esc(j.jc)}</td><td>${esc(j.customer)}</td><td>${esc(j.item)}</td><td>${j.deckle||''} ${esc(j.flute)}</td><td>${j.loading?'<b class="r">Loading</b>':''}</td><td class="n">${f0(j.box)}</td><td class="n">${j.qty?f0(j.qty):'–'}</td><td class="n">${f0(j.mtrs)}</td><td class="n">${j.am?f0(j.am):'–'}</td><td class="n">${j.kg?f0(j.kg):'–'}</td><td>${j.st?j.st.slice(11)+' – '+esc(j.en):''}</td><td><span class="tag ${TAG[j.status]||''}">${j.status}</span></td><td>${esc(j.note)}</td></tr>`).join('')}
 ${x.extra.map(r=>`<tr class="ex"><td>${esc(r.jc)}</td><td>${esc(r.cust)}</td><td>${esc(r.item)}</td><td>${r.deckle||''}</td><td></td><td class="n">–</td><td class="n">${f0(r.qty)}</td><td class="n">–</td><td class="n">${r.am?f0(r.am)+(r.est?'*':''):'?'}</td><td class="n">${r.wt?f0(r.wt):'–'}</td><td>${r.st.slice(11)} – ${esc(r.en)}</td><td><span class="tag b">Extra</span></td><td>Not on the plan</td></tr>`).join('')}</tbody></table></div>
 <p class="muted">Actual kg = actual qty × BOM weight of one box.</p>${x.extra.some(r=>r.est&&r.am)?'<p class="muted">* Mtrs worked out from the box size.</p>':''}`;}

function draw(){const el=S.root;if(!el)return;if(S.edit)return drawEdit();const T=total(S.days),fu=followUp(S.days),k=(v,l,c)=>`<div class="pp-k ${c||''}"><b>${v}</b><small>${l}</small></div>`;
 const months=[];for(let m=today().slice(0,7);m>=START.slice(0,7);m=addDay(m+'-01',-1).slice(0,7))months.push(m);
 const body=S.view==='day'?[...S.days].reverse().filter(x=>x.has||x.ranAny).map(x=>`<tr class="${x.has?'':'np'}"><td>${x.has?`<a data-d="${x.d}">${S.open===x.d?'▾':'▸'} ${dmy(x.d)}</a>`:dmy(x.d)}</td><td>${DAYS[wday(x.d)]}</td>${x.has?(x.running?`<td class="n">${x.planned}</td><td class="n">${x.run}</td><td colspan="11">Day is running: ${x.run} of ${x.planned} jobs run so far</td>`:tds(x)):`<td colspan="13">Plan not uploaded. ${x.ranAny} jobs ran${x.running?'':', Boardline '+f0(x.bk)+(x.be?'*':'')+' kg'}.</td>`}<td>${esc(x.why)}</td></tr>${S.open===x.d?`<tr><td colspan="16" class="sub">${jobs(x)}${S.admin?`<button type="button" class="secondary" data-edit="${x.d}">Correct this plan</button>`:''}</td></tr>`:''}`).join(''):
  rowsFor().map(g=>`<tr><td><a data-g="${g.k}">${esc(g.label)}</a></td><td class="n">${g.days}</td>${g.days?tds(g):'<td colspan="13">No plan uploaded</td>'}<td>${g.noPlan?g.noPlan+' day'+(g.noPlan>1?'s':'')+' without plan':''}</td></tr>`).join('');
 el.innerHTML=CSS+`<div class="pp"><div class="card"><h2>Production Plan vs Actual</h2><p class="muted">Daily planning sheet (Corrugation) compared with Production V3 entries. A day runs from 08:00 to 08:00. Done = 95% or more of the plan qty. Actual mtrs = planned jobs only. Boardline mtrs and tonnage = the Boardline report, planned and extra jobs together; * = partly estimated (see the note under the table).</p>
 <div class="bar"><span class="seg">${[['day','Day wise'],['week','Week wise'],['month','Month wise']].map(([v,l])=>`<button type="button" data-v="${v}" class="${S.view===v?'on':''}">${l}</button>`).join('')}</span>
 <label>Month<select id="ppM"><option value="">Choose</option>${months.map(m=>`<option value="${m}" ${S.from.slice(0,7)===m&&S.to.slice(0,7)===m?'selected':''}>${MON[Number(m.slice(5))-1]} ${m.slice(0,4)}</option>`).join('')}</select></label>
 <label>From<input type="date" id="ppF" value="${S.from}" min="${START}" max="${today()}"></label><label>To<input type="date" id="ppT" value="${S.to}" min="${START}" max="${today()}"></label><button type="button" class="secondary" id="ppGo">Show</button>
 ${S.admin?'<button type="button" id="ppUp">📷 Upload planning photo</button><input type="file" id="ppFile" accept="image/*" hidden>':''}<button type="button" class="secondary" id="ppC">Download Excel (CSV)</button><button type="button" class="secondary" id="ppP">Print / PDF</button></div>
 ${S.msg?`<p class="ok">${esc(S.msg)}</p>`:''}${S.err?`<p class="err">${esc(S.err)}</p>`:''}${S.busy?'<p class="muted">Loading…</p>':`
 <div class="pp-ks">${k(pct(T.run,T.planned),`Plan followed (${T.run} of ${T.planned} jobs)`,col(T.run,T.planned))}${k(pct(T.loadRun,T.load),`Loading jobs done same day (${T.loadRun} of ${T.load})`,col(T.loadRun,T.load))}${k(pct(T.am,T.pm),`Mtrs achieved (${f0(T.am)} of ${f0(T.pm)})`,col(T.am,T.pm))}${k((T.bk/1000).toLocaleString('en-IN',{maximumFractionDigits:1})+' t'+(T.be?'*':''),'Boardline tonnage, all jobs')}${k(T.ex,'Extra jobs, not on the plan')}${k(f0(T.stop)+' min','Boardline stop'+(T.space?', space / pallet '+f0(T.space):''),T.space?'r':'')}${k(T.days+(T.noPlan?' + '+T.noPlan:''),'Days compared'+(T.noPlan?' + days without plan':''))}</div>
 ${chart()}<div class="table-wrap"><table><thead><tr>${S.view==='day'?'<th>Date</th><th>Day</th>':`<th>${S.view==='week'?'Week':'Month'}</th><th class="n">Days</th>`}${HEAD.map(h=>`<th class="n">${h}</th>`).join('')}<th>${S.view==='day'?'Stop reason':'Note'}</th></tr></thead><tbody>${body||'<tr><td colspan="16">No plan or production in this period.</td></tr>'}</tbody>${T.days?`<tfoot><tr><td>Total</td><td class="n">${S.view==='day'?T.days+' days':T.days}</td>${tds(T)}<td></td></tr></tfoot>`:''}</table></div>${estNote(S.days)?`<p class="muted">${esc(estNote(S.days))}</p>`:''}
 ${fu.length?`<h3>Still pending from these plans (${fu.length})</h3><div class="table-wrap"><table><thead><tr><th>JC</th><th>Customer</th><th>Item</th><th class="n">Plan qty</th><th>Loading</th><th>First planned</th><th class="n">Times planned</th><th>Position</th></tr></thead><tbody>${fu.map(j=>`<tr><td>${esc(j.jc)}</td><td>${esc(j.customer)}</td><td>${esc(j.item)}</td><td class="n">${f0(j.box)}</td><td>${j.loading?'<b class="r">Loading</b>':''}</td><td>${dmy(j.first)}</td><td class="n">${j.times}</td><td>${esc(j.note||j.status)}</td></tr>`).join('')}</tbody></table></div>`:''}`}</div></div>`;
 const $=q=>el.querySelector(q),all=(q,f)=>el.querySelectorAll(q).forEach(f),month=m=>{const e=addDay(addDay(m+'-28',4).slice(0,7)+'-01',-1);S.from=m+'-01'<START?START:m+'-01';S.to=e>today()?today():e;};
 all('[data-v]',b=>b.onclick=()=>{S.view=b.dataset.v;S.open='';const a=S.view==='day'?S.from:S.view==='week'?addDay(today(),-55):START,f=a<START?START:a;if(S.view!=='day'&&(S.from>f||S.to<today())){S.from=f;S.to=today();load();}else draw();});
 all('[data-d]',a=>a.onclick=()=>{S.open=S.open===a.dataset.d?'':a.dataset.d;draw();});all('[data-edit]',b=>b.onclick=()=>{const x=S.days.find(z=>z.d===b.dataset.edit);S.edit={date:x.d,old:true,src:'correction',rows:x.jobs.map(j=>({jc:j.jc,customer:j.customer,item:j.item,flute:j.flute,deckle:j.deckle,ups:j.ups,cl:j.cl,cut:j.cut,box:j.box,mtrs:j.mtrs,joint:j.joint,loading:j.loading,ok:!!j.wo,why:j.wo?'':'JC not found in ERP for this month'}))};draw();});
 all('[data-g]',a=>a.onclick=()=>{const g=a.dataset.g;if(S.view==='week'){S.from=g<START?START:g;S.to=addDay(g,6)>today()?today():addDay(g,6);}else month(g);S.view='day';load();});
 $('#ppM').onchange=e=>{if(e.target.value){month(e.target.value);load();}};
 $('#ppGo').onclick=()=>{let a=$('#ppF').value||START,b=$('#ppT').value||today();if(a>b)[a,b]=[b,a];S.from=a<START?START:a;S.to=b;load();};
 if($('#ppUp')){$('#ppUp').onclick=()=>$('#ppFile').click();$('#ppFile').onchange=e=>{const f=e.target.files[0];if(f)photo(f);};}
 $('#ppC').onclick=csv;$('#ppP').onclick=print;}

async function photo(file){const el=S.root;S.msg=S.err='';const say=t=>{const b=el.querySelector('#ppUp');if(b){b.disabled=true;b.textContent=t;}};
 try{say('Opening the photo…');const r=await readPlanPhoto(file,say);if(!r.rows.length)throw Error('No JC numbers could be read. Send the original planning sheet image, straight and clear.');
  const date=r.date||today(),erp=await rpc('corr_plan_lookup',{p_date:date,p_jcs:r.rows.map(x=>x.jc)});
  S.edit={date,read:r.date,src:'photo',rows:r.rows.map(x=>{const e=erp[x.jc],o=checkRow(x,e);return {...o,customer:e?e.customer:'',item:e?e.item:''};})};
  // 02-01-2027: job cards planned in ERP for this date but not read from the photo (e.g. 1-digit JC) are added, marked to check
  try{const have=new Set(S.edit.rows.map(x=>String(x.jc))),miss=((await rpc('corr_plan_erp_jobs',{p_date:date}))||[]).filter(j=>!have.has(String(j)));
   if(miss.length){const e2=await rpc('corr_plan_lookup',{p_date:date,p_jcs:miss});
    for(const j of miss){const e=e2[j]||{},q=n(e.qty),u=n(e.ups)||null,cut=q&&u?Math.round(q/u):null,cl=n(e.cl)||null;
     S.edit.rows.push({jc:String(j),customer:e.customer||'',item:e.item||'',flute:'',deckle:n(e.deckle)||null,ups:u,cl,cut,box:q||null,mtrs:cut&&cl?Math.round(cut*cl/1000):null,joint:'',loading:false,why:'Not read from the photo — added from the ERP plan of this date. Check qty or remove.'});}}}catch(x){console.warn('erp jobs',x);}
  const old=await rpc('corr_pva_data',{p_from:date,p_to:date});S.edit.exists=(old.plan||[]).length;}
 catch(e){S.err=e.message;}
 draw();}

function drawEdit(){const E=S.edit,el=S.root,bad=E.rows.filter(r=>r.why).length,inp=(i,k,w,t)=>`<input data-i="${i}" data-k="${k}" value="${esc(E.rows[i][k]??'')}" style="width:${w}px" ${t?'':'inputmode="numeric"'}>`;
 el.innerHTML=CSS+`<div class="pp"><div class="card"><h2>${E.old?'Correct the plan':'Check the plan before saving'}</h2>
 <p class="muted">${E.rows.length} jobs, ${E.rows.filter(r=>r.loading).length} Loading, ${f0(E.rows.reduce((a,r)=>a+n(r.mtrs),0))} mtrs. Compare these three numbers with your sheet.${bad?` <b class="r">${bad} yellow row${bad>1?'s':''} need checking.</b>`:' All rows agree with ERP.'}</p>
 <div class="bar"><label>Plan date<input type="date" id="peD" value="${E.date}" min="${START}" ${E.old?'disabled':''}></label><button type="button" id="peS">Save plan</button><button type="button" class="secondary" id="peA">+ Add job</button><button type="button" class="secondary" id="peX">Cancel</button>${E.old?'<button type="button" class="danger" id="peDel">Delete this plan</button>':''}</div>
 ${!E.old&&!E.read?'<p class="err">The date could not be read. Choose the plan date.</p>':''}${E.exists?`<p class="err">A plan of ${E.exists} jobs is already saved for ${dmy(E.date)}. Saving will replace it. If this is another day's sheet, change the date.</p>`:''}<p class="err" id="peE"></p>
 <div class="table-wrap"><table><thead><tr><th>JC</th><th>Customer</th><th>Item</th><th>Deckle</th><th>Ups</th><th>CL</th><th>Cut qty</th><th>Order qty</th><th>Mtrs</th><th>Loading</th><th></th><th>Check</th></tr></thead><tbody>
 ${E.rows.map((r,i)=>`<tr class="${r.why?'chk':''}"><td>${inp(i,'jc',52)}</td><td>${esc(r.customer)}</td><td>${esc(r.item)}</td><td>${inp(i,'deckle',50)}</td><td>${inp(i,'ups',36)}</td><td>${inp(i,'cl',58)}</td><td>${inp(i,'cut',64)}</td><td>${inp(i,'box',68)}</td><td>${inp(i,'mtrs',64)}</td><td><input type="checkbox" data-i="${i}" data-k="loading" ${r.loading?'checked':''}></td><td><button type="button" class="secondary" data-rm="${i}" title="Remove job">✕</button></td><td class="r">${esc(r.why)}</td></tr>`).join('')}</tbody></table></div></div></div>`;
 const $=q=>el.querySelector(q);
 el.querySelectorAll('[data-k]').forEach(b=>b.onchange=async()=>{const r=E.rows[b.dataset.i],k=b.dataset.k;if(k==='loading'){r.loading=b.checked;return;}r[k]=k==='jc'?b.value.trim().replace(/^0+/,''):n(b.value);
  if(k==='jc'){try{const e=(await rpc('corr_plan_lookup',{p_date:E.date,p_jcs:[r.jc]}))[r.jc];Object.assign(r,checkRow(r,e),{customer:e?e.customer:'',item:e?e.item:''});}catch{}}
  else r.why=/not found/.test(r.why||'')?r.why:Math.abs(n(r.cut)*n(r.cl)/1000-n(r.mtrs))>1.6||Math.abs(n(r.cut)*n(r.ups)-n(r.box))>Math.max(2,n(r.ups))?'Check qty, cut and mtrs':'';
  drawEdit();});
 el.querySelectorAll('[data-rm]').forEach(b=>b.onclick=()=>{E.rows.splice(Number(b.dataset.rm),1);drawEdit();});
 $('#peD').onchange=async e=>{E.date=e.target.value;E.read=E.date;try{const old=await rpc('corr_pva_data',{p_from:E.date,p_to:E.date});E.exists=(old.plan||[]).length;}catch{E.exists=0;}drawEdit();};
 $('#peA').onclick=()=>{E.rows.push({jc:'',why:'Enter the JC number'});drawEdit();};$('#peX').onclick=()=>{S.edit=null;draw();};
 const save=async(rows,done)=>{const err=$('#peE');let code=lsGet(CODE);if(!/^\d{6}$/.test(code||'')){code=(prompt('Admin Job Status code (6 digits)')||'').trim();if(!/^\d{6}$/.test(code)){err.textContent='The admin code is needed to save.';return;}}
  const b=$('#peS');b.disabled=true;b.textContent='Saving…';try{await rpc('corr_plan_save',{p_code:code,p_date:E.date,p_rows:rows,p_src:E.src});lsSet(CODE,code);S.msg=done;S.edit=null;S.view='day';if(E.date<S.from||E.date>S.to){S.from=E.date.slice(0,7)+'-01'<START?START:E.date.slice(0,7)+'-01';S.to=today()<E.date?E.date:today();}S.open=rows.length?E.date:'';await load();}
  catch(e){if(/admin code/i.test(e.message))try{localStorage.removeItem(CODE)}catch{}b.disabled=false;b.textContent='Save plan';err.textContent=e.message;}};
 $('#peS').onclick=()=>{const jc=E.rows.map(r=>r.jc),dup=jc.find((v,i)=>jc.indexOf(v)!==i),err=$('#peE');if(!E.rows.length)return err.textContent='There are no jobs to save.';if(!E.date)return err.textContent='Choose the plan date.';if(dup!==undefined)return err.textContent='JC '+dup+' is repeated.';const z=E.rows.find(r=>!/^\d{1,4}$/.test(r.jc||'')||!n(r.box));if(z)return err.textContent='JC '+(z.jc||'(blank)')+': enter the JC number and order qty.';
  save(E.rows.map(r=>({jc:r.jc,customer:r.customer||'',item:r.item||'',flute:r.flute||'',deckle:r.deckle||null,ups:r.ups||null,cl:r.cl||null,cut:r.cut||null,box:r.box,mtrs:r.mtrs||null,joint:r.joint||'',loading:!!r.loading})),`Plan of ${dmy(E.date)} saved: ${E.rows.length} jobs.`);};
 if($('#peDel'))$('#peDel').onclick=()=>{if(confirm('Delete the plan of '+dmy(E.date)+'?'))save([],'Plan of '+dmy(E.date)+' deleted.');};}

function table(){if(S.view==='day')return {h:['Date','Day',...HEAD,'Stop reason'],r:S.days.filter(x=>x.has||x.ranAny).map(x=>[dmy(x.d),DAYS[wday(x.d)],...(x.has&&!x.running?cells(x):[x.running?'Day running':'Plan not uploaded',...Array(12).fill('')]),x.why])};
 return {h:[S.view==='week'?'Week':'Month','Days',...HEAD,'Days without plan'],r:rowsFor().reverse().map(g=>[g.label,g.days,...cells(g),g.noPlan])};}
function csv(){const q=v=>'"'+String(v??'').replace(/(\d)\*$/,'$1').replace(/^(\d{1,3}(,\d{2,3})+)$/,m=>m.replace(/,/g,'')).replace('–','-').replace(/"/g,'""')+'"',t=table(),L=[t.h,...t.r,['Total','',...cells(total(S.days))]];
 L.push([],['JOB WISE'],['Date','JC','Customer','Item','Deckle','Flute','Loading','Plan qty','Actual qty','Plan mtrs','Actual mtrs','Actual kg','Start','End','Status','Note']);
 for(const x of S.days){for(const j of x.jobs)L.push([dmy(x.d),j.jc,j.customer,j.item,j.deckle,j.flute,j.loading?'Yes':'',j.box,Math.round(j.qty),j.mtrs,Math.round(j.am),Math.round(j.kg||0),(j.st||'').slice(11),j.en||'',j.status,j.note]);if(x.has)for(const r of x.extra)L.push([dmy(x.d),r.jc,r.cust,r.item,r.deckle||'','','','',Math.round(n(r.qty)),'',Math.round(r.am),Math.round(r.wt),r.st.slice(11),r.en,'Extra','Not on the plan']);}
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+L.map(r=>r.map(q).join(',')).join('\n')],{type:'text/csv'}));a.download=`production_plan_vs_actual_${S.view}_${S.from}_${S.to}.csv`;a.click();}
function print(){const t=table(),T=total(S.days),tr=(r,c)=>'<tr>'+r.map((v,i)=>`<${c} class="${i>1&&i<15||(i===1&&S.view!=='day')?'n':''}">${esc(v)}</${c}>`).join('')+'</tr>',fu=followUp(S.days);
 const h=`<!doctype html><html><head><meta charset="utf-8"><title>Production Plan vs Actual</title><style>@page{size:A4 landscape;margin:11mm}body{font-family:Arial;font-size:11px}h1{font-size:17px;margin:2px 0}h2{font-size:13px;margin:14px 0 0}table{width:100%;border-collapse:collapse;margin-top:8px}th,td{border:1px solid #999;padding:5px 4px;text-align:left}th{background:#1f3a4d;color:#fff}.n{text-align:right}tfoot td{font-weight:700;background:#e8eef2}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}</style></head><body><b>STARISH AUTOPAC PVT LTD</b><h1>Production Plan vs Actual (${S.view[0].toUpperCase()+S.view.slice(1)} wise)</h1><div>Corrugation, ${dmy(S.from)} to ${dmy(S.to)}. Plan followed ${pct(T.run,T.planned)} (${T.run} of ${T.planned} jobs), Loading same day ${pct(T.loadRun,T.load)}, mtrs ${pct(T.am,T.pm)}, Boardline tonnage ${f0(T.bk)}${T.be?'*':''} kg, stop ${f0(T.stop)} min.</div>
 <table><thead>${tr(t.h,'th')}</thead><tbody>${t.r.map(r=>tr(r,'td')).join('')}</tbody><tfoot>${tr(['Total',T.days,...cells(T),''],'td')}</tfoot></table>${estNote(S.days)?`<p>${esc(estNote(S.days))}</p>`:''}
 ${fu.length?`<h2>Still pending</h2><table><thead><tr><th>JC</th><th>Customer</th><th>Item</th><th class="n">Plan qty</th><th>Loading</th><th>First planned</th><th>Position</th></tr></thead><tbody>${fu.map(j=>`<tr><td>${esc(j.jc)}</td><td>${esc(j.customer)}</td><td>${esc(j.item)}</td><td class="n">${f0(j.box)}</td><td>${j.loading?'Loading':''}</td><td>${dmy(j.first)}</td><td>${esc(j.note||j.status)}</td></tr>`).join('')}</tbody></table>`:''}</body></html>`;
 const w=window.open('','_blank');if(w){w.document.write(h);w.document.close();setTimeout(()=>{w.focus();w.print();},400);}}

const CSS=`<style>.pp .bar{display:flex;flex-wrap:wrap;gap:8px;align-items:end;margin:10px 0}.pp .bar label{display:flex;flex-direction:column;font-size:12px;color:#5d6b74}.pp .seg{display:inline-flex;border:1px solid #1f5e80;border-radius:10px;overflow:hidden}.pp .seg button{border:0;border-radius:0;background:#fff;color:#1f5e80;padding:9px 14px;font-weight:700;margin:0;box-shadow:none}.pp .seg button.on{background:#1f5e80;color:#fff}
.pp-ks{display:grid;grid-template-columns:repeat(auto-fit,minmax(155px,1fr));gap:8px;margin:10px 0}.pp-k{background:#fff;border:1px solid #e0e6ea;border-radius:12px;padding:10px}.pp-k b{display:block;font-size:21px;color:#1f3a4d}.pp-k small{color:#5d6b74}.pp-k.g b,.pp td.g{color:#1b7a3d}.pp-k.o b,.pp td.o{color:#b85c00}.pp-k.r b,.pp td.r,.pp .r{color:#c62828}.pp td.g,.pp td.o,.pp td.r{font-weight:700}
.pp-ch{overflow-x:auto}.pp-ch text{font-size:11px;fill:#5d6b74}.pp-lg{font-size:12px;color:#5d6b74;margin:2px 0 12px}.pp-lg i{display:inline-block;width:11px;height:11px;border-radius:3px;margin:0 4px 0 10px;vertical-align:-1px}
.pp table{width:100%;border-collapse:collapse;font-size:13px}.pp th,.pp td{padding:7px 6px;border-bottom:1px solid #eceff1;text-align:left}.pp .n{text-align:right;white-space:nowrap}.pp th.n{white-space:normal}.pp thead th{font-size:12px;line-height:1.25;vertical-align:bottom}.pp td:first-child{white-space:nowrap}.pp tfoot td{font-weight:700;background:#e8eef2}.pp tr.np td{background:#fff9e6;color:#7a5b00}.pp tr.ex td{background:#f3f8fc}.pp tr.chk td{background:#fff3c4}.pp td.sub{background:#fafbfc;padding:8px}.pp table.in{font-size:12.5px}
.pp .tag{display:inline-block;padding:1px 8px;border-radius:9px;font-size:11.5px;font-weight:700;white-space:nowrap}.pp .tag.g{background:#e8f5e9;color:#1b7a3d}.pp .tag.o{background:#fff3e0;color:#b85c00}.pp .tag.r{background:#fdecea;color:#c62828}.pp .tag.b{background:#e3f0f8;color:#1f5e80}
.pp .muted{color:#5d6b74;font-size:12.5px}.pp .err{color:#c62828;font-weight:600}.pp .ok{color:#1b7a3d;font-weight:700}.pp a{color:#1f5e80;font-weight:700;cursor:pointer}.pp td input:not([type=checkbox]){padding:5px 6px;min-width:0;border:1px solid #cfd8dc;border-radius:6px}.pp h3{margin:18px 0 6px}</style>`;

let serial=0;
async function load(){const id=++serial;S.busy=true;S.err='';draw();try{const d=await rpc('corr_pva_data',{p_from:S.from,p_to:S.to});if(id!==serial)return;S.days=compute(d,S.from,S.to,prodDay());}catch(e){if(id!==serial)return;S.err='Could not load: '+e.message;}S.busy=false;draw();}
export function mountPlanPva(el,opt){S.root=el;S.admin=!!opt.admin;S.edit=null;S.msg='';if(!S.to){S.to=today();const w=addDay(weekOf(S.to),-7);S.from=w<START?START:w;}draw();load();}
