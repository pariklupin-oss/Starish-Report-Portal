/* Printing Plan (28-12-2026): daily machine-wise printing plan from pending jobs.
   Jobs = Printing Buffer (boards ready) first, then jobs still pending at Corrugation.
   Order: oldest first; same day -> more pallets first (clears the buffer faster).
   Machine: planner's pick > supervisor's last machine for the item > approved BOM change > ERP BOM > auto.
   Speed = median boards/hour from the last 45 days of printing entries. Supabase printing_plan(), print_plan_set(). */
const URL_='https://axgyeppfrcmhwrpxztvv.supabase.co/rest/v1/rpc/',KEY_='sb_publishable_fVX7S1YB3Zank8FTUmlpXg_v0nkwLCT';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>Number(v)||0,fmt=v=>Math.round(num(v)).toLocaleString('en-IN');
async function rpc(fn,body){const r=await fetch(URL_+fn,{method:'POST',headers:{apikey:KEY_,Authorization:'Bearer '+KEY_,'Content-Type':'application/json'},body:JSON.stringify(body||{})});const t=await r.text();let j=null;try{j=t?JSON.parse(t):null}catch{}if(!r.ok)throw Error((j&&(j.message||j.hint))||('Server error '+r.status));return j;}

const MC=['JF MACHINE','SMARTTECH MACHINE','NEW MACHINE'],SHORT={'JF MACHINE':'JF','SMARTTECH MACHINE':'SMARTTECH','NEW MACHINE':'NEW'};
const FALLBACK={'JF MACHINE':5000,'SMARTTECH MACHINE':4000,'NEW MACHINE':500};
const SRC={pick:'Planner',sup:'Supervisor',bom:'BOM change',erp:'ERP BOM',auto:'Auto'};
const LS='pplan_cfg_v1';
const loadCfg=()=>{try{return Object.assign({hours:20,setup:20,start:'08:00'},JSON.parse(localStorage.getItem(LS)||'{}'));}catch{return {hours:20,setup:20,start:'08:00'};}};
const saveCfg=c=>{try{localStorage.setItem(LS,JSON.stringify(c));}catch{}};
const S={root:null,data:null,err:'',busy:false,cfg:loadCfg(),user:'',show:'all'};

