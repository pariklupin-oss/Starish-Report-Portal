/* Printing Production (Auto) (30-12-2026): made from Production V3 printing entries as they are saved. JF / SMARTTECH / NEW only.
   Jobs, qty, times = print_live_report(). Colours = BOM. Stops of 30+ min = gap between jobs; reason = asked in the Production app.
   Cross-check = Maintenance Work Log of the same machine and time (maint_log_printing). */
const PU='https://axgyeppfrcmhwrpxztvv.supabase.co/rest/v1/rpc/',PK='sb_publishable_fVX7S1YB3Zank8FTUmlpXg_v0nkwLCT';
const MU='https://fxzsammdgsqkxvdbuxon.supabase.co/rest/v1/rpc/',MK='sb_publishable_7YQroJfwJ2ViFTjOkXQKBQ_Cxid8PEy';
export const LIVE_FROM='2026-12-30'; // reasons are asked in the app from this production day
const START='2026-12-28',MC=['JF MACHINE','SMARTTECH MACHINE','NEW MACHINE'];
export const REASONS={MECH:['Machine fault (mechanical)','bd'],ELEC:['Electrical fault','bd'],POWER:['Power cut','idle'],MATERIAL:['Board / material not available','idle'],NOPLAN:['No plan / no job','idle'],NOOPER:['Operator not available','idle'],SETUP:['Colour / plate / die setting','setup'],PLANNED:['Lunch / cleaning','planned']};
const KIND={bd:'Breakdown',idle:'Idle',setup:'Setup',planned:'Planned',miss:'Reason missing'};
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const f0=v=>Math.round(v||0).toLocaleString('en-IN'),hm=m=>{m=Math.round(m||0);return Math.floor(m/60)+':'+String(m%60).padStart(2,'0');};
const T=s=>Date.parse(s.length===16?s+':00Z':s),iso=t=>new Date(t).toISOString().slice(0,16),clk=s=>s.slice(11,16),dmy=s=>s.slice(0,10).split('-').reverse().join('-');
const addDay=(s,n)=>new Date(T(s+'T00:00')+n*864e5).toISOString().slice(0,10),short=m=>m.replace(' MACHINE','');
export const prodDay=now=>new Date(now-6*36e5).toISOString().slice(0,10);
const shiftOf=(t,day)=>t<T(day+'T18:30')?'Day':'Night';
const colKey=c=>c==='No printing'?'':[...new Set(String(c||'').split(',').map(x=>x.toLowerCase().replace(/[.\-_]+/g,' ').replace(/\s+/g,' ').trim().replace(/^(std|standard) /,'').replace(/\bgeen\b/,'green')).filter(Boolean))].sort().join('+');

