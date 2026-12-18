/* Job Status (08-12-2026) — marketing sees where their job is (Production SQL, read-only).
   Each person has their own 6-digit code; SQL returns only the customers assigned to that code.
   Admin code also shows "Marketing access": add a person and tick their customers. */
const URL_='https://axgyeppfrcmhwrpxztvv.supabase.co/rest/v1/rpc/',KEY_='sb_publishable_fVX7S1YB3Zank8FTUmlpXg_v0nkwLCT';
const CODE_KEY='jobstat.code',CACHE_KEY='jobstat.cache',OWNER_KEY='jobstat.owner';
// Code sirf usi portal login ke liye jisne daala. Dusra user login kare (ya sign out ho) to code hat jaata hai.
function sessTag(){let t='';try{t=localStorage.getItem('starish-session')||sessionStorage.getItem('starish-session')||'';}catch{}let h=0;for(let i=0;i<t.length;i++)h=(h*31+t.charCodeAt(i))|0;return t?String(h>>>0):'';}
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>Number(v)||0,fmt=v=>Math.round(num(v)).toLocaleString('en-IN');
const ls={get(k){try{return localStorage.getItem(k)}catch{return null}},set(k,v){try{localStorage.setItem(k,v)}catch{}},del(k){try{localStorage.removeItem(k)}catch{}}};
async function rpc(fn,body){const r=await fetch(URL_+fn,{method:'POST',headers:{apikey:KEY_,Authorization:'Bearer '+KEY_,'Content-Type':'application/json'},body:JSON.stringify(body)});const t=await r.text();let j=null;try{j=t?JSON.parse(t):null}catch{}if(!r.ok)throw Error((j&&(j.message||j.hint))||('Server error '+r.status));return j;}
const S={data:null,at:0,days:20,q:'',filter:'all',open:new Set(),busy:false,err:'',admin:null,edit:null,newCode:null,custQ:''};
let root=null;

function cleanStep(name){return String(name||'').replace(/ - AUTOMATIC$/,'').replace(/OUTWARD QUALITY CHECK/,'OQC').replace(/STRAPPING BUNDLING/,'Strapping').toLowerCase().replace(/\b\w/g,c=>c.toUpperCase()).replace('Oqc','OQC');}
function jobInfo(j){const steps=(j.steps||[]).map(s=>({name:s[0],plan:num(s[1]),prod:num(s[2]),last:s[3]}));
 const done=s=>s.plan>0?s.prod>=s.plan*0.98:s.prod>0;
 const nDone=steps.filter(done).length,cur=steps.find(s=>!done(s));const disp=j.disp||[];
 let status,cls;
 if(j.hold){status='On hold';cls='hold';}
 else if(!cur){status=disp.length?'Dispatched':'Ready to dispatch';cls=disp.length?'disp':'ready';}
 else if(!steps.some(s=>s.prod>0)){status='Not started';cls='wait';}
 else{status='In progress';cls='prog';}
 return {steps,nDone,cur,disp,status,cls,pct:steps.length?Math.round(nDone/steps.length*100):0};}

async function load(force){const code=ls.get(CODE_KEY);if(!code){draw();return;}
 if(!force&&S.data&&Date.now()-S.at<600000){draw();return;}
 if(!force&&!S.data){try{const c=JSON.parse(ls.get(CACHE_KEY)||'null');if(c&&c.days===S.days&&Date.now()-c.at<600000){S.data=c.data;S.at=c.at;draw();return;}}catch{}}
 S.busy=true;S.err='';draw();
 try{S.data=await rpc('jobstat_list',{p_code:code,p_days:S.days});S.at=Date.now();ls.set(CACHE_KEY,JSON.stringify({days:S.days,at:S.at,data:S.data}));}
 catch(e){S.err=e.message;if(/Wrong job status code/i.test(e.message)){ls.del(CODE_KEY);ls.del(CACHE_KEY);S.data=null;}}
 finally{S.busy=false;draw();}}

