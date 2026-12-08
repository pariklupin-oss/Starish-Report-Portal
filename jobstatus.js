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
 const chip=(k,l)=>`<button type="button" class="js-chip ${S.filter===k?'on':''}" data-jsf="${k}">${l} <b>${count(k)}</b></button>`;
 const at=d.at?new Date(d.at).toLocaleString('en-IN',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}):'';
 return `<div class="js-top"><div><b>${esc(d.name)}</b><small>${d.all?'All customers':'Your customers'} · last ${d.days} days · updated ${esc(at)}</small></div>
 <div class="js-actions"><select id="jsDays">${[7,20,45].map(x=>`<option value="${x}" ${S.days===x?'selected':''}>${x} days</option>`).join('')}</select><button type="button" id="jsRefresh" class="secondary">${S.busy?'Loading…':'Refresh'}</button>${d.admin?'<button type="button" id="jsManage" class="secondary">Marketing access</button>':''}<button type="button" id="jsLogout" class="secondary">Change code</button></div></div>
 <input id="jsSearch" class="js-search" placeholder="Search product, customer, JC or WO…" value="${esc(S.q)}">
 <div class="js-chips">${chip('all','All')}${chip('prog','In progress')}${chip('wait','Not started')}${chip('ready','Ready to dispatch')}${chip('disp','Dispatched')}${chip('hold','On hold')}</div>
 ${S.err?`<p class="js-err">${esc(S.err)}</p>`:''}
 <div class="js-list">${shown.length?shown.map(cardHtml).join(''):'<div class="js-card muted">No jobs found.</div>'}</div>`;}

function cardHtml(j){const i=j._i,open=S.open.has(j.wo);const fmtD=s=>s?String(s).slice(0,10).split('-').reverse().join('-'):'';
 return `<div class="js-card js-job ${i.cls}" data-jswo="${esc(j.wo)}">
 <div class="js-h"><div class="js-t"><b>${esc(j.product||j.item)}</b><small>${esc(j.customer)}</small></div><span class="js-badge ${i.cls}">${esc(i.status)}</span></div>
 <div class="js-tags"><span>JC <b>${esc(j.jc)}</b></span><span>WO <b>${esc(j.wo)}</b></span><span>Item <b>${esc(j.item)}</b></span><span>Planned <b>${esc(fmtD(j.date))}</b></span></div>
 <div class="js-now">${i.cls==='hold'?`On hold: ${esc(j.hold)}`:i.cur?`Currently at: <b>${esc(cleanStep(i.cur.name))}</b> · ${fmt(i.cur.prod)} / ${fmt(i.cur.plan)}`:i.disp.length?`Dispatched on <b>${esc(fmtD(i.disp[0][0]))}</b> · ${esc(i.disp[0][1])}`:'<b>All processes done</b> · waiting for dispatch'}</div>
 <div class="js-bar"><i style="width:${i.pct}%"></i></div><div class="js-meta"><span>${i.nDone}/${i.steps.length} processes</span><span>${open?'Hide details ▲':'Tap for details ▼'}</span></div>
 ${open?`<div class="js-steps">${i.steps.map(s=>{const ok=s.plan>0?s.prod>=s.plan*0.98:s.prod>0;return `<div class="js-step ${ok?'ok':s.prod>0?'part':''}"><span>${ok?'✓':s.prod>0?'◐':'○'} ${esc(cleanStep(s.name))}</span><span>${fmt(s.prod)} / ${fmt(s.plan)}${s.last?` · ${esc(s.last)}`:''}</span></div>`}).join('')}
 ${i.disp.length?`<div class="js-disp"><b>Dispatch (this item, after planning)</b>${i.disp.map(x=>`<div>${esc(fmtD(x[0]))} · ${esc(x[1])} · ${fmt(x[2])} pcs</div>`).join('')}</div>`:''}</div>`:''}</div>`;}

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

