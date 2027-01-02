/* Printing Plan (28-12-2026, v3): daily machine-wise printing plan from pending jobs.
   Jobs = Printing Buffer (boards ready) first, then jobs still pending at Corrugation.
   Machine: planner's pick > machine size limits (31-12-2026) > plan rules (shared order, on/off) > supervisor's last machine > approved BOM change > ERP BOM > auto.
   Order on each machine: Priority jobs first, then colour groups with the least ink change (see colourOrder). Speed = median boards/hour, last 45 days.
   Supabase: printing_plan(), printing_plan_done(), printing_plan_extra(items), print_plan_set, print_plan_prio_set, print_plan_rules_set. */
const URL_='https://axgyeppfrcmhwrpxztvv.supabase.co/rest/v1/rpc/',KEY_='sb_publishable_fVX7S1YB3Zank8FTUmlpXg_v0nkwLCT';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>Number(v)||0,fmt=v=>Math.round(num(v)).toLocaleString('en-IN');
async function rpc(fn,body){const r=await fetch(URL_+fn,{method:'POST',headers:{apikey:KEY_,Authorization:'Bearer '+KEY_,'Content-Type':'application/json'},body:JSON.stringify(body||{})});const t=await r.text();let j=null;try{j=t?JSON.parse(t):null}catch{}if(!r.ok)throw Error((j&&(j.message||j.hint))||('Server error '+r.status));return j;}

const JF='JF MACHINE',SM='SMARTTECH MACHINE',NW='NEW MACHINE',MC=[JF,SM,NW],SHORT={[JF]:'JF',[SM]:'SMARTTECH',[NW]:'NEW'};
const FALLBACK={[JF]:5000,[SM]:4000,[NW]:500};
const SRC={pick:'Planner',sup:'Supervisor (last time)',bom:'BOM change',erp:'ERP BOM',auto:'Auto'};
/* Machine limits given by the Plant Head (02-01-2027, after talking to the supervisor). Size = joint flap + 2 x (L + W) (the printing/creasing size in the route card remark), flap = longest flap.
   JF and SMARTTECH: size up to 2450 mm; flap up to 310 mm on both, but from 271 mm the box height has to be checked (no fixed height limit given yet, so the plan shows a note). NEW: size above 2450 up to 3500 mm, flap up to 480 mm.
   Above the limits of NEW the job is done by hand: it is listed under MANUAL and takes no machine time. */