function codeForm(){return `<div class="js-card js-login"><h2>Job Status</h2><p class="muted">Enter your Job Status code (ask Mukesh Pareek). You will see the live status of your customers' jobs.</p>
 <form id="jsCodeForm"><input id="jsCode" inputmode="numeric" maxlength="6" placeholder="6-digit code" autocomplete="off"><button type="submit">Open</button></form>${S.err?`<p class="js-err">${esc(S.err)}</p>`:''}</div>`;}

function listHtml(){const d=S.data;const q=S.q.trim().toLowerCase();
 const all=(d.jobs||[]).map(j=>Object.assign({},j,{_i:jobInfo(j)}));
 const count=k=>all.filter(j=>k==='all'||j._i.cls===k).length;
 const shown=all.filter(j=>(S.filter==='all'||j._i.cls===S.filter)&&(!q||[j.product,j.customer,j.jc,j.wo,j.item].join(' ').toLowerCase().includes(q)));
 const tile=(k,l,ic)=>`<button type="button" class="js-tile t-${k} ${S.filter===k?'on':''}" data-jsf="${k}"><span class="js-ti">${ic}</span><b>${count(k)}</b><small>${l}</small></button>`;
 const at=d.at?new Date(d.at).toLocaleString('en-IN',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}):'';
 const ini=String(d.name||'?').trim().split(/\s+/).map(w=>w[0]).join('').slice(0,2).toUpperCase();
 return `<div class="js-hero"><div class="js-who"><span class="js-av">${esc(ini)}</span><div><b>${esc(d.name)}</b><small>${d.all?'All customers':'Your customers'} · last ${d.days} days · updated ${esc(at)}</small></div></div>
 <div class="js-tiles">${tile('all','All jobs','▦')}${tile('prog','In progress','⚙')}${tile('wait','Not started','⏳')}${tile('ready','Ready','📦')}${tile('disp','Dispatched','🚚')}${tile('hold','On hold','⛔')}</div></div>
 <div class="js-bar2"><div class="js-sw"><span>🔍</span><input id="jsSearch" class="js-search" placeholder="Search product, customer, JC or WO…" value="${esc(S.q)}"></div>
 <div class="js-actions"><select id="jsDays" title="Period">${[7,20,45].map(x=>`<option value="${x}" ${S.days===x?'selected':''}>${x} days</option>`).join('')}</select><button type="button" id="jsRefresh" class="js-btn" title="Refresh">${S.busy?'…':'⟳'}</button>${d.planfg?'<button type="button" id="jsPlanFg" class="js-btn wide">📦 Plan vs FG</button><button type="button" id="jsDispatch" class="js-btn wide">Dispatch Planning</button>':''}${d.admin?'<button type="button" id="jsManage" class="js-btn wide">👥 Marketing access</button>':''}<button type="button" id="jsLogout" class="js-btn" title="Change code">🔑</button></div></div>
 ${S.err?`<p class="js-err">${esc(S.err)}</p>`:''}
 <div class="js-count">${shown.length} job${shown.length===1?'':'s'}${S.filter!=='all'||q?' shown':''}</div>
 <div class="js-list">${shown.length?shown.map(cardHtml).join(''):'<div class="js-card js-empty">No jobs found.</div>'}</div>`;}