const CSS=`.js-root{max-width:900px}.js-card{background:#fff;border:1px solid #e2e7ea;border-radius:14px;padding:14px 16px;margin:0 0 12px}
.js-login form{display:flex;gap:8px;margin-top:10px}.js-login input{flex:1;font-size:20px;letter-spacing:3px}
.js-top{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:10px}.js-top small{display:block;color:#5d6b74;font-size:12px}
.js-actions{display:flex;gap:6px;flex-wrap:wrap}.js-search{box-sizing:border-box;width:100%;margin:0 0 10px;padding:10px 12px;border-radius:12px}
.js-chips{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px}.js-chip{background:#fff;color:#1f2b33;border:1px solid #d5dde2;border-radius:20px;padding:6px 12px;font-size:13px}.js-chip.on{background:#25333b;color:#fff;border-color:#25333b}
.js-job{cursor:pointer}.js-h{display:flex;justify-content:space-between;gap:10px}.js-t b{display:block;font-size:15px}.js-t small{color:#5d6b74}
.js-badge{font-size:11px;font-weight:800;padding:4px 9px;border-radius:20px;white-space:nowrap;height:fit-content;background:#eef2f5;color:#5d6b74;text-transform:uppercase}
.js-badge.prog{background:#fff3e0;color:#b54708}.js-badge.ready{background:#e7f6ee;color:#138a5b}.js-badge.disp{background:#e5f0fb;color:#0b5cad}.js-badge.hold{background:#fde8e6;color:#c0392b}
.js-tags{display:flex;gap:6px;flex-wrap:wrap;margin:8px 0}.js-tags span{font-size:12px;border:1px solid #e2e7ea;border-radius:8px;padding:3px 8px;color:#5d6b74}.js-tags b{color:#1f2b33}
.js-now{font-size:14px;margin:4px 0 8px}.js-bar{height:6px;background:#eef2f5;border-radius:6px;overflow:hidden}.js-bar i{display:block;height:100%;background:#e8a33d}
.js-job.disp .js-bar i,.js-job.ready .js-bar i{background:#2fa36b}.js-meta{display:flex;justify-content:space-between;font-size:12px;color:#5d6b74;margin-top:4px}
.js-steps{margin-top:10px;border-top:1px dashed #e2e7ea;padding-top:8px}.js-step{display:flex;justify-content:space-between;gap:8px;font-size:13px;padding:5px 0;color:#8a979f}.js-step.ok{color:#138a5b}.js-step.part{color:#b54708;font-weight:600}
.js-disp{margin-top:8px;background:#f2f8ff;border-radius:10px;padding:8px 10px;font-size:13px}.js-err{color:#c0392b;font-weight:600}
.js-person{display:flex;justify-content:space-between;align-items:center;gap:10px}.js-person small{display:block;color:#5d6b74}
.js-lbl{display:block;font-weight:600;margin-bottom:10px}.js-lbl input{box-sizing:border-box;display:block;width:100%;margin-top:4px}.js-chk{display:flex;gap:8px;align-items:center;padding:6px 0;font-size:14px}
.js-cust{max-height:50vh;overflow:auto;border:1px solid #e2e7ea;border-radius:10px;padding:4px 10px;margin-bottom:12px}.js-code span{font-size:24px;letter-spacing:4px;color:#b54708}.js-code small{display:block;color:#5d6b74}
@media(max-width:600px){.js-step{flex-direction:column;gap:0}.js-h{flex-direction:column}.js-badge{align-self:flex-start}}`;
export function mountJobStatus(el){if(!el)return;root=el;root.classList.add('js-root');
 if(ls.get(CODE_KEY)&&ls.get(OWNER_KEY)!==sessTag()){ls.del(CODE_KEY);ls.del(CACHE_KEY);ls.del(OWNER_KEY);S.data=null;S.admin=null;S.view='';}
 if(!document.getElementById('jsCss')){const s=document.createElement('style');s.id='jsCss';s.textContent=CSS;document.head.appendChild(s);}
 draw();load(false);}