const hm=h=>{const m=Math.round(num(h)*60);return Math.floor(m/60)+'h '+String(m%60).padStart(2,'0')+'m';};
const clock=(start,h)=>{const[a,b]=String(start||'08:00').split(':').map(Number);let m=(a*60+(b||0))+Math.round(num(h)*60);const day=Math.floor(m/1440);m%=1440;return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')+(day?' (+'+day+'d)':'');};
const dd=s=>{if(!s)return '';const d=String(s).slice(0,10).split('-');return d.length===3?d[2]+'-'+d[1]+'-'+d[0]:s;};
const ageTxt=h=>h==null?'':h<1?Math.round(h*60)+' min':h<48?num(h).toFixed(1)+' h':(h/24).toFixed(1)+' days';
const speed=m=>{const s=S.data?.speeds?.[m];return s&&num(s.bph)>0?num(s.bph):FALLBACK[m];};
const normMc=v=>{v=String(v||'').toUpperCase();return v.includes('JF')?'JF MACHINE':v.includes('SMART')?'SMARTTECH MACHINE':v.startsWith('NEW')?'NEW MACHINE':'';};

function plan(){const d=S.data;if(!d)return null;const c=S.cfg;
 const jobs=[...(d.buffer||[]).map(j=>({...j,status:'buffer',day:String(j.corr_end||'').slice(0,10)})),...(d.corr||[]).map(j=>({...j,status:'corr',day:String(j.plan_date||'9999')}))];
 jobs.sort((a,b)=>(a.status===b.status?0:a.status==='buffer'?-1:1)||a.day.localeCompare(b.day)||num(b.pallets)-num(a.pallets)||String(a.wo).localeCompare(String(b.wo)));
 const load={};MC.forEach(m=>load[m]={h:0,list:[]});
 for(const j of jobs){const it=String(j.item||'').trim().toUpperCase(),k=d.machines?.[it]||{},pick=d.picks?.[j.wo];
  let m='',src='';
  if(pick&&normMc(pick.m)){m=normMc(pick.m);src='pick';}
  else if(normMc(k.sup)){m=normMc(k.sup);src='sup';}
  else if(normMc(k.bom)){m=normMc(k.bom);src='bom';}
  else if(normMc(k.erp)){m=normMc(k.erp);src='erp';}
  else if(normMc(j.machine)==='NEW MACHINE'){m='NEW MACHINE';src='erp';}
  else{src='auto';m=(j.oversize||j.ptype==='Large'||num(j.board_l_ft)>6.5)?'NEW MACHINE':(load['JF MACHINE'].h<=load['SMARTTECH MACHINE'].h?'JF MACHINE':'SMARTTECH MACHINE');}
  const boards=num(j.pend_boards),run=boards/speed(m),tot=run+num(c.setup)/60,from=load[m].h;
  load[m].h+=tot;load[m].list.push({...j,m,src,boards,run,tot,from,to:load[m].h,today:from<num(c.hours)});}
 return load;}

function statusTxt(j){if(j.status==='corr')return '<span class="pp-tag pp-corr">Corrugation pending'+(j.plan_date?' · plan '+esc(dd(j.plan_date)):'')+'</span>';
 return '<span class="pp-tag '+(num(j.age_h)>=24?'pp-old':'pp-buf')+'">'+(j.started?'Started · ':'In buffer · ')+esc(ageTxt(j.age_h))+'</span>';}

function doneRows(m){const d=S.data?.done;if(!d)return [];return d.filter(x=>m?normMc(x.machine)===m:!normMc(x.machine));}
function doneTable(list,title){if(!list.length)return '';
 return `<div class="pp-dh">${title} <span>(${list.length} entries · ${fmt(list.reduce((a,x)=>a+num(x.qty)/Math.max(1,num(x.ups)),0))} boards)</span></div><div class="pp-wrap"><table class="pp-t pp-done"><thead><tr><th>JC / WO</th><th>Customer · Item</th><th class="r">Qty (box)</th><th class="r">Plan</th><th>Date</th><th>Start – End</th><th>ERP</th></tr></thead><tbody>
 ${list.map(x=>`<tr><td><b>JC ${esc(x.jc)}</b><div class="pp-s">${esc(x.wo)}</div></td><td>${esc(x.customer)}<div class="pp-s">${esc(x.item)} · ${esc(x.model)}</div></td><td class="r">${fmt(x.qty)}</td><td class="r">${x.plan?fmt(x.plan):''}</td><td>${esc(x.pdate)}</td><td><b>${esc(x.start)} – ${esc(x.end)}</b></td><td><span class="pp-tag ${x.erp==='Submitted'?'pp-buf':'pp-corr'}">${esc(x.erp||'Pending')}</span></td></tr>`).join('')}</tbody></table></div>`;}
function machineTable(m,L){const c=S.cfg,list=L.list.filter(j=>S.show==='all'||j.today);
 const today=L.list.filter(j=>j.today),tb=today.reduce((a,j)=>a+j.boards,0),tp=today.reduce((a,j)=>a+num(j.pallets),0),th=today.reduce((a,j)=>a+j.tot,0);
 let h=`<div class="pp-card"><div class="pp-mh"><h3>${esc(m)}</h3><span>Speed ${fmt(speed(m))} boards/h${S.data?.speeds?.[m]?' (last 45 days, '+S.data.speeds[m].n+' entries)':' (default)'}</span>
  <span class="pp-k">Today: <b>${today.length}</b> jobs · <b>${fmt(tb)}</b> boards · <b>${fmt(tp)}</b> pallets · <b>${hm(Math.min(th,99))}</b>${L.h>num(c.hours)?' · <b class="pp-red">'+hm(L.h-num(c.hours))+' spills to next day</b>':''}</span></div>`;
 const dn=doneTable(doneRows(m),'✓ Completed — last 36 hours');if(!list.length)return h+'<div class="pp-empty">No pending jobs for this machine.</div>'+dn+'</div>';
 h+=`<div class="pp-wrap"><table class="pp-t"><thead><tr><th>#</th><th>JC / WO</th><th>Customer · Item</th><th class="r">Boards</th><th class="r">Pallets</th><th>Status</th><th>Machine</th><th class="r">Time</th><th>Start – End</th></tr></thead><tbody>`;
 list.forEach((j,i)=>{h+=`<tr class="${j.today?'':'pp-next'}"><td>${i+1}</td><td><b>JC ${esc(j.jc)}</b><div class="pp-s">${esc(j.wo)}</div></td>
  <td>${esc(j.customer)}<div class="pp-s">${esc(j.item)} · ${esc(j.model)}</div></td><td class="r">${fmt(j.boards)}${num(j.ups)>1?'<div class="pp-s">'+fmt(j.pend_box)+' box</div>':''}</td>
  <td class="r">${fmt(j.pallets)}${j.ptype?'<div class="pp-s">'+esc(j.ptype)+'</div>':''}</td><td>${statusTxt(j)}</td>
  <td><select class="pp-sel" data-wo="${esc(j.wo)}">${MC.map(x=>`<option value="${x}"${x===j.m?' selected':''}>${SHORT[x]}</option>`).join('')}</select><div class="pp-s">${SRC[j.src]}</div></td>
  <td class="r">${hm(j.tot)}</td><td>${clock(c.start,j.from)} – ${clock(c.start,j.to)}${j.today?'':'<div class="pp-s pp-red">next day</div>'}</td></tr>`;});
 return h+'</tbody></table></div>'+dn+'</div>';}

function html(){const d=S.data,c=S.cfg;
 const head=`<div class="pp-top"><h2>Printing Plan</h2><span class="pp-sub">Daily plan for JF / SMARTTECH / NEW from pending jobs — buffer first, then Corrugation pending</span></div>`;
 if(S.err)return head+`<div class="pp-card pp-err">Could not load: ${esc(S.err)} <button type="button" class="pp-btn" id="ppLoad">Try again</button></div>`;
 if(!d)return head+'<div class="pp-card">Loading…</div>';
 const L=plan(),all=MC.flatMap(m=>L[m].list),bufJ=all.filter(j=>j.status==='buffer'),corrJ=all.filter(j=>j.status==='corr'),auto=all.filter(j=>j.src==='auto').length;
 let h=head+`<div class="pp-fresh">Plan date <b>${esc(dd(d.today))}</b> · updated ${esc(String(d.now||'').slice(11))} · last Printing entry <b>${esc(dd(d.last_print))} ${esc(String(d.last_print||'').slice(11))}</b></div>
 <div class="pp-bar"><label>Hours per machine per day <input id="ppHours" type="number" min="1" max="24" step="0.5" value="${esc(c.hours)}"></label>
  <label>Setup per job (min) <input id="ppSetup" type="number" min="0" max="120" step="5" value="${esc(c.setup)}"></label>
  <label>Start time <input id="ppStart" type="time" value="${esc(c.start)}"></label>
  <label>Show <select id="ppShow"><option value="all"${S.show==='all'?' selected':''}>All pending</option><option value="today"${S.show==='today'?' selected':''}>Today only</option></select></label>
  <button type="button" class="pp-btn" id="ppLoad">${S.busy?'Loading…':'Refresh'}</button><button type="button" class="pp-btn pp-main" id="ppPrint">Print A4 plan sheet</button></div>
 <div class="pp-kpis"><div class="pp-kc"><b>${bufJ.length}</b><span>jobs in buffer · ${fmt(bufJ.reduce((a,j)=>a+num(j.pallets),0))} pallets</span></div>
  <div class="pp-kc"><b>${corrJ.length}</b><span>jobs pending at Corrugation</span></div><div class="pp-kc" style="border-top-color:#1e6b35"><b>${d.done?d.done.length:'—'}</b><span>printing entries completed · last 36 h</span></div>
  ${MC.map(m=>`<div class="pp-kc"><b>${hm(Math.min(L[m].h,999))}</b><span>${SHORT[m]} load · ${L[m].list.length} jobs</span></div>`).join('')}</div>`;
 if(auto)h+=`<div class="pp-note">${auto} job(s) have no machine fixed yet (BOM says "2 COLOR PRINTER AND SLOTTER") — machine was picked automatically (big boards → NEW, others → JF/SMARTTECH by load). Change it with the Machine dropdown; your choice is saved for everyone.</div>`;
 h+=MC.map(m=>machineTable(m,L[m])).join('');const nm=doneRows('');if(nm.length)h+=`<div class="pp-card">${doneTable(nm,'✓ Completed — machine not selected in the app')}</div>`;if(d.done===null)h+='<div class="pp-note">Completed jobs list needs the SQL file Printing_Plan_Done.sql to be run once.</div>';
 h+=`<div class="pp-note">Order: oldest job first; same day → more pallets first so the buffer clears faster. Time = boards ÷ machine speed + setup. Grey rows don't fit in today's hours.</div>`;
 return h;}

function printSheet(){const L=plan();if(!L)return;const c=S.cfg,d=S.data;
 const pages=MC.map(m=>{const list=L[m].list.filter(j=>j.today);if(!list.length)return '';
  return `<section><h1>Printing Plan — ${SHORT[m]} — ${esc(dd(d.today))}</h1><p>Start ${esc(c.start)} · ${list.length} jobs · ${fmt(list.reduce((a,j)=>a+j.boards,0))} boards · Speed ${fmt(speed(m))} boards/h</p>
  <table><thead><tr><th>#</th><th>JC</th><th>WO</th><th>Customer</th><th>Item</th><th>Boards</th><th>Pallets</th><th>Status</th><th>Plan time</th><th>Actual qty</th><th>Start</th><th>End</th><th>Remarks</th></tr></thead><tbody>
  ${list.map((j,i)=>`<tr><td>${i+1}</td><td><b>${esc(j.jc)}</b></td><td>${esc(j.wo)}</td><td>${esc(String(j.customer||'').slice(0,28))}</td><td>${esc(j.item)}<br><small>${esc(String(j.model||'').slice(0,40))}</small></td><td>${fmt(j.boards)}</td><td>${fmt(j.pallets)}</td><td>${j.status==='corr'?'Corr. pending':'In buffer'}</td><td>${clock(c.start,j.from)}–${clock(c.start,j.to)}</td><td></td><td></td><td></td><td></td></tr>`).join('')}
  </tbody></table><div class="sig"><span>Prepared by: ____________</span><span>Supervisor: ____________</span><span>Printing incharge: ____________</span></div></section>`;}).join('');
 const w=window.open('','_blank');if(!w){alert('Please allow pop-ups to print the plan sheet.');return;}
 w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Printing Plan ${esc(dd(d.today))}</title><style>
 @page{size:A4 landscape;margin:10mm}body{font-family:Arial,sans-serif;color:#000;margin:0}section{page-break-after:always}section:last-child{page-break-after:auto}
 h1{font-size:18px;margin:0 0 2px}p{margin:0 0 8px;font-size:12px}table{width:100%;border-collapse:collapse;font-size:11px}th,td{border:1px solid #444;padding:4px 5px;vertical-align:top}
 th{background:#e6e6e6}td:nth-child(n+10){min-width:55px}small{color:#333}.sig{display:flex;justify-content:space-between;margin-top:22px;font-size:12px}</style></head><body>${pages||'<p>No jobs planned for today.</p>'}</body></html>`);
 w.document.close();setTimeout(()=>{w.focus();w.print();},400);}

function bind(){const r=S.root;
 r.querySelector('#ppLoad')?.addEventListener('click',load);
 r.querySelector('#ppPrint')?.addEventListener('click',printSheet);
 const upd=()=>{S.cfg={hours:num(r.querySelector('#ppHours').value)||20,setup:num(r.querySelector('#ppSetup').value),start:r.querySelector('#ppStart').value||'08:00'};saveCfg(S.cfg);draw();};
 ['#ppHours','#ppSetup','#ppStart'].forEach(s=>r.querySelector(s)?.addEventListener('change',upd));
 r.querySelector('#ppShow')?.addEventListener('change',e=>{S.show=e.target.value;draw();});
 r.querySelectorAll('.pp-sel').forEach(s=>s.addEventListener('change',async e=>{const wo=e.target.dataset.wo,m=e.target.value;e.target.disabled=true;
  try{const res=await rpc('print_plan_set',{p_wo:wo,p_machine:m,p_by:S.user||''});if(res&&res.ok===false)throw Error(res.err);S.data.picks=S.data.picks||{};S.data.picks[wo]={m,by:S.user};draw();}
  catch(err){alert('Could not save: '+err.message);e.target.disabled=false;}}));}

function draw(){if(!S.root)return;S.root.innerHTML=html();bind();}
async function load(){if(S.busy)return;S.busy=true;S.err='';draw();try{const [p,dn]=await Promise.all([rpc('printing_plan',{}),rpc('printing_plan_done',{}).catch(()=>null)]);p.done=Array.isArray(dn)?dn:null;S.data=p;}catch(e){S.err=e.message;}S.busy=false;draw();}

const CSS=`.pp-root{max-width:1500px;color:#1f2d3a}.pp-top{display:flex;flex-wrap:wrap;align-items:baseline;gap:10px;margin:4px 0 8px}.pp-top h2{margin:0}.pp-sub{color:#5d6b74;font-size:13px}
.pp-card{background:#fff;border-radius:14px;padding:14px 16px;box-shadow:0 1px 3px rgba(0,0,0,.08);margin:12px 0}.pp-err{border-left:4px solid #d32f2f;color:#8e1b1b}
.pp-fresh{font-size:13px;color:#43515a;margin:0 0 10px}.pp-bar{display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end;margin:0 0 10px}.pp-bar label{display:flex;flex-direction:column;font-size:12px;color:#5d6b74;gap:3px}
.pp-bar input,.pp-bar select{padding:7px;border:1px solid #d5dde5;border-radius:8px;min-width:90px}.pp-btn{padding:8px 14px;border:1px solid #c9d3dc;border-radius:8px;background:#fff;cursor:pointer;font-weight:600}
.pp-main{background:#b5490f;color:#fff;border-color:#b5490f}.pp-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px}.pp-kc{background:#fff;border-radius:12px;padding:12px 14px;box-shadow:0 1px 3px rgba(0,0,0,.08);border-top:4px solid #1f4e78;display:flex;flex-direction:column}
.pp-kc b{font-size:22px}.pp-kc span{color:#5d6b74;font-size:12.5px}.pp-mh{display:flex;flex-wrap:wrap;gap:6px 14px;align-items:baseline;margin-bottom:8px}.pp-mh h3{margin:0;color:#1f4e78}.pp-mh span{font-size:12.5px;color:#5d6b74}.pp-k{color:#1f2d3a!important}
.pp-wrap{overflow-x:auto}.pp-t{width:100%;border-collapse:collapse;font-size:13px}.pp-t th{background:#f3e5d8;text-align:left;padding:8px;font-size:12px;white-space:nowrap}.pp-t td{border-top:1px solid #eef1f4;padding:7px 8px;vertical-align:top}
.pp-t .r{text-align:right}.pp-s{color:#6b7780;font-size:11.5px}.pp-next td{background:#f6f7f8;color:#7a858d}.pp-tag{display:inline-block;border-radius:8px;padding:2px 8px;font-size:12px;font-weight:600;white-space:nowrap}
.pp-buf{background:#e6f2ea;color:#1e6b35}.pp-old{background:#fde8e8;color:#b42318}.pp-corr{background:#eef1fb;color:#3949ab}.pp-sel{padding:4px;border:1px solid #d5dde5;border-radius:6px}
.pp-red{color:#c62828!important}.pp-empty{color:#6b7780;padding:10px}.pp-note{color:#5d6b74;font-size:12.5px;margin:10px 2px}.pp-dh{margin:14px 0 6px;font-weight:700;color:#1e6b35}.pp-dh span{font-weight:400;color:#5d6b74;font-size:12.5px}.pp-done th{background:#e6f2ea}`;
export function mountPrintPlan(el,opts){if(!el)return;S.root=el;S.user=(opts&&opts.user)||'';el.classList.add('pp-root');
 if(!document.getElementById('ppCss')){const st=document.createElement('style');st.id='ppCss';st.textContent=CSS;document.head.appendChild(st);}
 draw();load();}