function cardHtml(j){const i=j._i,open=S.open.has(j.wo);const fmtD=s=>s?String(s).slice(0,10).split('-').reverse().join('-'):'';
 const okS=s=>s.plan>0?s.prod>=s.plan*0.98:s.prod>0;
 const track=i.steps.map(s=>`<i class="${okS(s)?'ok':s===i.cur?(s.prod>0?'cur part':'cur'):s.prod>0?'part':''}" title="${esc(cleanStep(s.name))}"></i>`).join('');
 const now=i.cls==='hold'?`<span class="js-pill hold">⛔ On hold</span><span>${esc(j.hold)}</span>`
  :i.cur?`<span class="js-pill">${esc(cleanStep(i.cur.name))}</span><span><b>${fmt(i.cur.prod)}</b> / ${fmt(i.cur.plan)}</span>`
  :i.disp.length?`<span class="js-pill disp">🚚 Dispatched</span><span>${esc(fmtD(i.disp[0][0]))} · ${esc(i.disp[0][1])}</span>`
  :`<span class="js-pill ready">✓ All processes done</span><span>waiting for dispatch</span>`;
 return `<div class="js-card js-job ${i.cls}" data-jswo="${esc(j.wo)}">
 <div class="js-h"><div class="js-t"><b>${esc(j.product||j.item)}</b><small>🏢 ${esc(j.customer)}</small></div><span class="js-badge ${i.cls}">${esc(i.status)}</span></div>
 <div class="js-tags"><span>JC <b>${esc(j.jc)}</b></span><span>WO <b>${esc(j.wo)}</b></span><span>${esc(j.item)}</span><span>📅 ${esc(fmtD(j.date))}</span></div>
 <div class="js-now">${now}</div>
 <div class="js-track">${track}</div><div class="js-meta"><span>${i.nDone}/${i.steps.length} processes · ${i.pct}%</span><span class="js-more">${open?'Hide ▲':'Details ▼'}</span></div>
 ${open?`<div class="js-steps">${i.steps.map(s=>{const ok=okS(s);return `<div class="js-step ${ok?'ok':s.prod>0?'part':''}"><span class="js-dot">${ok?'✓':s.prod>0?'◐':''}</span><span class="js-sn">${esc(cleanStep(s.name))}${s.last?`<small>${esc(s.last)}</small>`:''}</span><span class="js-sq">${fmt(s.prod)} / ${fmt(s.plan)}</span></div>`}).join('')}
 ${i.disp.length?`<div class="js-disp"><b>🚚 Dispatch (this item, after planning)</b>${i.disp.map(x=>`<div>${esc(fmtD(x[0]))} · ${esc(x[1])} · <b>${fmt(x[2])}</b> pcs</div>`).join('')}</div>`:''}</div>`:''}</div>`;}

/* ---------- Admin: marketing people + customer ticks ---------- */
async function loadAdmin(){S.err='';try{S.admin=await rpc('jobstat_admin_list',{p_code:ls.get(CODE_KEY)});}catch(e){S.err=e.message;S.admin=null;}draw();}
function adminHtml(){const a=S.admin;if(!a)return `<div class="js-card">Loading…</div>`;
 if(S.edit)return editHtml();
 return `<div class="js-top"><div><b>Marketing access</b><small>Add a person, tick their customers, give them the code shown once.</small></div><div class="js-actions"><button type="button" id="jsAdd">+ Add person</button><button type="button" id="jsBack" class="secondary">Back to jobs</button></div></div>
 ${S.newCode?`<div class="js-card js-code"><b>Code for ${esc(S.newCode.name)}: <span>${esc(S.newCode.code)}</span></b><small>Shown only now — note it and give it to ${esc(S.newCode.name)}. They enter it once in Portal → Job Status.</small></div>`:''}
 ${S.err?`<p class="js-err">${esc(S.err)}</p>`:''}
 <div class="js-list">${a.people.map(p=>`<div class="js-card js-person"><div><b>${esc(p.name)}</b>${p.active?'':' <span class="js-badge hold">Inactive</span>'}<small>${p.admin?'Admin · all customers':(p.customers.length?p.customers.length+' customers: '+esc(p.customers.slice(0,4).join(', '))+(p.customers.length>4?' …':''):'No customers yet')}</small></div>${p.admin?'':`<button type="button" class="secondary" data-jsedit="${p.id}">Edit</button>`}</div>`).join('')}</div>`;}