const LIM={[JF]:{size:2450,flap:310},[SM]:{size:2450,flap:310},[NW]:{size:3500,flap:480}};
const why=(s,m)=>{const a=num(s.cut_mm),f=num(s.flap_mm),L=LIM[m];return a>L.size?`Size ${fmt(a)} mm is above ${fmt(L.size)}`:f>L.flap?`Flap ${fmt(f)} mm is above ${L.flap}`:'';};
/* machine forced by the limits: NEW when neither JF nor SMARTTECH can take it, JF when only SMARTTECH cannot */
const limOf=s=>why(s,JF)?{m:NW,t:why(s,JF)+' → NEW'}:why(s,SM)?{m:JF,t:why(s,SM)+' (SMARTTECH) → JF'}:null;
const inLim=s=>num(s.cut_mm)>0&&s.flap_mm!=null&&!why(s,JF);
/* long flap on JF / SMARTTECH: planner checks the height */
const FLAP_CHECK=270;
const hNote=j=>{const s=j.spec||{},f=num(s.flap_mm),h=num(s.h_mm);return j.m!==NW&&f>FLAP_CHECK&&!why(s,j.m)?`Check height: ${h?fmt(h)+' mm, flap '+fmt(f)+' mm, sheet '+fmt(h+2*f)+' mm':'not known, flap '+fmt(f)+' mm'}`:'';};
/* warning when the chosen machine cannot take the job */
const limWarn=j=>{const s=j.spec||{},w=why(s,j.m);return !w?'':j.m===NW?w+': above the limit of NEW, should be MANUAL':w+', too big for '+SHORT[j.m];};
/* plan rules — first rule that matches decides the machine */
const RULES=[
 {id:'die',  m:JF,label:'Die item → JF',t:(j,s)=>!!s.die},
 {id:'plain',m:SM,label:'Board item without printing (only creasing), size up to 2450 mm → SMARTTECH',t:(j,s)=>!!s.board&&plainOf(s)&&num(s.cut_mm)>0&&num(s.cut_mm)<=LIM[SM].size},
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
// one ink, many spellings in the ERP BOM: "Ashirvad-Red" = "Ashirvad -Red" = "Ashirvad Red", "Std Black" = "Black"
const inkName=x=>String(x||'').toLowerCase().replace(/[.\-_]+/g,' ').replace(/\s+/g,' ').trim().replace(/^(std|standard) /,'').replace(/\bgeen\b/,'green');
const colKey=s=>[...new Set(String(s.colours||'').split(',').map(inkName).filter(Boolean))].sort().join('+');
const prioOf=j=>num(S.data?.prio?.[j.wo]?.p);

/* ---- colour-wise order (31-12-2026) ----
   A machine has 2 ink units. Same colours stay together; the next colour group is the one that needs the fewest new inks
   (Black -> Black + Green keeps Black). A named shade (Iron-Black) is a different ink from Black, but comes next to it. */
const FAMILY=['black','red','blue','green','yellow','orange','brown','purple','violet','pink','white','grey','gray'];
const famOf=k=>FAMILY.find(f=>String(k||'').includes(f))||String(k||'');
const plainOf=s=>/^no printing$/i.test(String(s?.colours||'').trim());
const inksOf=c=>/^no printing$/i.test(String(c||'').trim())?[]:[...new Set(String(c||'').split(',').map(inkName).filter(Boolean))];
function putOn(units,inks){const u=[...units],fresh=[];let cost=0;const todo=inks.filter(k=>!u.includes(k)),keep=new Set(inks.filter(k=>u.includes(k)));
 for(const k of todo){let i=u.findIndex(x=>x&&!keep.has(x)&&famOf(x)===famOf(k)),near=i>=0;if(i<0)i=u.findIndex(x=>!x);if(i<0)i=u.findIndex(x=>!keep.has(x));if(i<0)i=0;cost+=near?.6:1;u[i]=k;keep.add(k);fresh.push(k);}
 return {units:u,fresh,cost};}
function colourOrder(pool,start,arr){const G=new Map();for(const j of pool){const k=j.plain?'~plain':j.ck||'~unknown';if(!G.has(k))G.set(k,{k,jobs:[],inks:j.inks});G.get(k).jobs.push(j);}
 const all=[...G.values()];all.forEach(g=>{g.jobs.sort(arr);g.ready=g.jobs.some(j=>j.status==='buffer');});
 const ink=all.filter(g=>g.k[0]!=='~'),tail=all.filter(g=>g.k[0]==='~').sort((a,b)=>(b.ready-a.ready)||a.k.localeCompare(b.k));
 // try every first group, go on with the cheapest next one, keep the order with the least washing. Colours with boards ready come before colours that wait for Corrugation.
 const walk=first=>{let left=[...ink],u=start,cost=0,out=[],g=first;while(g){const p=putOn(u,g.inks);u=p.units;cost+=p.cost;out.push(g);left=left.filter(x=>x!==g);
   const tier=left.some(x=>x.ready)?left.filter(x=>x.ready):left;g=tier.map(x=>({x,c:putOn(u,x.inks).cost})).sort((a,b)=>a.c-b.c||arr(a.x.jobs[0],b.x.jobs[0]))[0]?.x;}return {out,cost};};
 const firsts=ink.some(g=>g.ready)?ink.filter(g=>g.ready):ink;let best=null;for(const f of [...firsts].sort((a,b)=>arr(a.jobs[0],b.jobs[0]))){const w=walk(f);if(!best||w.cost<best.cost-1e-9)best=w;}
 return [...(best?best.out:[]),...tail].flatMap(g=>g.jobs);}
const doneAt=x=>{const p=String(x.pdate||'').split('-');if(p.length!==3)return 0;const iso=p[0].length===4?p.join('-'):[p[2],p[1],p[0]].join('-');return Date.parse(iso+'T'+String(x.end||'00:00').padStart(5,'0')+':00Z')+(String(x.end)<String(x.start)?864e5:0)||0;};
function lastPrinted(m){const l=(S.data?.done||[]).filter(x=>normMc(x.machine)===m).map(x=>({at:doneAt(x),jc:x.jc,colours:specOf(x).colours||''})).filter(x=>inksOf(x.colours).length).sort((a,b)=>b.at-a.at);return l[0]||null;}
const SW={black:'#222',red:'#d32f2f',blue:'#1565c0',green:'#2e7d32',yellow:'#fbc02d',orange:'#ef6c00',brown:'#6d4c41',purple:'#6a1b9a',violet:'#6a1b9a',pink:'#ec407a',white:'#fff',grey:'#9e9e9e',gray:'#9e9e9e'};
const dots=c=>inksOf(c).map(k=>`<i class="pp-dot" style="background:${SW[famOf(k)]||'#b0bec5'}"></i>`).join('');
const cap=k=>k.replace(/(^|[\s-])\S/g,x=>x.toUpperCase());
/* heading of a colour group */
function grpInfo(list,i){const j=list[i];if(i&&list[i-1].grp===j.grp)return null;const g=list.filter(x=>x.grp===j.grp);return {name:j.plain?'No printing':j.spec.colours||'Colour not known',colours:j.plain?'':j.spec.colours,n:g.length,boards:g.reduce((a,x)=>a+x.boards,0),fresh:j.fresh};}

function plan(){const d=S.data;if(!d)return null;const c=S.cfg,R=rulesCfg();
 const jobs=[...(d.buffer||[]).map(j=>({...j,status:'buffer',day:String(j.corr_end||'').slice(0,10)})),...(d.corr||[]).map(j=>({...j,status:'corr',day:String(j.plan_date||'9999')}))];
 const arr=(a,b)=>(a.status===b.status?0:a.status==='buffer'?-1:1)||a.day.localeCompare(b.day)||num(b.pallets)-num(a.pallets)||String(a.wo).localeCompare(String(b.wo));
 jobs.forEach(j=>{j.prio=prioOf(j);j.spec=specOf(j);j.plain=plainOf(j.spec);j.inks=inksOf(j.spec.colours);j.ck=j.plain?'':colKey(j.spec);});
 jobs.sort((a,b)=>((a.prio||99)-(b.prio||99))||arr(a,b));
 const load={manual:[]};MC.forEach(m=>load[m]={h:0,list:[]});
 for(const j of jobs){const it=String(j.item||'').trim().toUpperCase(),k=d.machines?.[it]||{},pick=d.picks?.[j.wo];let m='',src='',rule='';
  if(pick&&normMc(pick.m)){m=normMc(pick.m);src='pick';}
  else if(why(j.spec,NW)){load.manual.push({...j,m:'',src:'manual',rule:why(j.spec,NW),boards:num(j.pend_boards)});continue;}
  else if(limOf(j.spec)){const x=limOf(j.spec);m=x.m;src='limit';rule=x.t;}
  else{for(const id of R.order){if(R.off.includes(id))continue;const r=RULES.find(x=>x.id===id);if(r&&r.t(j,j.spec)){m=r.m;src='rule';rule=r.label;break;}}}
  const ok=v=>normMc(v)&&!(normMc(v)===NW&&inLim(j.spec));
  if(!m){if(ok(k.sup)){m=normMc(k.sup);src='sup';}else if(ok(k.bom)){m=normMc(k.bom);src='bom';}else if(ok(k.erp)){m=normMc(k.erp);src='erp';}
   else if(ok(j.machine)&&normMc(j.machine)===NW){m=NW;src='erp';}
   else{src='auto';m=!inLim(j.spec)&&(j.oversize||j.ptype==='Large'||num(j.board_l_ft)>6.5)?NW:(load[JF].h<=load[SM].h?JF:SM);}}
  const boards=num(j.pend_boards);load[m].h+=boards/speed(m)+num(c.setup)/60;load[m].list.push({...j,m,src,rule,boards});}
 /* sequence + times per machine */
 for(const m of MC){const L=load[m],pr=L.list.filter(j=>j.prio).sort((a,b)=>a.prio-b.prio||arr(a,b)),pool=L.list.filter(j=>!j.prio).sort(arr);
  const last=lastPrinted(m);L.last=last;let U=[...inksOf(last?.colours),null,null].slice(0,2);
  const out=[...pr];if(R.colour){for(const j of pr)U=putOn(U,j.inks).units;out.push(...colourOrder(pool,U,arr));}else out.push(...pool);
  let t=0,g=0,prevKey=null;U=[...inksOf(last?.colours),null,null].slice(0,2);L.changes=0;
  L.list=out.map(j=>{const p=putOn(U,j.inks);U=p.units;const same=R.colour&&!p.fresh.length&&(j.ck||j.plain),setup=(same?num(c.same):num(c.setup))/60,run=j.boards/speed(m),from=t;t+=setup+run;const key=j.plain?'~plain':j.ck||'~unknown';if(key!==prevKey){g++;prevKey=key;}L.changes+=p.fresh.length?1:0;return {...j,same,fresh:p.fresh,grp:g,run,tot:setup+run,from,to:t,today:from<num(c.hours)};});L.h=t;}
 return load;}

function statusTxt(j){if(j.status==='corr')return '<span class="pp-tag pp-corr">Corrugation pending'+(j.plan_date?' · plan '+esc(dd(j.plan_date)):'')+'</span>';
 return '<span class="pp-tag '+(num(j.age_h)>=24?'pp-old':'pp-buf')+'">'+(j.started?'Started · ':'In buffer · ')+esc(ageTxt(j.age_h))+'</span>';}
function specTxt(j){const s=j.spec||{},a=[];if(s.ply)a.push(s.ply+' ply');if(s.h_mm)a.push('H '+fmt(s.h_mm));if(s.cut_mm)a.push('Size '+fmt(s.cut_mm));if(s.flap_mm!=null)a.push(num(s.flap_mm)?'Flap '+fmt(s.flap_mm):'No flap');
 let h=a.length?'<div class="pp-s">'+esc(a.join(' · '))+'</div>':'';
 if(s.die)h+='<span class="pp-chip pp-die" title="'+esc(s.die_txt||'')+'">Die</span>';if(s.board)h+='<span class="pp-chip">Board</span>';
 h+=s.colours?'<span class="pp-chip pp-col">'+esc(s.colours)+(s.ncol?' ('+s.ncol+')':'')+'</span>':(S.data?.spec?'<span class="pp-chip pp-unk">Colour not known</span>':'');
 return h;}

function doneRows(m){const d=S.data?.done;if(!d)return [];return d.filter(x=>m?normMc(x.machine)===m:!normMc(x.machine));}
function doneTable(list,title){if(!list.length)return '';
 return `<div class="pp-dh">${title} <span>(${list.length} entries · ${fmt(list.reduce((a,x)=>a+num(x.qty)/Math.max(1,num(x.ups)),0))} boards)</span></div><div class="pp-wrap"><table class="pp-t pp-done"><thead><tr><th>JC / WO</th><th>Customer · Item</th><th class="r">Qty (box)</th><th class="r">Plan</th><th>Date</th><th>Start – End</th><th>ERP</th></tr></thead><tbody>
 ${list.map(x=>`<tr><td><b>JC ${esc(x.jc)}</b><div class="pp-s">${esc(x.wo)}</div></td><td>${esc(x.customer)}<div class="pp-s">${esc(x.item)} · ${esc(x.model)}</div></td><td class="r">${fmt(x.qty)}</td><td class="r">${x.plan?fmt(x.plan):''}</td><td>${esc(x.pdate)}</td><td><b>${esc(x.start)} – ${esc(x.end)}</b></td><td><span class="pp-tag ${x.erp==='Submitted'?'pp-buf':'pp-corr'}">${esc(x.erp||'Pending')}</span></td></tr>`).join('')}</tbody></table></div>`;}

function machineTable(m,L){const c=S.cfg,list=L.list.filter(j=>S.show==='all'||j.today);
 const today=L.list.filter(j=>j.today),tb=today.reduce((a,j)=>a+j.boards,0),tp=today.reduce((a,j)=>a+num(j.pallets),0),th=today.reduce((a,j)=>a+j.tot,0);
 let h=`<div class="pp-card"><div class="pp-mh"><h3>${esc(m)}</h3><span>Speed ${fmt(speed(m))} boards/h${S.data?.speeds?.[m]?' (last 45 days, '+S.data.speeds[m].n+' entries)':' (default)'}</span>
  <span class="pp-k">Today: <b>${today.length}</b> jobs · <b>${fmt(tb)}</b> boards · <b>${fmt(tp)}</b> pallets · <b>${hm(Math.min(th,99))}</b>${L.h>num(c.hours)?' · <b class="pp-red">'+hm(L.h-num(c.hours))+' spills to next day</b>':''} · <b>${L.changes}</b> colour changes${L.last?` · On machine now: ${dots(L.last.colours)}<b>${esc(L.last.colours)}</b> (JC ${esc(L.last.jc)})`:''}</span></div>`;
 const dn=doneTable(doneRows(m),'✓ Completed — last 36 hours');if(!list.length)return h+'<div class="pp-empty">No pending jobs for this machine.</div>'+dn+'</div>';
 h+=`<div class="pp-wrap"><table class="pp-t"><thead><tr><th>#</th><th>Priority</th><th>JC / WO</th><th>Customer · Item</th><th class="r">Boards</th><th class="r">Pallets</th><th>Status</th><th>Machine</th><th class="r">Time</th><th>Start – End</th></tr></thead><tbody>`;
 list.forEach((j,i)=>{const g=rulesCfg().colour&&grpInfo(list,i);if(g)h+=`<tr class="pp-gr"><td colspan="10">${dots(g.colours)}<b>${esc(g.name)}</b> · ${g.n} job${g.n>1?'s':''} · ${fmt(g.boards)} boards${g.fresh.length?` · <span class="pp-red">Change ink: ${esc(g.fresh.map(cap).join(', '))}</span>`:g.colours?' · <span class="pp-ok">No ink change</span>':''}</td></tr>`;
  h+=`<tr class="${j.today?'':'pp-next'} ${j.prio?'pp-pri':''}"><td>${i+1}</td>
  <td><select class="pp-pr" data-wo="${esc(j.wo)}"><option value="0">—</option>${[1,2,3,4,5].map(p=>`<option value="${p}"${p===j.prio?' selected':''}>${p===1?'1 Urgent':p}</option>`).join('')}</select></td>
  <td><b>JC ${esc(j.jc)}</b><div class="pp-s">${esc(j.wo)}</div></td>
  <td>${esc(j.customer)}<div class="pp-s">${esc(j.item)} · ${esc(j.model)}</div>${specTxt(j)}</td><td class="r">${fmt(j.boards)}${num(j.ups)>1?'<div class="pp-s">'+fmt(j.pend_box)+' box</div>':''}</td>
  <td class="r">${fmt(j.pallets)}${j.ptype?'<div class="pp-s">'+esc(j.ptype)+'</div>':''}</td><td>${statusTxt(j)}</td>
  <td><select class="pp-sel" data-wo="${esc(j.wo)}">${MC.map(x=>`<option value="${x}"${x===j.m?' selected':''}>${SHORT[x]}</option>`).join('')}</select><div class="pp-s">${esc(j.src==='rule'?'Rule: '+j.rule:j.src==='limit'?j.rule:SRC[j.src])}</div>${limWarn(j)||hNote(j)?'<div class="pp-s pp-red"><b>'+esc(limWarn(j)||hNote(j))+'</b></div>':''}</td>
  <td class="r">${hm(j.tot)}</td><td>${clock(c.start,j.from)} – ${clock(c.start,j.to)}${j.today?'':'<div class="pp-s pp-red">next day</div>'}</td></tr>`;});
 return h+'</tbody></table></div>'+dn+'</div>';}

/* jobs no machine can take */
function manualTable(list){if(!list.length)return '';
 return `<div class="pp-card"><div class="pp-mh"><h3>MANUAL</h3><span class="pp-k"><b>${list.length}</b> job${list.length>1?'s':''} · <b>${fmt(list.reduce((a,j)=>a+j.boards,0))}</b> boards · too big for every machine</span></div><div class="pp-wrap"><table class="pp-t"><thead><tr><th>#</th><th>JC / WO</th><th>Customer · Item</th><th class="r">Boards</th><th class="r">Pallets</th><th>Status</th><th>Why manual</th><th>Machine</th></tr></thead><tbody>${list.map((j,i)=>`<tr><td>${i+1}</td><td><b>JC ${esc(j.jc)}</b><div class="pp-s">${esc(j.wo)}</div></td><td>${esc(j.customer)}<div class="pp-s">${esc(j.item)} · ${esc(j.model)}</div>${specTxt(j)}</td><td class="r">${fmt(j.boards)}${num(j.ups)>1?'<div class="pp-s">'+fmt(j.pend_box)+' box</div>':''}</td><td class="r">${fmt(j.pallets)}</td><td>${statusTxt(j)}</td><td>${esc(j.rule)}</td><td><select class="pp-sel" data-wo="${esc(j.wo)}"><option value="" selected disabled>MANUAL</option>${MC.map(x=>`<option value="${x}">${SHORT[x]}</option>`).join('')}</select></td></tr>`).join('')}</tbody></table></div></div>`;}

function rulesPanel(){const R=S.draft||rulesCfg();
 return `<div class="pp-card pp-rules"><h3>Plan rules (shared for everyone)</h3><p class="pp-s">Machine limits come first: JF and SMARTTECH take size up to ${LIM[JF].size} mm and flap up to ${LIM[JF].flap} mm; with a flap above ${FLAP_CHECK} mm the plan asks you to check the box height. Above that the job goes to NEW (size up to ${LIM[NW].size} mm, flap up to ${LIM[NW].flap} mm); bigger than that is listed under MANUAL. After that the first rule that matches a job decides its machine. Use ↑ ↓ to change the order, untick to switch a rule off. A machine you pick in the Machine dropdown always wins over the rules.</p>
 <ol>${R.order.map((id,i)=>{const r=RULES.find(x=>x.id===id);return `<li><label><input type="checkbox" class="pp-ron" data-id="${id}"${R.off.includes(id)?'':' checked'}> ${esc(r.label)}</label> <button type="button" class="pp-mini" data-up="${i}"${i?'':' disabled'}>↑</button><button type="button" class="pp-mini" data-dn="${i}"${i<R.order.length-1?'':' disabled'}>↓</button></li>`;}).join('')}</ol>
 <label class="pp-cb"><input type="checkbox" id="ppColour"${R.colour?' checked':''}> Colour-wise planning: same colours together, next the colour that needs the least ink change (untick for first-come order)</label>
 <div class="pp-rb"><button type="button" class="pp-btn pp-main" id="ppRSave">Save rules</button><button type="button" class="pp-btn" id="ppRReset">Default order</button><button type="button" class="pp-btn" id="ppRClose">Close</button></div></div>`;}

function html(){const d=S.data,c=S.cfg;
 const head=`<div class="pp-top"><h2>Printing Plan</h2><span class="pp-sub">Daily plan for JF / SMARTTECH / NEW from pending jobs — priority first, then colour-wise so that ink is changed the least</span></div>`;
 if(S.err)return head+`<div class="pp-card pp-err">Could not load: ${esc(S.err)} <button type="button" class="pp-btn" id="ppLoad">Try again</button></div>`;
 if(!d)return head+'<div class="pp-card">Loading…</div>';
 const L=plan(),all=[...MC.flatMap(m=>L[m].list),...L.manual],bufJ=all.filter(j=>j.status==='buffer'),corrJ=all.filter(j=>j.status==='corr'),auto=all.filter(j=>j.src==='auto').length,noCol=all.filter(j=>!j.ck&&!j.plain).length;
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
 else if(noCol)h+=`<div class="pp-note">${noCol} job(s): colour not read from the ERP BOM yet — the Admin PC BOM sync reads it (planned items first). Until then these jobs stay at the end.</div>`;
 if(auto)h+=`<div class="pp-note">${auto} job(s) matched no rule and have no machine history — machine was picked automatically (JF / SMARTTECH by load; NEW only when the size is not known and the board is big).</div>`;
 h+=MC.map(m=>machineTable(m,L[m])).join('')+manualTable(L.manual);const nm=doneRows('');if(nm.length)h+=`<div class="pp-card">${doneTable(nm,'✓ Completed — machine not selected in the app')}</div>`;if(d.done===null)h+='<div class="pp-note">Completed jobs list needs the SQL file Printing_Plan_Done.sql to be run once.</div>';
 h+=`<div class="pp-note">Order on each machine: Priority 1, 2, 3… first; then colour groups. Colours that have boards ready come first, and the next group is the one that needs the fewest new inks. Inside a colour: boards ready first, then first-come. No-printing jobs are last. Time = boards ÷ machine speed + setup. Grey rows don't fit in today's hours.</div>`;
 return h;}

function printSheet(){const L=plan();if(!L)return;const c=S.cfg,d=S.data;
 const pages=MC.map(m=>{const list=L[m].list.filter(j=>j.today);if(!list.length)return '';
  return `<section><h1>Printing Plan — ${SHORT[m]} — ${esc(dd(d.today))}</h1><p>Start ${esc(c.start)} · ${list.length} jobs · ${fmt(list.reduce((a,j)=>a+j.boards,0))} boards · Speed ${fmt(speed(m))} boards/h</p>
  <table><thead><tr><th>#</th><th>JC</th><th>WO</th><th>Customer</th><th>Item</th><th>Colour</th><th>Boards</th><th>Pallets</th><th>Status</th><th>Plan time</th><th>Actual qty</th><th>Start</th><th>End</th><th>Remarks</th></tr></thead><tbody>
  ${list.map((j,i)=>{const g=rulesCfg().colour&&grpInfo(list,i);return (g?`<tr class="g"><td colspan="14"><b>${esc(g.name)}</b> · ${g.n} jobs · ${fmt(g.boards)} boards${g.fresh.length?' · Change ink: '+esc(g.fresh.map(cap).join(', ')):''}</td></tr>`:'')+`<tr><td>${i+1}${j.prio?' <b>P'+j.prio+'</b>':''}</td><td><b>${esc(j.jc)}</b></td><td>${esc(j.wo)}</td><td>${esc(String(j.customer||'').slice(0,26))}</td><td>${esc(j.item)}<br><small>${esc(String(j.model||'').slice(0,38))}${j.spec?.cut_mm?'<br>Size '+fmt(j.spec.cut_mm)+(num(j.spec.flap_mm)?' · Flap '+fmt(j.spec.flap_mm):''):''}${hNote(j)?'<br><b>Check height</b>':''}</small></td><td>${esc(j.spec?.colours||'')}</td><td>${fmt(j.boards)}</td><td>${fmt(j.pallets)}</td><td>${j.status==='corr'?'Corr. pending':'In buffer'}</td><td>${clock(c.start,j.from)}–${clock(c.start,j.to)}</td><td></td><td></td><td></td><td></td></tr>`;}).join('')}
  </tbody></table><div class="sig"><span>Prepared by: ____________</span><span>Supervisor: ____________</span><span>Printing incharge: ____________</span></div></section>`;}).join('')+(L.manual.length?`<section><h1>Printing Plan — MANUAL — ${esc(dd(d.today))}</h1><table><thead><tr><th>#</th><th>JC</th><th>WO</th><th>Customer</th><th>Item</th><th>Colour</th><th>Boards</th><th>Status</th><th>Why manual</th><th>Remarks</th></tr></thead><tbody>${L.manual.map((j,i)=>`<tr><td>${i+1}</td><td><b>${esc(j.jc)}</b></td><td>${esc(j.wo)}</td><td>${esc(j.customer)}</td><td>${esc(j.item)}<br><small>${esc(j.model)}</small></td><td>${esc(j.spec?.colours||'')}</td><td>${fmt(j.boards)}</td><td>${j.status==='corr'?'Corr. pending':'In buffer'}</td><td>${esc(j.rule)}</td><td></td></tr>`).join('')}</tbody></table></section>`:'');
 const w=window.open('','_blank');if(!w){alert('Please allow pop-ups to print the plan sheet.');return;}
 w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Printing Plan ${esc(dd(d.today))}</title><style>
 @page{size:A4 landscape;margin:10mm}body{font-family:Arial,sans-serif;color:#000;margin:0}section{page-break-after:always}section:last-child{page-break-after:auto}
 h1{font-size:18px;margin:0 0 2px}p{margin:0 0 8px;font-size:12px}table{width:100%;border-collapse:collapse;font-size:11px}th,td{border:1px solid #444;padding:4px 5px;vertical-align:top}
 th{background:#e6e6e6}td:nth-child(n+11){min-width:52px}small{color:#333}tr.g td{background:#eee;font-size:12px}.sig{display:flex;justify-content:space-between;margin-top:22px;font-size:12px}</style></head><body>${pages||'<p>No jobs planned for today.</p>'}</body></html>`);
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
  const items=[...new Set([...(p.buffer||[]),...(p.corr||[]),...(p.done||[])].map(j=>String(j.item||'').trim().toUpperCase()).filter(Boolean))];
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
.pp-gr td{background:#eaf0f5!important;border-top:2px solid #1f4e78!important;font-size:13.5px}.pp-dot{display:inline-block;width:13px;height:13px;border-radius:50%;border:1px solid #90a4ae;margin-right:5px;vertical-align:-2px}.pp-ok{color:#1e6b35;font-weight:600}
.pp-rules h3{margin:0 0 4px;color:#1f4e78}.pp-rules ol{margin:8px 0;padding-left:22px}.pp-rules li{margin:5px 0}.pp-mini{margin-left:4px;padding:1px 8px;border:1px solid #c9d3dc;border-radius:6px;background:#fff;cursor:pointer}.pp-cb{display:block;margin:8px 0;font-size:13px}.pp-rb{display:flex;gap:8px;flex-wrap:wrap}
.pp-red{color:#c62828!important}.pp-empty{color:#6b7780;padding:10px}.pp-note{color:#5d6b74;font-size:12.5px;margin:10px 2px}.pp-dh{margin:14px 0 6px;font-weight:700;color:#1e6b35}.pp-dh span{font-weight:400;color:#5d6b74;font-size:12.5px}.pp-done th{background:#e6f2ea}`;
export function mountPrintPlan(el,opts){if(!el)return;S.root=el;S.user=(opts&&opts.user)||'';el.classList.add('pp-root');
 if(!document.getElementById('ppCss')){const st=document.createElement('style');st.id='ppCss';st.textContent=CSS;document.head.appendChild(st);}
 draw();load();}