// Fixed reasons plus the ones added by supervisors (print_stop_reason_list)
const setList=l=>{for(const x of l||[])REASONS[x.code]=[x.name,x.cat,x.on!==false];};
export function build(d,logs,from,to){setList(d.list);
 const rows=d.rows.map(r=>({...r,A:T(r.a),B:T(r.b),chg:false})).sort((x,y)=>x.A-y.A||x.B-y.B),last={};
 for(const [m,c] of Object.entries(d.prev||{}))last[m]=colKey(c);
 for(const r of rows){const k=colKey(r.col);if(!k)continue;r.chg=!!last[r.mc]&&last[r.mc]!==k;last[r.mc]=k;}
 const R=rows.filter(r=>r.day>=from&&r.day<=to),MIN=d.min||{};
 // speed of each job without its reported stop; loss = minutes over the time needed at the minimum speed
 for(const r of R){const inj=d.reasons.filter(x=>x.kind==='injob'&&x.mc===r.mc&&x.wo===r.wo&&T(x.f)<r.B&&T(x.t)>r.A).reduce((t,x)=>t+x.m,0);r.run=Math.max(0,(r.B-r.A)/6e4-inj);r.min=Number(MIN[r.mc])||0;r.spd=r.run?r.qty/r.run:0;r.slow=r.min>0&&r.run>0&&Math.round(r.spd)<r.min;r.loss=r.slow?r.run-r.qty/r.min:0;}
 const L=(logs||[]).map(l=>{const a=T(l.date+'T'+l.st);let b=T(l.date+'T'+l.en);if(!Number.isFinite(a)||!Number.isFinite(b))return null;if(b<=a)b+=864e5;return {...l,A:a,B:b,used:false};}).filter(Boolean);
 // stops: gap cut into parts by reason; newest reason first
 const stops=[];
 for(const g of d.gaps){if(g.day<from||g.day>to)continue;let open=[[T(g.f),T(g.t)]];const parts=[];
  for(const r of d.reasons.filter(r=>r.kind==='gap'&&r.mc===g.mc)){const a=T(r.f),b=T(r.t),next=[];
   for(const [x,y] of open){const s=Math.max(x,a),e=Math.min(y,b);if(e<=s){next.push([x,y]);continue;}parts.push({a:s,b:e,code:r.code,note:r.note});if(s>x)next.push([x,s]);if(y>e)next.push([e,y]);}
   open=next;}
  for(const [x,y] of open)if(y-x>=10*6e4)parts.push({a:x,b:y,code:'',note:''});
  for(const p of parts.sort((x,y)=>x.a-y.a))stops.push({mc:g.mc,day:g.day,jc:g.jc,k:g.k,...p,m:Math.round((p.b-p.a)/6e4)});}
 for(const r of d.reasons.filter(r=>r.kind==='injob')){const a=T(r.f),b=T(r.t),day=prodDay(a);if(day<from||day>to)continue;stops.push({mc:r.mc,day,jc:r.jc,k:'injob',a,b,code:r.code,note:r.note,m:r.m});}
 stops.sort((x,y)=>x.a-y.a);
 for(const s of stops){s.cat=s.code?REASONS[s.code]?.[1]||'idle':'miss';
  const near=L.filter(l=>l.mc===s.mc&&Math.min(l.B,s.b)-Math.max(l.A,s.a)>=5*6e4);near.forEach(l=>l.used=true);s.logs=near;
  const lm=near.reduce((t,l)=>t+(Math.min(l.B,s.b)-Math.max(l.A,s.a))/6e4,0);
  if(s.cat==='bd')s.chk=!near.length?['red','No maintenance entry']:Math.abs((s.k==='injob'?near.reduce((t,l)=>t+(l.B-l.A)/6e4,0):lm)-s.m)>Math.max(60,s.m*.4)?['orange','Time differs: maintenance '+hm(near.reduce((t,l)=>t+(l.B-l.A)/6e4,0))]:['ok','Matched with maintenance'];
  else if(near.length)s.chk=s.code?['orange','Maintenance worked in this time']:['red','Reason missing, maintenance worked'];
  else s.chk=s.code?['','']:[s.day>=LIVE_FROM?'red':'old','Reason missing'];}
 const lone=L.filter(l=>!l.used&&prodDay(l.A)>=from&&prodDay(l.A)<=to);
 // one line per day, machine, shift
 const G={};const get=(day,mc,sh)=>G[day+mc+sh]=G[day+mc+sh]||{day,mc,sh,rows:[],bd:0,idle:0,setup:0,planned:0,miss:0,inj:0};
 for(const r of R)get(r.day,r.mc,r.sh).rows.push(r);
 for(const s of stops){if(s.k==='injob'){const g=get(s.day,s.mc,shiftOf(s.a,s.day));g[s.cat]+=s.m;g.inj+=s.m;continue;}
  const cut=T(s.day+'T18:30');for(const [a,b,sh] of [[s.a,Math.min(s.b,cut),'Day'],[Math.max(s.a,cut),s.b,'Night']])if(b>a)get(s.day,s.mc,sh)[s.cat]+=(b-a)/6e4;}
 const lines=Object.values(G).filter(g=>g.rows.length).map(g=>{let end=0,run=0;for(const r of g.rows){const s=Math.max(r.A,end);if(r.B>s)run+=(r.B-s)/6e4;end=Math.max(end,r.B);}
  run=Math.max(0,run-g.inj);const q=g.rows.reduce((t,r)=>t+r.qty,0);
  return {...g,jobs:new Set(g.rows.map(r=>r.jc)).size,qty:q,rej:g.rows.reduce((t,r)=>t+r.rej,0),chg:g.rows.filter(r=>r.chg).length,st:g.rows[0].a,en:iso(end),run,spd:run?q/run:0,min:g.rows[0].min,slow:g.rows.filter(r=>r.slow).length,loss:g.rows.reduce((t,r)=>t+r.loss,0)};})
  .sort((x,y)=>y.day.localeCompare(x.day)||MC.indexOf(x.mc)-MC.indexOf(y.mc)||x.sh.localeCompare(y.sh));
 // stops of a shift with no job in it still count in the totals
 const sum=k=>Object.values(G).reduce((t,g)=>t+g[k],0);
 const checks=R.filter(r=>r.fix).map(r=>`JC ${r.jc} (${dmy(r.day)}): ${r.fix}`);
 for(const mc of MC){const l=R.filter(r=>r.mc===mc);for(let i=0;i<l.length;i++)for(let j=i+1;j<l.length&&l[j].A<l[i].B;j++)if(Math.min(l[i].B,l[j].B)-l[j].A>5*6e4)checks.push(`JC ${l[i].jc} and ${l[j].jc}: both on ${short(mc)} at the same time (${dmy(l[j].a)} ${clk(l[j].a)})`);}
 for(const r of R)if(!r.col)checks.push(`JC ${r.jc}: colour not in BOM, colour change not counted`);
 return {rows:R,lines,stops,lone,checks,tot:{jobs:new Set(R.map(r=>r.wo+'|'+r.jc)).size,qty:R.reduce((t,r)=>t+r.qty,0),rej:R.reduce((t,r)=>t+r.rej,0),chg:R.filter(r=>r.chg).length,run:lines.reduce((t,l)=>t+l.run,0),slow:R.filter(r=>r.slow).length,loss:R.reduce((t,r)=>t+r.loss,0),bd:sum('bd'),idle:sum('idle'),setup:sum('setup'),planned:sum('planned'),miss:sum('miss')}};}