function editHtml(){const e=S.edit,a=S.admin,q=S.custQ.trim().toLowerCase();const list=a.customers.filter(c=>!q||c.toLowerCase().includes(q));
 return `<div class="js-top"><div><b>${e.id?'Edit '+esc(e.name):'Add marketing person'}</b><small>${e.sel.size} customers ticked</small></div><div class="js-actions"><button type="button" id="jsCancel" class="secondary">Cancel</button></div></div>
 <div class="js-card"><label class="js-lbl">Name<input id="jsName" value="${esc(e.name)}" placeholder="e.g. RAHUL"></label>
 ${e.id?`<label class="js-chk"><input type="checkbox" id="jsActive" ${e.active?'checked':''}> Active</label><label class="js-chk"><input type="checkbox" id="jsNewCode"> Make a new code (old code stops working)</label>`:''}
 <input id="jsCustQ" class="js-search" placeholder="Search customer…" value="${esc(S.custQ)}">
 <div class="js-cust">${list.map(c=>`<label class="js-chk"><input type="checkbox" data-jscust="${esc(c)}" ${e.sel.has(c)?'checked':''}> ${esc(c)}</label>`).join('')||'<p class="muted">No customer matches.</p>'}</div>
 ${S.err?`<p class="js-err">${esc(S.err)}</p>`:''}<button type="button" id="jsSave">${e.id?'Save':'Save and create code'}</button></div>`;}

function draw(){if(!root||!root.isConnected)return;
 const code=ls.get(CODE_KEY);
 if(false&&S.view==='altpaper'){root.innerHTML='<div id="apRoot"></div>';import('./altpaper.js?v=1').then(m=>m.mountAltPaper(root.querySelector('#apRoot'),code,()=>{S.view='';draw();})).catch(e=>{root.innerHTML='<div class="js-card js-err">'+esc(e.message)+'</div>';});return;}
 if(code&&S.data?.planfg&&S.view==='dispatch'){
 root.innerHTML='<div id="dispatchRoot"></div>'
 const host=root.querySelector('#dispatchRoot')
 const end=Date.now()+19800000,iso=t=>new Date(t).toISOString().slice(0,10)
 import('./dispatch-quantities.js?v=vehicle-split1').then(m=>{
 if(host.isConnected)m.mount(host,S.data.name,(from,to)=>rpc('planfg_data',{p_code:code,p_from:from,p_to:to}),()=>{S.view='';draw()},undefined,()=>rpc('pv3_list_jobs',{}),()=>rpc('jobstat_list',{p_code:code,p_days:45}),rpc)
 }).catch(e=>{host.textContent=e.message})
 return
 }
 if(code&&S.view==='planfg'){root.innerHTML='<div id="pfRoot"></div>';import('./planfg.js?v=5').then(m=>m.mountPlanFg(root.querySelector('#pfRoot'),code,()=>{S.view='';draw();})).catch(e=>{root.innerHTML='<div class="js-card js-err">'+esc(e.message)+'</div>';});return;}
 root.innerHTML=!code?codeForm():S.admin!==null&&S.view==='admin'?adminHtml():S.data?listHtml():`<div class="js-card">${S.busy?'Loading jobs…':esc(S.err||'Loading…')}</div>`;
 bind();}
