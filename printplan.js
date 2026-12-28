/* Printing Plan (28-12-2026, v3): daily machine-wise printing plan from pending jobs.
   Jobs = Printing Buffer (boards ready) first, then jobs still pending at Corrugation.
   Machine: planner's pick > plan rules (shared order, on/off) > supervisor's last machine > approved BOM change > ERP BOM > auto.
   Order on each machine: Priority jobs first, then first-come from Corrugation; a later job with the SAME colour
   is pulled up right after (colour-wise planning). Speed = median boards/hour, last 45 days.
   Supabase: printing_plan(), printing_plan_done(), printing_plan_extra(items), print_plan_set, print_plan_prio_set, print_plan_rules_set. */
const URL_='https://axgyeppfrcmhwrpxztvv.supabase.co/rest/v1/rpc/',KEY_='sb_publishable_fVX7S1YB3Zank8FTUmlpXg_v0nkwLCT';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>Number(v)||0,fmt=v=>Math.round(num(v)).toLocaleString('en-IN');
async function rpc(fn,body){const r=await fetch(URL_+fn,{method:'POST',headers:{apikey:KEY_,Authorization:'Bearer '+KEY_,'Content-Type':'application/json'},body:JSON.stringify(body||{})});const t=await r.text();let j=null;try{j=t?JSON.parse(t):null}catch{}if(!r.ok)throw Error((j&&(j.message||j.hint))||('Server error '+r.status));return j;}

const JF='JF MACHINE',SM='SMARTTECH MACHINE',NW='NEW MACHINE',MC=[JF,SM,NW],SHORT={[JF]:'JF',[SM]:'SMARTTECH',[NW]:'NEW'};
const FALLBACK={[JF]:5000,[SM]:4000,[NW]:500};
const SRC={pick:'Planner',sup:'Supervisor (last time)',bom:'BOM change',erp:'ERP BOM',auto:'Auto'};
/* plan rules — first rule that matches decides the machine */
const RULES=[
 {id:'die',  m:JF,label:'Die item → JF',t:(j,s)=>!!s.die},
 {id:'cut',  m:NW,label:'Cut length above 2500 mm → NEW',t:(j,s)=>num(s.cut_mm)>2500},
 {id:'board',m:JF,label:'Printed board item → JF',t:(j,s)=>!!s.board},
 {id:'p3big',m:SM,label:'3 ply, 5000+ boards, height below 200 mm → SMARTTECH',t:(j,s)=>num(s.ply)===3&&num(j.pend_boards)>=5000&&num(s.h_mm)>0&&num(s.h_mm)<200},
 {id:'p3',   m:JF,label:'3 ply box → JF',t:(j,s)=>num(s.ply)===3},
 {id:'p5one',m:SM,label:'5 ply single colour → SMARTTECH',t:(j,s)=>num(s.ply)===5&&num(s.ncol)===1}];
const DEF_RULES={order:RULES.map(r=>r.id),off:[],colour:true};
const LS='pplan_cfg_v1';
const loadCfg=()=>{const d={hours:20,setup:20,same:10,start:'08:00'};try{return Object.assign(d,JSON.parse(localStorage.getItem(LS)||'{}'));}catch{return d;}};
const saveCfg=c=>{try{localStorage.setItem(LS,JSON.stringify(c));}catch{}};
const S={root:null,data:null,err:'',busy:false,cfg:loadCfg(),user:'',show:'all',rulesOpen:false,draft:null};