// colour changes per day for other reports (Printing Water Analysis)
export async function autoColourRows(from,to){if(from<START)from=START;if(to<from)return [];const d=await rpc(PU,PK,'print_live_report',{p_from:from,p_to:to});
 return build(d,[],from,to).lines.map(l=>({date:l.day,shift:l.sh,type:'Printing Production',active:true,auto:true,fields:{'Machine / Process':l.mc,'Number of Jobs':l.jobs,'Actual Quantity':l.qty,'Colour Changes':l.chg}}));}

async function rpc(u,k,fn,body){const r=await fetch(u+fn,{method:'POST',headers:{apikey:k,Authorization:'Bearer '+k,'Content-Type':'application/json'},body:JSON.stringify(body)}),j=await r.json().catch(()=>null);if(!r.ok)throw Error(j?.message||'Server error '+r.status);return j;}
const S={root:null,d:null,logs:null,logErr:false,err:'',busy:false,from:'',to:'',canSet:false,timer:0,at:0};
const LH=['Date','Machine','Shift','Jobs','Quantity','Rejection','Colour changes','First start','Last end','Running','Breakdown','Idle','Setup','Planned','Reason missing','Speed/min','Jobs below min speed','Time lost by speed'];
const cells=l=>[dmy(l.day),short(l.mc),l.sh,l.jobs,f0(l.qty),f0(l.rej),l.chg,clk(l.st),clk(l.en),hm(l.run),hm(l.bd),hm(l.idle),hm(l.setup),hm(l.planned),hm(l.miss),f0(l.spd),l.slow,hm(l.loss)];
const foot=t=>['Total','','',t.jobs,f0(t.qty),f0(t.rej),t.chg,'','',hm(t.run),hm(t.bd),hm(t.idle),hm(t.setup),hm(t.planned),hm(t.miss),t.run?f0(t.qty/t.run):'',t.slow,hm(t.loss)];
const logTxt=s=>s.logs.map(l=>`${l.st}–${l.en} ${l.txt.replace(/\s+/g,' ')}`).join('; ');
const HOUR=/** plant working now: 08:00 to 04:30 */t=>{const h=new Date(t).getUTCHours()+new Date(t).getUTCMinutes()/60;return h>=8||h<4.5;};