function bind(){const $=s=>root.querySelector(s);
 const f=$('#jsCodeForm');if(f)f.onsubmit=e=>{e.preventDefault();const v=$('#jsCode').value.trim();if(!/^\d{6}$/.test(v)){S.err='Enter the 6-digit code';draw();return;}ls.set(CODE_KEY,v);ls.set(OWNER_KEY,sessTag());ls.del(CACHE_KEY);S.data=null;load(true);};
 if($('#jsSearch'))$('#jsSearch').oninput=e=>{S.q=e.target.value;const pos=e.target.selectionStart;draw();const s=root.querySelector('#jsSearch');if(s){s.focus();s.setSelectionRange(pos,pos);}};
 root.querySelectorAll('[data-jsf]').forEach(b=>b.onclick=()=>{S.filter=b.dataset.jsf;draw();});
 root.querySelectorAll('.js-job').forEach(c=>c.onclick=()=>{const w=c.dataset.jswo;S.open.has(w)?S.open.delete(w):S.open.add(w);draw();});
 if($('#jsDays'))$('#jsDays').onchange=e=>{S.days=Number(e.target.value);load(true);};
 if($('#jsRefresh'))$('#jsRefresh').onclick=()=>load(true);
 if($('#jsLogout'))$('#jsLogout').onclick=()=>{if(!confirm('Remove the saved code from this device?'))return;ls.del(CODE_KEY);ls.del(CACHE_KEY);S.data=null;S.admin=null;S.view='';draw();};
 if($('#jsManage'))$('#jsManage').onclick=()=>{S.view='admin';S.admin=S.admin||null;S.newCode=null;if(!S.admin){S.admin={people:[],customers:[]};draw();}loadAdmin();};
 if($('#jsDispatch'))$('#jsDispatch').onclick=()=>{S.view='dispatch';draw()}
 if($('#jsPlanFg'))$('#jsPlanFg').onclick=()=>{S.view='planfg';draw();};
 if($('#jsAltPaper'))$('#jsAltPaper').onclick=()=>{S.view='altpaper';draw();};
 if($('#jsBack'))$('#jsBack').onclick=()=>{S.view='';S.newCode=null;draw();};
 if($('#jsAdd'))$('#jsAdd').onclick=()=>{S.edit={id:null,name:'',active:true,sel:new Set()};S.custQ='';S.newCode=null;draw();};
 root.querySelectorAll('[data-jsedit]').forEach(b=>b.onclick=()=>{const p=S.admin.people.find(x=>String(x.id)===b.dataset.jsedit);S.edit={id:p.id,name:p.name,active:p.active,sel:new Set(p.customers)};S.custQ='';S.newCode=null;draw();});
 if($('#jsCancel'))$('#jsCancel').onclick=()=>{S.edit=null;S.err='';draw();};
 if($('#jsName'))$('#jsName').oninput=e=>{S.edit.name=e.target.value;};
 if($('#jsActive'))$('#jsActive').onchange=e=>{S.edit.active=e.target.checked;};
 if($('#jsCustQ'))$('#jsCustQ').oninput=e=>{S.custQ=e.target.value;const pos=e.target.selectionStart;draw();const s=root.querySelector('#jsCustQ');if(s){s.focus();s.setSelectionRange(pos,pos);}};
 root.querySelectorAll('[data-jscust]').forEach(cb=>cb.onchange=()=>{cb.checked?S.edit.sel.add(cb.dataset.jscust):S.edit.sel.delete(cb.dataset.jscust);const h=root.querySelector('.js-top small');if(h)h.textContent=S.edit.sel.size+' customers ticked';});
 if($('#jsSave'))$('#jsSave').onclick=async()=>{const e=S.edit;const btn=$('#jsSave');btn.disabled=true;S.err='';
  try{const r=await rpc('jobstat_admin_save',{p_code:ls.get(CODE_KEY),p_id:e.id,p_name:e.name,p_customers:[...e.sel],p_active:e.active,p_new_code:!!(root.querySelector('#jsNewCode')||{}).checked});
   S.newCode=r.code?{name:e.name.trim().toUpperCase(),code:r.code}:null;S.edit=null;await loadAdmin();}
  catch(x){S.err=x.message;btn.disabled=false;draw();}};}