const hm=h=>{const m=Math.round(num(h)*60);return Math.floor(m/60)+'h '+String(m%60).padStart(2,'0')+'m';};
const clock=(start,h)=>{const[a,b]=String(start||'08:00').split(':').map(Number);let m=(a*60+(b||0))+Math.round(num(h)*60);const day=Math.floor(m/1440);m%=1440;return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')+(day?' (+'+day+'d)':'');};
const dd=s=>{if(!s)return '';const d=String(s).slice(0,10).split('-');return d.length===3?d[2]+'-'+d[1]+'-'+d[0]:s;};
const ageTxt=h=>h==null?'':h<1?Math.round(h*60)+' min':h<48?num(h).toFixed(1)+' h':(h/24).toFixed(1)+' days';
const speed=m=>{const s=S.data?.speeds?.[m];return s&&num(s.bph)>0?num(s.bph):FALLBACK[m];};
const normMc=v=>{v=String(v||'').toUpperCase();return v.includes('JF')?JF:v.includes('SMART')?SM:v.startsWith('NEW')?NW:'';};
const rulesCfg=()=>{const r=S.data?.rules&&typeof S.data.rules==='object'?S.data.rules:{};const order=[...(r.order||[]).filter(id=>RULES.some(x=>x.id===id)),...DEF_RULES.order.filter(id=>!(r.order||[]).includes(id))];return {order,off:r.off||[],colour:r.colour!==false};};
const specOf=j=>S.data?.spec?.[String(j.item||'').trim().toUpperCase()]||{};
const colKey=s=>String(s.colours||'').split(',').map(x=>x.trim().toLowerCase()).filter(Boolean).sort().join('+');
const prioOf=j=>num(S.data?.prio?.[j.wo]?.p);

function plan(){const d=S.data;if(!d)return null;const c=S.cfg,R=rulesCfg();
 const jobs=[...(d.buffer||[]).map(j=>({...j,status:'buffer',day:String(j.corr_end||'').slice(0,10)})),...(d.corr||[]).map(j=>({...j,status:'corr',day:String(j.plan_date||'9999')}))];
 const arr=(a,b)=>(a.status===b.status?0:a.status==='buffer'?-1:1)||a.day.localeCompare(b.day)||num(b.pallets)-num(a.pallets)||String(a.wo).localeCompare(String(b.wo));
 jobs.forEach(j=>{j.prio=prioOf(j);j.spec=specOf(j);j.ck=colKey(j.spec);});
 jobs.sort((a,b)=>((a.prio||99)-(b.prio||99))||arr(a,b));
 const load={};MC.forEach(m=>load[m]={h:0,list:[]});
 for(const j of jobs){const it=String(j.item||'').trim().toUpperCase(),k=d.machines?.[it]||{},pick=d.picks?.[j.wo];let m='',src='',rule='';
  if(pick&&normMc(pick.m)){m=normMc(pick.m);src='pick';}
  else{for(const id of R.order){if(R.off.includes(id))continue;const r=RULES.find(x=>x.id===id);if(r&&r.t(j,j.spec)){m=r.m;src='rule';rule=r.label;break;}}}
  if(!m){if(normMc(k.sup)){m=normMc(k.sup);src='sup';}else if(normMc(k.bom)){m=normMc(k.bom);src='bom';}else if(normMc(k.erp)){m=normMc(k.erp);src='erp';}
   else if(normMc(j.machine)===NW){m=NW;src='erp';}
   else{src='auto';m=(j.oversize||j.ptype==='Large'||num(j.board_l_ft)>6.5)?NW:(load[JF].h<=load[SM].h?JF:SM);}}
  const boards=num(j.pend_boards);load[m].h+=boards/speed(m)+num(c.setup)/60;load[m].list.push({...j,m,src,rule,boards});}
 /* sequence + times per machine */
 for(const m of MC){const L=load[m],pr=L.list.filter(j=>j.prio).sort((a,b)=>a.prio-b.prio||arr(a,b)),pool=L.list.filter(j=>!j.prio).sort(arr),out=[...pr];
  let last=pr.length?pr[pr.length-1].ck:'';
  while(pool.length){let i=0;if(R.colour&&last){const k=pool.findIndex(x=>x.ck&&x.ck===last&&(x.status==='buffer'||pool[0].status==='corr'));if(k>0){i=k;pool[k].pulled=true;}}const x=pool.splice(i,1)[0];out.push(x);last=x.ck;}
  let t=0,prev='';L.list=out.map(j=>{const same=R.colour&&j.ck&&j.ck===prev,setup=(same?num(c.same):num(c.setup))/60,run=j.boards/speed(m),from=t;t+=setup+run;prev=j.ck;return {...j,same,run,tot:setup+run,from,to:t,today:from<num(c.hours)};});L.h=t;}
 return load;}

function statusTxt(j){if(j.status==='corr')return '<span class="pp-tag pp-corr">Corrugation pending'+(j.plan_date?' · plan '+esc(dd(j.plan_date)):'')+'</span>';
 return '<span class="pp-tag '+(num(j.age_h)>=24?'pp-old':'pp-buf')+'">'+(j.started?'Started · ':'In buffer · ')+esc(ageTxt(j.age_h))+'</span>';}
function specTxt(j){const s=j.spec||{},a=[];if(s.ply)a.push(s.ply+' ply');if(s.h_mm)a.push('H '+fmt(s.h_mm));if(s.cut_mm)a.push('Cut '+fmt(s.cut_mm));
 let h=a.length?'<div class="pp-s">'+esc(a.join(' · '))+'</div>':'';
 if(s.die)h+='<span class="pp-chip pp-die" title="'+esc(s.die_txt||'')+'">Die</span>';if(s.board)h+='<span class="pp-chip">Board</span>';
 h+=s.colours?'<span class="pp-chip pp-col">'+esc(s.colours)+(s.ncol?' ('+s.ncol+')':'')+'</span>':(S.data?.spec?'<span class="pp-chip pp-unk">Colour not known</span>':'');
 if(j.same)h+='<span class="pp-chip pp-same">Same colour</span>';if(j.pulled)h+='<span class="pp-chip pp-same">Pulled up (same colour)</span>';return h;}

function doneRows(m){const d=S.data?.done;if(!d)return [];return d.filter(x=>m?normMc(x.machine)===m:!normMc(x.machine));}
function doneTable(list,title){if(!list.length)return '';
 return `<div class="pp-dh">${title} <span>(${list.length} entries · ${fmt(list.reduce((a,x)=>a+num(x.qty)/Math.max(1,num(x.ups)),0))} boards)</span></div><div class="pp-wrap"><table class="pp-t pp-done"><thead><tr><th>JC / WO</th><th>Customer · Item</th><th class="r">Qty (box)</th><th class="r">Plan</th><th>Date</th><th>Start – End</th><th>ERP</th></tr></thead><tbody>
 ${list.map(x=>`<tr><td><b>JC ${esc(x.jc)}</b><div class="pp-s">${esc(x.wo)}</div></td><td>${esc(x.customer)}<div class="pp-s">${esc(x.item)} · ${esc(x.model)}</div></td><td class="r">${fmt(x.qty)}</td><td class="r">${x.plan?fmt(x.plan):''}</td><td>${esc(x.pdate)}</td><td><b>${esc(x.start)} – ${esc(x.end)}</b></td><td><span class="pp-tag ${x.erp==='Submitted'?'pp-buf':'pp-corr'}">${esc(x.erp||'Pending')}</span></td></tr>`).join('')}</tbody></table></div>`;}

function machineTable(m,L){const c=S.cfg,list=L.list.filter(j=>S.show==='all'||j.today);
 const today=L.list.filter(j=>j.today),tb=today.reduce((a,j)=>a+j.boards,0),tp=today.reduce((a,j)=>a+num(j.pallets),0),th=today.reduce((a,j)=>a+j.tot,0);
 let h=`<div class="pp-card"><div class="pp-mh"><h3>${esc(m)}</h3><span>Speed ${fmt(speed(m))} boards/h${S.data?.speeds?.[m]?' (last 45 days, '+S.data.speeds[m].n+' entries)':' (default)'}</span>
  <span class="pp-k">Today: <b>${today.length}</b> jobs · <b>${fmt(tb)}</b> boards · <b>${fmt(tp)}</b> pallets · <b>${hm(Math.min(th,99))}</b>${L.h>num(c.hours)?' · <b class="pp-red">'+hm(L.h-num(c.hours))+' spills to next day</b>':''}</span></div>`;
 const dn=doneTable(doneRows(m),'✓ Completed — last 36 hours');if(!list.length)return h+'<div class="pp-empty">No pending jobs for this machine.</div>'+dn+'</div>';
 h+=`<div class="pp-wrap"><table class="pp-t"><thead><tr><th>#</th><th>Priority</th><th>JC / WO</th><th>Customer · Item</th><th class="r">Boards</th><th class="r">Pallets</th><th>Status</th><th>Machine</th><th class="r">Time</th><th>Start – End</th></tr></thead><tbody>`;
 list.forEach((j,i)=>{h+=`<tr class="${j.today?'':'pp-next'} ${j.prio?'pp-pri':''}"><td>${i+1}</td>
  <td><select class="pp-pr" data-wo="${esc(j.wo)}"><option value="0">—</option>${[1,2,3,4,5].map(p=>`<option value="${p}"${p===j.prio?' selected':''}>${p===1?'1 Urgent':p}</option>`).join('')}</select></td>
  <td><b>JC ${esc(j.jc)}</b><div class="pp-s">${esc(j.wo)}</div></td>
  <td>${esc(j.customer)}<div class="pp-s">${esc(j.item)} · ${esc(j.model)}</div>${specTxt(j)}</td><td class="r">${fmt(j.boards)}${num(j.ups)>1?'<div class="pp-s">'+fmt(j.pend_box)+' box</div>':''}</td>
  <td class="r">${fmt(j.pallets)}${j.ptype?'<div class="pp-s">'+esc(j.ptype)+'</div>':''}</td><td>${statusTxt(j)}</td>
  <td><select class="pp-sel" data-wo="${esc(j.wo)}">${MC.map(x=>`<option value="${x}"${x===j.m?' selected':''}>${SHORT[x]}</option>`).join('')}</select><div class="pp-s">${esc(j.src==='rule'?'Rule: '+j.rule:SRC[j.src])}</div></td>
  <td class="r">${hm(j.tot)}</td><td>${clock(c.start,j.from)} – ${clock(c.start,j.to)}${j.today?'':'<div class="pp-s pp-red">next day</div>'}</td></tr>`;});
 return h+'</tbody></table></div>'+dn+'</div>';}

function rulesPanel(){const R=S.draft||rulesCfg();
 return `<div class="pp-card pp-rules"><h3>Plan rules (shared for everyone)</h3><p class="pp-s">The first rule that matches a job decides its machine. Use ↑ ↓ to change the order, untick to switch a rule off. A machine you pick in the Machine dropdown always wins over the rules.</p>
 <ol>${R.order.map((id,i)=>{const r=RULES.find(x=>x.id===id);return `<li><label><input type="checkbox" class="pp-ron" data-id="${id}"${R.off.includes(id)?'':' checked'}> ${esc(r.label)}</label> <button type="button" class="pp-mini" data-up="${i}"${i?'':' disabled'}>↑</button><button type="button" class="pp-mini" data-dn="${i}"${i<R.order.length-1?'':' disabled'}>↓</button></li>`;}).join('')}</ol>
 <label class="pp-cb"><input type="checkbox" id="ppColour"${R.colour?' checked':''}> Colour-wise planning: after a job, pull up a later job with the same colour (first-come order otherwise)</label>
 <div class="pp-rb"><button type="button" class="pp-btn pp-main" id="ppRSave">Save rules</button><button type="button" class="pp-btn" id="ppRReset">Default order</button><button type="button" class="pp-btn" id="ppRClose">Close</button></div></div>`;}

function html(){const d=S.data,c=S.cfg;
 const head=`<div class="pp-top"><h2>Printing Plan</h2><span class="pp-sub">Daily plan for JF / SMARTTECH / NEW from pending jobs — priority first, then first-come from Corrugation, same colour together</span></div>`;
 if(S.err)return head+`<div class="pp-card pp-err">Could not load: ${esc(S.err)} <button type="button" class="pp-btn" id="ppLoad">Try again</button></div>`;
 if(!d)return head+'<div class="pp-card">Loading…</div>';
 const L=plan(),all=MC.flatMap(m=>L[m].list),bufJ=all.filter(j=>j.status==='buffer'),corrJ=all.filter(j=>j.status==='corr'),auto=all.filter(j=>j.src==='auto').length,noCol=all.filter(j=>!j.ck).length;
 let h=head+`<div class="pp-fresh">Plan date <b>${esc(dd(d.today))}</b> · updated ${esc(String(d.now||'').slice(11))} · last Printing entry <b>${esc(dd(d.last_print))} ${esc(String(d.last_print||'').slice(11))}</b></div>
 <div class="pp-bar"><label>Hours per machine per day <input id="ppHours" type="number" min="1" max="24" step="0.5" value="${esc(c.hours)}"></label>
  <label>Setup per job (min) <input id="ppSetup" type="number" min="0" max="120" step="5" value="${esc(c.setup)}"></label>
  <label>Setup, same colour (min) <input id="ppSame" type="number" min="0" max="120" step="5" value="${esc(c.same)}"></label>
  <label>Start time <input id="ppStart" type="time" value="${esc(c.start)}"></label>
  <label>Show <select id="ppShow"><option value="all"${S.show==='all'?' selected':''}>All pending</option><option value="today"${S.show==='today'?' selected':''}>Today only</option></select></label>
  <button type="button" class="pp-btn" id="ppLoad">${S.busy?'Loading…':'Refresh'}</button><button type="button" class="pp-btn" id="ppRules">Plan rules</button><button type="button" class="pp-btn pp-main" id="ppPrint">Print A4 plan sheet</button></div>`;
 if(S.rulesOpen)h+=rulesPanel();
 h+=`<div class="pp-kpis"><div class="pp-kc"><b>${bufJ.length}</b><span>jobs in buffer · ${fmt(bufJ.reduce((a,j)=>a+num(j.pallets),0))} pallets</span></div>
  <div class="pp-kc"><b>${corrJ.length}</b><span>jobs pending at Corrugation</span></div><div class="pp-kc" style="border-top-color:#1e6b35"><b>${d.done?d.done.length:'—'}</b><span>printing entries completed · last 36 h</span></div>
  ${MC.map(m=>`<div class="pp-kc"><b>${hm(Math.min(L[m].h,999))}</b><span>${SHORT[m]} load · ${L[m].list.length} jobs</span></div>`).join('')}</div>`;
 if(!d.spec)h+='<div class="pp-note pp-red">Plan rules and colours need the SQL file Printing_Plan_Rules.sql to be run once.</div>';
 else if(noCol)h+=`<div class="pp-note">${noCol} job(s): colour not read from the ERP BOM yet — the Admin PC BOM sync reads it (planned items first). Until then these jobs stay in first-come order.</div>`;
 if(auto)h+=`<div class="pp-note">${auto} job(s) matched no rule and have no machine history — machine was picked automatically (big boards → NEW, others → JF/SMARTTECH by load).</div>`;
 h+=MC.map(m=>machineTable(m,L[m])).join('');const nm=doneRows('');if(nm.length)h+=`<div class="pp-card">${doneTable(nm,'✓ Completed — machine not selected in the app')}</div>`;if(d.done===null)h+='<div class="pp-note">Completed jobs list needs the SQL file Printing_Plan_Done.sql to be run once.</div>';
 h+=`<div class="pp-note">Order on each machine: Priority 1, 2, 3… first; then first-come from Corrugation (same day → more pallets first); a later job with the same colour is pulled up right after. Time = boards ÷ machine speed + setup. Grey rows don't fit in today's hours.</div>`;
 return h;}

function printSheet(){const L=plan();if(!L)return;const c=S.cfg,d=S.data;
 const pages=MC.map(m=>{const list=L[m].list.filter(j=>j.today);if(!list.length)return '';
  return `<section><h1>Printing Plan — ${SHORT[m]} — ${esc(dd(d.today))}</h1><p>Start ${esc(c.start)} · ${list.length} jobs · ${fmt(list.reduce((a,j)=>a+j.boards,0))} boards · Speed ${fmt(speed(m))} boards/h</p>
  <table><thead><tr><th>#</th><th>JC</th><th>WO</th><th>Customer</th><th>Item</th><th>Colour</th><th>Boards</th><th>Pallets</th><th>Status</th><th>Plan time</th><th>Actual qty</th><th>Start</th><th>End</th><th>Remarks</th></tr></thead><tbody>
  ${list.map((j,i)=>`<tr><td>${i+1}${j.prio?' <b>P'+j.prio+'</b>':''}</td><td><b>${esc(j.jc)}</b></td><td>${esc(j.wo)}</td><td>${esc(String(j.customer||'').slice(0,26))}</td><td>${esc(j.item)}<br><small>${esc(String(j.model||'').slice(0,38))}</small></td><td>${esc(j.spec?.colours||'')}</td><td>${fmt(j.boards)}</td><td>${fmt(j.pallets)}</td><td>${j.status==='corr'?'Corr. pending':'In buffer'}</td><td>${clock(c.start,j.from)}–${clock(c.start,j.to)}</td><td></td><td></td><td></td><td></td></tr>`).join('')}
  </tbody></table><div class="sig"><span>Prepared by: ____________</span><span>Supervisor: ____________</span><span>Printing incharge: ____________</span></div></section>`;}).join('');
 const w=window.open('','_blank');if(!w){alert('Please allow pop-ups to print the plan sheet.');return;}
 w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Printing Plan ${esc(dd(d.today))}</title><style>
 @page{size:A4 landscape;margin:10mm}body{font-family:Arial,sans-serif;color:#000;margin:0}section{page-break-after:always}section:last-child{page-break-after:auto}
 h1{font-size:18px;margin:0 0 2px}p{margin:0 0 8px;font-size:12px}table{width:100%;border-collapse:collapse;font-size:11px}th,td{border:1px solid #444;padding:4px 5px;vertical-align:top}
 th{background:#e6e6e6}td:nth-child(n+11){min-width:52px}small{color:#333}.sig{display:flex;justify-content:space-between;margin-top:22px;font-size:12px}</style></head><body>${pages||'<p>No jobs planned for today.</p>'}</body></html>`);
 w.document.close();setTimeout(()=>{w.focus();w.print();},400);}

function bind(){const r=S.root;
 r.querySelector('#ppLoad')?.addEventListener('click',load);
 r.querySelector('#ppPrint')?.addEventListener('click',printSheet);
 r.querySelector('#ppRules')?.addEventListener('click',()=>{S.rulesOpen=!S.rulesOpen;S.draft=null;draw();});
 const upd=()=>{S.cfg={hours:num(r.querySelector('#ppHours').value)||20,setup:num(r.querySelector('#ppSetup').value),same:num(r.querySelector('#ppSame').value),start:r.querySelector('#ppStart').value||'08:00'};saveCfg(S.cfg);draw();};
 ['#ppHours','#ppSetup','#ppSame','#ppStart'].forEach(s=>r.querySelector(s)?.addEventListener('change',upd));
 r.querySelector('#ppShow')?.addEventListener('change',e=>{S.show=e.target.value;draw();});
 r.querySelectorAll('.pp-sel').forEach(s=>s.addEventListener('change',async e=>{const wo=e.target.dataset.wo,m=e.target.value;e.target.disabled=true;
  try{const res=await rpc('print_plan_set',{p_wo:wo,p_machine:m,p_by:S.user||''});if(res&&res.ok===false)throw Error(res.err);S.data.picks=S.data.picks||{};S.data.picks[wo]={m,by:S.user};draw();}
  catch(err){alert('Could not save: '+err.message);e.target.disabled=false;}}));
 r.querySelectorAll('.pp-pr').forEach(s=>s.addEventListener('change',async e=>{const wo=e.target.dataset.wo,p=num(e.target.value);e.target.disabled=true;
  try{const res=await rpc('print_plan_prio_set',{p_wo:wo,p_prio:p,p_by:S.user||''});if(res&&res.ok===false)throw Error(res.err);S.data.prio=S.data.prio||{};if(p)S.data.prio[wo]={p,by:S.user};else delete S.data.prio[wo];draw();}
  catch(err){alert('Could not save priority: '+err.message+(/print_plan_prio_set/.test(err.message)?' — run Printing_Plan_Rules.sql once.':''));e.target.disabled=false;}}));
 /* rules panel */
 const D=()=>S.draft||(S.draft=JSON.parse(JSON.stringify(rulesCfg())));
 r.querySelectorAll('.pp-ron').forEach(cb=>cb.addEventListener('change',e=>{const d=D(),id=e.target.dataset.id;d.off=d.off.filter(x=>x!==id);if(!e.target.checked)d.off.push(id);}));
 r.querySelectorAll('[data-up]').forEach(b=>b.addEventListener('click',()=>{const d=D(),i=+b.dataset.up;[d.order[i-1],d.order[i]]=[d.order[i],d.order[i-1]];draw();}));
 r.querySelectorAll('[data-dn]').forEach(b=>b.addEventListener('click',()=>{const d=D(),i=+b.dataset.dn;[d.order[i+1],d.order[i]]=[d.order[i],d.order[i+1]];draw();}));
 r.querySelector('#ppColour')?.addEventListener('change',e=>{D().colour=e.target.checked;});
 r.querySelector('#ppRReset')?.addEventListener('click',()=>{S.draft=JSON.parse(JSON.stringify(DEF_RULES));draw();});
 r.querySelector('#ppRClose')?.addEventListener('click',()=>{S.rulesOpen=false;S.draft=null;draw();});
 r.querySelector('#ppRSave')?.addEventListener('click',async e=>{const d=D();e.target.disabled=true;
  try{const res=await rpc('print_plan_rules_set',{p_rules:d,p_by:S.user||''});if(res&&res.ok===false)throw Error(res.err);S.data.rules=d;S.draft=null;S.rulesOpen=false;draw();}
  catch(err){alert('Could not save rules: '+err.message);e.target.disabled=false;}});}

function draw(){if(!S.root)return;S.root.innerHTML=html();bind();}
async function load(){if(S.busy)return;S.busy=true;S.err='';draw();
 try{const [p,dn]=await Promise.all([rpc('printing_plan',{}),rpc('printing_plan_done',{}).catch(()=>null)]);p.done=Array.isArray(dn)?dn:null;
  const items=[...new Set([...(p.buffer||[]),...(p.corr||[])].map(j=>String(j.item||'').trim().toUpperCase()).filter(Boolean))];
  try{const x=await rpc('printing_plan_extra',{p_items:items});p.spec=x?.spec||{};p.prio=x?.prio||{};p.rules=x?.rules||null;}catch{p.spec=null;p.prio={};p.rules=null;}
  S.data=p;}catch(e){S.err=e.message;}S.busy=false;draw();}

const CSS=`.pp-root{max-width:1500px;color:#1f2d3a}.pp-top{display:flex;flex-wrap:wrap;align-items:baseline;gap:10px;margin:4px 0 8px}.pp-top h2{margin:0}.pp-sub{color:#5d6b74;font-size:13px}
.pp-card{background:#fff;border-radius:14px;padding:14px 16px;box-shadow:0 1px 3px rgba(0,0,0,.08);margin:12px 0}.pp-err{border-left:4px solid #d32f2f;color:#8e1b1b}
.pp-fresh{font-size:13px;color:#43515a;margin:0 0 10px}.pp-bar{display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end;margin:0 0 10px}.pp-bar label{display:flex;flex-direction:column;font-size:12px;color:#5d6b74;gap:3px}
.pp-bar input,.pp-bar select{padding:7px;border:1px solid #d5dde5;border-radius:8px;min-width:90px}.pp-btn{padding:8px 14px;border:1px solid #c9d3dc;border-radius:8px;background:#fff;cursor:pointer;font-weight:600}
.pp-main{background:#b5490f;color:#fff;border-color:#b5490f}.pp-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px}.pp-kc{background:#fff;border-radius:12px;padding:12px 14px;box-shadow:0 1px 3px rgba(0,0,0,.08);border-top:4px solid #1f4e78;display:flex;flex-direction:column}
.pp-kc b{font-size:22px}.pp-kc span{color:#5d6b74;font-size:12.5px}.pp-mh{display:flex;flex-wrap:wrap;gap:6px 14px;align-items:baseline;margin-bottom:8px}.pp-mh h3{margin:0;color:#1f4e78}.pp-mh span{font-size:12.5px;color:#5d6b74}.pp-k{color:#1f2d3a!important}
.pp-wrap{overflow-x:auto}.pp-t{width:100%;border-collapse:collapse;font-size:13px}.pp-t th{background:#f3e5d8;text-align:left;padding:8px;font-size:12px;white-space:nowrap}.pp-t td{border-top:1px solid #eef1f4;padding:7px 8px;vertical-align:top}
.pp-t .r{text-align:right}.pp-s{color:#6b7780;font-size:11.5px}.pp-next td{background:#f6f7f8;color:#7a858d}.pp-pri td{background:#fff6e5}.pp-tag{display:inline-block;border-radius:8px;padding:2px 8px;font-size:12px;font-weight:600;white-space:nowrap}
.pp-buf{background:#e6f2ea;color:#1e6b35}.pp-old{background:#fde8e8;color:#b42318}.pp-corr{background:#eef1fb;color:#3949ab}.pp-sel,.pp-pr{padding:4px;border:1px solid #d5dde5;border-radius:6px}
.pp-chip{display:inline-block;margin:3px 4px 0 0;border-radius:6px;padding:1px 7px;font-size:11.5px;font-weight:600;background:#eef1f4;color:#43515a}.pp-die{background:#fde8e8;color:#b42318}.pp-col{background:#e8f0fe;color:#1a56b4}.pp-unk{background:#f6f7f8;color:#98a2a9;font-weight:400}.pp-same{background:#e6f2ea;color:#1e6b35}
.pp-rules h3{margin:0 0 4px;color:#1f4e78}.pp-rules ol{margin:8px 0;padding-left:22px}.pp-rules li{margin:5px 0}.pp-mini{margin-left:4px;padding:1px 8px;border:1px solid #c9d3dc;border-radius:6px;background:#fff;cursor:pointer}.pp-cb{display:block;margin:8px 0;font-size:13px}.pp-rb{display:flex;gap:8px;flex-wrap:wrap}
.pp-red{color:#c62828!important}.pp-empty{color:#6b7780;padding:10px}.pp-note{color:#5d6b74;font-size:12.5px;margin:10px 2px}.pp-dh{margin:14px 0 6px;font-weight:700;color:#1e6b35}.pp-dh span{font-weight:400;color:#5d6b74;font-size:12.5px}.pp-done th{background:#e6f2ea}`;
export function mountPrintPlan(el,opts){if(!el)return;S.root=el;S.user=(opts&&opts.user)||'';el.classList.add('pp-root');
 if(!document.getElementById('ppCss')){const st=document.createElement('style');st.id='ppCss';st.textContent=CSS;document.head.appendChild(st);}
 draw();load();}