function draw(){const el=S.root;if(!el||!el.isConnected){clearInterval(S.timer);return;}
 const M=S.d?build(S.d,S.logs,S.from,S.to):null,t=M?.tot,now=S.d?T(S.d.now):0;
 const k=(v,l,c='')=>`<div class="pl-k ${c}"><b>${v}</b><small>${l}</small></div>`;
 const lastTile=m=>{const b=S.d?.last?.[m];if(!b)return `<div class="pl-l"><b>${short(m)}</b><span>No entry in 15 days</span></div>`;const h=(now-T(b))/36e5,old=h>2&&HOUR(now)&&m!=='NEW MACHINE';return `<div class="pl-l ${old?'red':'ok'}"><b>${short(m)}</b><span>Last job entered: ends ${clk(b)}${b.slice(0,10)===S.d.now.slice(0,10)?'':', '+dmy(b)}</span><small>${old?'No entry for '+hm(h*60)+' h. Machine stopped or entry pending?':hm(Math.max(0,h)*60)+' h ago'}</small></div>`;};
 const opt=s=>`<select data-stop="${esc(s.mc)}|${iso(s.a)}|${iso(s.b)}|${esc(s.jc||'')}"><option value="">Choose reason</option>${Object.entries(REASONS).filter(([,r])=>r[2]!==false).map(([c,r])=>`<option value="${esc(c)}">${esc(r[0])}</option>`).join('')}<option value="__new">+ Add new reason…</option></select>`;
 const save=[...el.querySelectorAll('details')].map(x=>x.open);
 el.innerHTML=`<style>.pl .bar{display:flex;flex-wrap:wrap;gap:8px;align-items:end;margin:10px 0}.pl .bar label{display:flex;flex-direction:column;font-size:12px;color:#5d6b74}.pl .card{margin-bottom:12px}
 .pl-ks,.pl-ls{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin:10px 0}.pl-ls{grid-template-columns:repeat(auto-fit,minmax(220px,1fr))}.pl-k,.pl-l{background:#fff;border:1px solid #e0e6ea;border-radius:12px;padding:10px}.pl-k b{display:block;font-size:20px;color:#1f3a4d}.pl-k small,.pl-l small{color:#5d6b74;display:block}.pl-k.red b{color:#c62828}
 .pl-l{border-left:5px solid #1b7a3d}.pl-l.red{border-left-color:#c62828;background:#fdf0ef}.pl-l.red small{color:#c62828;font-weight:700}.pl-l span{display:block;font-size:13px}
 .pl table{width:100%;border-collapse:collapse;font-size:13px}.pl th,.pl td{padding:7px 8px;border-bottom:1px solid #eceff1;text-align:left}.pl th{background:#1f3a4d;color:#fff;font-size:11px;white-space:normal!important;letter-spacing:0!important}.pl th,.pl td{padding-left:6px!important;padding-right:6px!important}.pl .n{text-align:right;white-space:nowrap}.pl .w{white-space:nowrap}.pl tfoot td{font-weight:700;background:#e8eef2}
 .pl .red{color:#c62828;font-weight:700}.pl .orange{color:#b85c00;font-weight:700}.pl .ok{color:#1b7a3d}.pl .old{color:#5d6b74}.pl tr.chg td.cc{background:#ffe3bf}.pl select{min-width:170px;padding:6px}.pl summary{cursor:pointer;font-weight:700;padding:4px 0}</style>
 <div class="pl"><div class="card"><h2>Printing Production (Auto)</h2><p class="muted">Updates by itself as printing entries are saved in the Production app. Stops of 30 minutes or more need a reason. ${S.at?'Last refresh '+new Date(S.at).toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'})+', then every 5 minutes.':''}</p>
 <div class="bar"><label>From<input type="date" id="plF" min="${START}" value="${S.from}"></label><label>To<input type="date" id="plT" min="${START}" value="${S.to}"></label><button type="button" id="plGo">Show</button><button type="button" class="secondary" data-r="0">Today</button><button type="button" class="secondary" data-r="1">Yesterday</button><button type="button" class="secondary" data-r="7">Last 7 days</button><button type="button" class="secondary" id="plR">Refresh</button><button type="button" class="secondary" id="plC"${M?'':' disabled'}>Excel (CSV)</button><button type="button" class="secondary" id="plP"${M?'':' disabled'}>Print / PDF</button></div>
 ${S.err?`<p class="red">${esc(S.err)}</p>`:''}${!M?`<p class="muted">${S.busy?'Loading…':''}</p>`:`<div class="pl-ls">${MC.map(lastTile).join('')}</div>
 <div class="pl-ks">${k(t.jobs,'Jobs')}${k(f0(t.qty),'Quantity')}${k(t.chg,'Colour changes')}${k(hm(t.run),'Running (h:mm)')}${k(hm(t.bd),'Breakdown (h:mm)',t.bd?'red':'')}${k(hm(t.idle),'Idle (h:mm)')}${k(hm(t.miss),'Stopped, reason missing',t.miss?'red':'')}${k(hm(t.loss),'Lost by low speed',t.loss>=1?'red':'')}</div></div>
 <div class="card"><h2>Machine and shift</h2><p class="muted">Minimum speed per minute: ${MC.map(m=>short(m)+' '+(S.d.min?.[m]??'–')).join(', ')}. Speed is without stops.</p><div class="table-wrap"><table><thead><tr>${LH.map((h,i)=>`<th class="${i>2?'n':''}">${h}</th>`).join('')}</tr></thead><tbody>${M.lines.map(l=>`<tr>${cells(l).map((c,i)=>`<td class="${i>2?'n':'w'} ${(i===10&&l.bd)||(i===14&&l.miss)||(i===15&&l.min&&Math.round(l.spd)<l.min)?'red':''}">${c}</td>`).join('')}</tr>`).join('')||`<tr><td colspan="${LH.length}">No printing entry in these dates yet.</td></tr>`}</tbody>${M.lines.length?`<tfoot><tr>${foot(t).map((c,i)=>`<td class="${i>2?'n':''}">${c}</td>`).join('')}</tr></tfoot>`:''}</table></div></div>
 <div class="card"><h2>Machine stops and maintenance cross-check</h2><p class="muted">Breakdown = machine or electrical fault only. Each stop is compared with the Maintenance Work Log of the same machine and time.${S.logErr?' <b class="red">Maintenance log could not be loaded, cross-check is not shown.</b>':''}</p><div class="table-wrap"><table><thead><tr><th>Date</th><th>Machine</th><th>Stopped</th><th class="n">h:mm</th><th>Reason</th><th>Maintenance log</th><th>Check</th></tr></thead><tbody>${[...M.stops].reverse().map(s=>`<tr><td class="w">${dmy(s.day)}</td><td>${short(s.mc)}</td><td class="w">${s.k==='injob'?'During JC '+esc(s.jc):clk(iso(s.a))+'–'+clk(iso(s.b))+(s.k==='after'?' (after last job)':'')}</td><td class="n">${hm(s.m)}</td><td>${s.code?esc(REASONS[s.code]?.[0]||s.code)+(s.note?`<br><small>${esc(s.note)}</small>`:''):S.canSet?opt(s):'Not given'}</td><td>${esc(logTxt(s))||'–'}</td><td class="${S.logErr&&s.code?'':s.chk[0]}">${S.logErr&&s.code?'':esc(s.chk[1])}</td></tr>`).join('')||'<tr><td colspan="7">No stop of 30 minutes or more.</td></tr>'}
 ${M.lone.map(l=>`<tr><td class="w">${dmy(l.date)}</td><td>${short(l.mc)}</td><td class="w">–</td><td class="n">–</td><td>No stop in production entries</td><td>${esc(l.st+'–'+l.en+' '+l.txt)}</td><td class="orange">Maintenance worked, production shows no stop</td></tr>`).join('')}</tbody></table></div></div>
 ${(()=>{const L=M.rows.filter(r=>r.loss>=15).sort((a,b)=>b.loss-a.loss);return L.length?`<div class="card"><h2>Slow jobs (15 minutes or more lost)</h2><div class="table-wrap"><table><thead><tr><th>Date</th><th>Machine</th><th>JC</th><th>Item</th><th>Time</th><th class="n">Quantity</th><th class="n">Speed/min</th><th class="n">Minimum</th><th class="n">Lost h:mm</th></tr></thead><tbody>${L.map(r=>`<tr><td class="w">${dmy(r.day)}</td><td>${short(r.mc)}</td><td>${esc(r.jc)}</td><td>${esc(r.model)}</td><td class="w">${clk(r.a)}–${clk(r.b)}</td><td class="n">${f0(r.qty)}</td><td class="n red">${f0(r.spd)}</td><td class="n">${r.min}</td><td class="n red">${hm(r.loss)}</td></tr>`).join('')}</tbody></table></div></div>`:'';})()}
 ${M.checks.length?`<div class="card"><h2>Entries to check</h2><ul>${M.checks.map(c=>`<li>${esc(c)}</li>`).join('')}</ul></div>`:''}
 ${S.canSet&&S.d.list?.some(x=>x.own&&x.on)?`<div class="card"><h2>Added reasons</h2><p class="muted">Added by supervisors. Hide a wrong or repeated one: it leaves the list, old entries keep it.</p><div class="table-wrap"><table><thead><tr><th>Reason</th><th>Type</th><th></th></tr></thead><tbody>${S.d.list.filter(x=>x.own&&x.on).map(x=>`<tr><td>${esc(x.name)}</td><td>${KIND[x.cat]}</td><td><button type="button" class="secondary" data-hide="${esc(x.code)}">Hide</button></td></tr>`).join('')}</tbody></table></div></div>`:''}
 <div class="card"><details><summary>Job-wise detail (${M.rows.length})</summary><div class="table-wrap"><table><thead><tr><th>Date</th><th>Machine</th><th>Shift</th><th>JC</th><th>Customer</th><th>Item</th><th>Colour (BOM)</th><th>Change</th><th>Start</th><th>End</th><th class="n">Quantity</th><th class="n">Rej</th><th class="n">Speed/min</th></tr></thead><tbody>${[...M.rows].reverse().map(r=>`<tr class="${r.chg?'chg':''}"><td class="w">${dmy(r.day)}</td><td>${short(r.mc)}</td><td>${r.sh}</td><td>${esc(r.jc)}</td><td>${esc(r.cust)}</td><td>${esc(r.model)}</td><td>${esc(r.col||'Not known')}</td><td class="cc">${r.chg?'Yes':''}</td><td>${clk(r.a)}</td><td>${clk(r.b)}</td><td class="n">${f0(r.qty)}</td><td class="n">${f0(r.rej)}</td><td class="n ${r.slow?'red':''}">${f0(r.spd)}</td></tr>`).join('')}</tbody></table></div></details>`}</div></div>`;
 el.querySelectorAll('details').forEach((x,i)=>{if(save[i])x.open=true;});
 const $=q=>el.querySelector(q),go=(a,b)=>{if(a>b)[a,b]=[b,a];S.from=a<START?START:a;S.to=b<START?START:b;load();},td=prodDay(Date.now()+5.5*36e5);
 $('#plGo').onclick=()=>go($('#plF').value||S.from,$('#plT').value||S.to);$('#plR').onclick=()=>load();
 el.querySelectorAll('[data-r]').forEach(b=>b.onclick=()=>{const n=+b.dataset.r;n===7?go(addDay(td,-6),td):go(addDay(td,-n),addDay(td,-n));});
 if(M){$('#plC').onclick=()=>csv(M);$('#plP').onclick=()=>print(M);}
 el.querySelectorAll('[data-stop]').forEach(s=>s.onchange=async()=>{if(!s.value)return;let code=s.value;if(code==='__new'){s.value='';const x=await newReason();if(!x)return;code=x.code;}const [mc,a,b,jc]=s.dataset.stop.split('|');s.disabled=true;try{await rpc(PU,PK,'print_stop_save',{p_machine:mc,p_items:[{from:a,to:b,code,kind:'gap',jc}],p_src:'portal'});await load();}catch(e){S.err=e.message;draw();}});
 el.querySelectorAll('[data-hide]').forEach(b=>b.onclick=async()=>{b.disabled=true;try{await rpc(PU,PK,'print_reason_hide',{p_code:b.dataset.hide});await load();}catch(e){S.err=e.message;draw();}});}