const CSS=`.js-root{max-width:960px;--jbg:#fff;--jln:#e4e9ee;--jmu:#64748b;--jtx:#1e293b}
.js-card{background:var(--jbg);border:1px solid var(--jln);border-radius:16px;padding:14px 16px;margin:0 0 12px;box-shadow:0 1px 2px rgba(15,23,42,.04)}
.js-login{text-align:center;padding:26px 18px}.js-login form{display:flex;gap:8px;margin-top:12px}.js-login input{flex:1;font-size:22px;letter-spacing:6px;text-align:center}
.js-hero{background:linear-gradient(135deg,#1f2d36 0%,#2f4350 60%,#a8551f 160%);color:#fff;border-radius:20px;padding:16px;margin-bottom:12px;box-shadow:0 8px 24px rgba(31,45,54,.18)}
.js-who{display:flex;gap:12px;align-items:center;margin-bottom:14px}.js-who b{font-size:17px;letter-spacing:.2px}.js-who small{display:block;color:#cbd5dc;font-size:12px;margin-top:2px}
.js-av{flex:none;width:42px;height:42px;border-radius:50%;display:grid;place-items:center;font-weight:800;background:#e07b2e;color:#fff;box-shadow:0 0 0 3px rgba(255,255,255,.15)}
.js-tiles{display:grid;grid-template-columns:repeat(6,1fr);gap:8px}
.js-tile{all:unset;box-sizing:border-box;cursor:pointer;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.12);border-radius:14px;padding:9px 8px;text-align:center;transition:.15s}
.js-tile:hover{background:rgba(255,255,255,.16)}.js-tile b{display:block;font-size:22px;line-height:1.15;color:#fff}.js-tile small{display:block;font-size:11px;color:#d6dee4;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.js-ti{display:block;font-size:15px;line-height:1;margin-bottom:3px;opacity:.9}
.js-tile.on{background:#fff;border-color:#fff}.js-tile.on b{color:#1f2d36}.js-tile.on small{color:#475569}
.js-tile.t-prog.on b{color:#c2570c}.js-tile.t-ready.on b{color:#15803d}.js-tile.t-disp.on b{color:#1d5fb8}.js-tile.t-hold.on b{color:#c0392b}
.js-bar2{display:flex;gap:8px;align-items:center;margin-bottom:8px;padding:2px 0}
.js-sw{flex:1;display:flex;align-items:center;gap:6px;background:#fff;border:1px solid var(--jln);border-radius:14px;padding:0 12px}
.js-sw span{opacity:.55}.js-search{flex:1;border:0!important;outline:0;box-shadow:none!important;background:transparent;padding:11px 0;font-size:14px;min-width:0}
.js-actions{display:flex;gap:6px;align-items:center}.js-actions select{width:auto;border-radius:12px;padding:9px 8px;font-size:13px}
.js-btn{background:#fff;color:var(--jtx);border:1px solid var(--jln);border-radius:12px;padding:9px 11px;font-size:15px;line-height:1;cursor:pointer;white-space:nowrap}.js-btn.wide{font-size:13px;font-weight:700}
.js-count{font-size:12px;color:var(--jmu);margin:2px 2px 8px;font-weight:600;text-transform:uppercase;letter-spacing:.6px}
.js-job{cursor:pointer;position:relative;overflow:hidden;padding-left:20px;transition:box-shadow .15s,transform .15s}
.js-job:hover{box-shadow:0 6px 18px rgba(15,23,42,.08)}.js-job:before{content:"";position:absolute;left:0;top:0;bottom:0;width:5px;background:#cbd5e1}
.js-job.prog:before{background:#ea8a2f}.js-job.ready:before{background:#22a06b}.js-job.disp:before{background:#2f74d0}.js-job.hold:before{background:#d64545}
.js-h{display:flex;justify-content:space-between;gap:10px;align-items:flex-start}.js-t b{display:block;font-size:15.5px;color:var(--jtx);line-height:1.3}.js-t small{display:block;color:var(--jmu);margin-top:3px;font-size:13px}
.js-badge{font-size:10.5px;font-weight:800;letter-spacing:.4px;padding:5px 10px;border-radius:20px;white-space:nowrap;background:#eef2f6;color:#64748b;text-transform:uppercase}
.js-badge.prog{background:#fff1e3;color:#c2570c}.js-badge.ready{background:#e3f6ec;color:#15803d}.js-badge.disp{background:#e4effc;color:#1d5fb8}.js-badge.hold{background:#fde7e7;color:#c0392b}
.js-tags{display:flex;gap:6px 12px;flex-wrap:wrap;margin:9px 0 10px;font-size:12px;color:var(--jmu)}.js-tags b{color:var(--jtx)}
.js-now{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:13.5px;color:var(--jtx);margin-bottom:10px}
.js-pill{background:#fff1e3;color:#c2570c;font-weight:700;border-radius:8px;padding:4px 9px;font-size:13px}.js-pill.ready{background:#e3f6ec;color:#15803d}.js-pill.disp{background:#e4effc;color:#1d5fb8}.js-pill.hold{background:#fde7e7;color:#c0392b}
.js-job.wait .js-pill{background:#eef2f6;color:#475569}
.js-track{display:flex;gap:4px}.js-track i{flex:1;height:7px;border-radius:6px;background:#e7ecf1}
.js-track i.ok{background:#22a06b}.js-track i.part{background:#f3b06b}.js-track i.cur{box-shadow:0 0 0 2px #fff,0 0 0 3.5px #ea8a2f}.js-job.wait .js-track i.cur{box-shadow:0 0 0 2px #fff,0 0 0 3.5px #94a3b8}.js-job.hold .js-track i.cur{box-shadow:0 0 0 2px #fff,0 0 0 3.5px #d64545}
.js-meta{display:flex;justify-content:space-between;font-size:12px;color:var(--jmu);margin-top:7px}.js-more{color:#a8551f;font-weight:700}
.js-steps{margin-top:12px;border-top:1px dashed var(--jln);padding-top:6px}
.js-step{display:flex;align-items:center;gap:10px;font-size:13px;padding:7px 0;color:#94a3b8;border-bottom:1px solid #f1f4f7}.js-step:last-child{border-bottom:0}
.js-dot{flex:none;width:20px;height:20px;border-radius:50%;display:grid;place-items:center;font-size:11px;font-weight:800;border:2px solid #d5dde5;color:#fff}
.js-step.ok .js-dot{background:#22a06b;border-color:#22a06b}.js-step.part .js-dot{background:#fff;border-color:#ea8a2f;color:#ea8a2f}
.js-sn{flex:1;color:var(--jtx);font-weight:600}.js-step:not(.ok):not(.part) .js-sn{color:#94a3b8;font-weight:500}.js-sn small{display:block;font-weight:400;color:var(--jmu);font-size:11.5px}
.js-sq{font-variant-numeric:tabular-nums;color:var(--jmu);white-space:nowrap}.js-step.ok .js-sq{color:#15803d}.js-step.part .js-sq{color:#c2570c;font-weight:700}
.js-disp{margin-top:10px;background:#eef5fe;border-radius:12px;padding:10px 12px;font-size:13px;line-height:1.7}.js-empty{text-align:center;color:var(--jmu);padding:28px}
.js-err{color:#c0392b;font-weight:600}
.js-top{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:10px}.js-top small{display:block;color:#5d6b74;font-size:12px}
.js-person{display:flex;justify-content:space-between;align-items:center;gap:10px}.js-person small{display:block;color:#5d6b74}
.js-lbl{display:block;font-weight:600;margin-bottom:10px}.js-lbl input{box-sizing:border-box;display:block;width:100%;margin-top:4px}.js-chk{display:flex;gap:8px;align-items:center;padding:6px 0;font-size:14px}
.js-cust{max-height:50vh;overflow:auto;border:1px solid #e2e7ea;border-radius:10px;padding:4px 10px;margin-bottom:12px}.js-code span{font-size:24px;letter-spacing:4px;color:#b54708}.js-code small{display:block;color:#5d6b74}
@media(max-width:700px){.js-tiles{grid-template-columns:repeat(3,1fr)}.js-hero{border-radius:18px;padding:14px}.js-tile b{font-size:20px}
 .js-bar2{flex-wrap:wrap}.js-sw{flex-basis:100%}.js-actions{width:100%}.js-actions select{flex:1}.js-btn.wide{flex:2}
 .js-h{gap:8px}.js-badge{font-size:9.5px;padding:4px 8px}}`;
export function mountJobStatus(el){if(!el)return;root=el;root.classList.add('js-root');
 if(ls.get(CODE_KEY)&&ls.get(OWNER_KEY)!==sessTag()){ls.del(CODE_KEY);ls.del(CACHE_KEY);ls.del(OWNER_KEY);S.data=null;S.admin=null;S.view='';}
 if(!document.getElementById('jsCss')){const s=document.createElement('style');s.id='jsCss';s.textContent=CSS;document.head.appendChild(s);}
 draw();load(false);}

// Isolated planning entry point. No job-status session or code is requested.
export async function openDispatchPlan(host,owner,manager){
 const m=await import('./dispatch-quantities.js?v=vehicle-split1')
 if(!host.isConnected)return
 host.textContent=''
 m.mount(host,owner,null,null,null,()=>rpc('pv3_list_jobs',{}),null,rpc,manager)
}