function newReason(){return new Promise(res=>{const d=document.createElement('dialog');d.style.cssText='border:0;border-radius:14px;padding:18px;width:min(420px,92vw)';
 d.innerHTML=`<h2 style="margin-top:0">Add new reason</h2><label>Reason<input id="nrN" maxlength="60" style="width:100%" placeholder="e.g. Waste blower jam"></label><label style="display:block;margin-top:10px">Type<select id="nrC" style="width:100%"><option value="">Choose type</option><option value="bd">Breakdown: machine or electrical fault</option><option value="idle">Idle: material, plan, people, power</option><option value="setup">Setting / setup</option><option value="planned">Planned: lunch, cleaning, service</option></select></label><p id="nrE" style="color:#c62828"></p><div style="display:flex;gap:8px;justify-content:flex-end"><button type="button" class="secondary" id="nrX">Cancel</button><button type="button" id="nrS">Save reason</button></div>`;
 document.body.append(d);const q=x=>d.querySelector(x),end=v=>{d.onclose=null;d.remove();res(v);};d.onclose=()=>end(null);q('#nrX').onclick=()=>end(null);
 q('#nrS').onclick=async()=>{const n=q('#nrN').value.trim(),c=q('#nrC').value;if(n.length<3||!c){q('#nrE').textContent='Write the reason and choose its type.';return;}q('#nrS').disabled=true;try{end(await rpc(PU,PK,'print_reason_add',{p_name:n,p_cat:c,p_src:'portal'}));}catch(e){q('#nrE').textContent=e.message;q('#nrS').disabled=false;}};
 d.showModal();q('#nrN').focus();});}

function table(M){return {stops:[...M.stops].map(s=>[dmy(s.day),short(s.mc),s.k==='injob'?'During JC '+s.jc:clk(iso(s.a))+'-'+clk(iso(s.b)),hm(s.m),s.code?REASONS[s.code]?.[0]+(s.note?' ('+s.note+')':''):'Not given',logTxt(s),s.chk[1]])};}
function csv(M){const q=v=>{let s=String(v??'').replace(/^(\d{1,3}(,\d{2,3})+)$/,x=>x.replace(/,/g,''));if(/^[=+\-@]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
 const out=[LH,...M.lines.map(cells),foot(M.tot),[],['Date','Machine','Stopped','h:mm','Reason','Maintenance log','Check'],...table(M).stops,[],['Date','Machine','Shift','JC','Customer','Item','Colour','Change','Start','End','Quantity','Rejection','Speed/min','Minimum speed','Minutes lost'],...M.rows.map(r=>[dmy(r.day),short(r.mc),r.sh,r.jc,r.cust,r.model,r.col||'',r.chg?'Yes':'',clk(r.a),clk(r.b),r.qty,r.rej,Math.round(r.spd),r.min||'',Math.round(r.loss)])];
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+out.map(r=>r.map(q).join(',')).join('\n')],{type:'text/csv'}));a.download=`printing_production_${S.from}_${S.to}.csv`;a.click();}
function print(M){const tb=(h,b,f)=>`<table><thead><tr>${h.map(x=>`<th>${esc(x)}</th>`).join('')}</tr></thead><tbody>${b.map(r=>`<tr>${r.map(x=>`<td>${esc(x)}</td>`).join('')}</tr>`).join('')}</tbody>${f?`<tfoot><tr>${f.map(x=>`<td>${esc(x)}</td>`).join('')}</tr></tfoot>`:''}</table>`;
 const h=`<!doctype html><html><head><meta charset="utf-8"><title>Printing Production ${dmy(S.from)} to ${dmy(S.to)}</title><style>@page{size:A4 landscape;margin:10mm}body{font-family:Arial;font-size:10px}h1{font-size:16px;margin:2px 0}h2{font-size:12px;margin:10px 0 3px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #999;padding:3px 5px;text-align:left}th{background:#1f3a4d;color:#fff;-webkit-print-color-adjust:exact}tfoot td{font-weight:700}</style></head><body><h1>Starish Autopac: Printing Production</h1><div>${dmy(S.from)} to ${dmy(S.to)}. Times in h:mm.</div>${tb(LH,M.lines.map(cells),foot(M.tot))}<h2>Machine stops and maintenance cross-check</h2>${tb(['Date','Machine','Stopped','h:mm','Reason','Maintenance log','Check'],table(M).stops)}${M.checks.length?'<h2>Entries to check</h2>'+M.checks.map(esc).join('<br>'):''}</body></html>`;
 const w=window.open('','_blank');if(w){w.document.write(h);w.document.close();setTimeout(()=>{w.focus();w.print();},400);}}
let seq=0;
async function load(quiet){const n=++seq;S.busy=true;S.err='';if(!quiet&&!S.d)draw();
 const [a,b]=await Promise.allSettled([rpc(PU,PK,'print_live_report',{p_from:S.from,p_to:S.to}),rpc(MU,MK,'maint_log_printing',{p_from:S.from,p_to:S.to})]);if(n!==seq)return;
 if(a.status==='fulfilled'){S.d=a.value;S.at=Date.now();}else S.err='Could not load: '+a.reason.message;
 S.logErr=b.status!=='fulfilled';S.logs=S.logErr?[]:b.value;S.busy=false;draw();}
export function mountPrintLive(el,o={}){S.root=el;S.canSet=!!o.canSet;const td=prodDay(Date.now()+5.5*36e5);if(!S.to)S.from=S.to=td<START?START:td;clearInterval(S.timer);
 S.timer=setInterval(()=>{if(!el.isConnected)return clearInterval(S.timer);const f=document.activeElement;if(document.hidden||(f&&el.contains(f)&&/SELECT|INPUT/.test(f.tagName)))return;load(true);},3e5);
 draw();load();}
