/* Plan vs FG Stock (10-12-2026) — daily planning (Production V3 SQL) compared with FG store stock (FG web app SQL).
   Actual Need = Plan Qty - FG stock that was already there before the plan date (same item code + same customer).
   Access: Job Status code with planfg = true (Mukesh, Owner, Rajesh). */
const URL_='https://axgyeppfrcmhwrpxztvv.supabase.co/rest/v1/rpc/',KEY_='sb_publishable_fVX7S1YB3Zank8FTUmlpXg_v0nkwLCT';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>Number(v)||0,fmt=v=>Math.round(num(v)).toLocaleString('en-IN');
const dmy=s=>s?String(s).slice(0,10).split('-').reverse().join('-'):'';
const iso=d=>new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10);
const ck=c=>String(c||'').replace(/\s+/g,' ').trim().replace(/\s*\([^()]*\)\s*$/,'').replace(/\s*[-–—]?\s*Unit\b.*$/i,'').toLowerCase().replace(/[^a-z0-9]/g,'');
async function rpc(fn,body){const r=await fetch(URL_+fn,{method:'POST',headers:{apikey:KEY_,Authorization:'Bearer '+KEY_,'Content-Type':'application/json'},body:JSON.stringify(body)});const t=await r.text();let j=null;try{j=t?JSON.parse(t):null}catch{}if(!r.ok)throw Error((j&&(j.message||j.hint))||('Server error '+r.status));return j;}

const P={root:null,code:'',back:null,data:null,busy:false,err:'',from:'',to:'',filter:'alert',q:'',tab:'plan'};

// Allocate FG stock across job cards of the same item+customer on the same plan date (first WO gets stock first).
function rows(){const d=P.data;if(!d)return [];
 const jobs=(d.jobs||[]).slice().sort((a,b)=>a.date===b.date?String(a.wo).localeCompare(String(b.wo)):a.date<b.date?-1:1);
 const left={};
 return jobs.map(j=>{const key=j.code+'|'+ck(j.customer)+'|'+j.date;if(!(key in left))left[key]={q:Math.max(0,num(j.fg_before)),wo:''};const L=left[key];
  const plan=num(j.plan),use=Math.min(plan,L.q);L.q-=use;if(use>0&&!L.wo)L.wo=j.wo;const need=Math.max(0,plan-use);const given=use===0&&num(j.fg_before)>0?L.wo:'';
  const st=plan<=0?'ok':use<=0?'ok':need===0?'stop':'less';
  return Object.assign({},j,{plan,use,need,st,given});}).reverse();}

function summary(rs){const stop=rs.filter(r=>r.st==='stop'),less=rs.filter(r=>r.st==='less');
 return {stop:stop.length,less:less.length,use:rs.reduce((a,r)=>a+r.use,0),plan:rs.reduce((a,r)=>a+r.plan,0),jobs:rs.length};}

function html(){const d=P.data;
 const head=`<div class="pf-top"><button type="button" id="pfBack" class="pf-btn">← Job Status</button><h2>Plan vs FG Stock</h2></div>`;
 if(!d)return head+`<div class="pf-card">${P.busy?'Loading…':esc(P.err||'Loading…')}</div>`;
 const rs=rows(),s=summary(rs),old=d.old||[];const o90=old.filter(o=>num(o.days)>=90).length,o60=old.filter(o=>num(o.days)>=60).length;
 const lag=d.fg_last&&d.today?Math.round((new Date(d.today)-new Date(d.fg_last))/864e5):0;
 const q=P.q.trim().toLowerCase();
 const shown=rs.filter(r=>(P.filter==='all'||r.st===P.filter||(P.filter==='alert'&&r.st!=='ok'))&&(!q||[r.wo,r.jc,r.code,r.customer,r.model].join(' ').toLowerCase().includes(q)));
 const chip=(k,l,n)=>`<button type="button" class="pf-chip ${P.filter===k?'on':''} c-${k}" data-pff="${k}">${l} <b>${n}</b></button>`;
 const alertBox=(s.stop||s.less||o90)?`<div class="pf-alert"><b>⚠ ALERT:</b> <b>${s.stop}</b> job card${s.stop===1?'':'s'} fully covered by FG stock — stop production · <b>${s.less}</b> job card${s.less===1?'':'s'} to reduce · <b>${fmt(s.use)}</b> boxes can be supplied from FG${o90?` · <b>${o90}</b> item${o90===1?'':'s'} older than 90 days`:''}</div>`:'<div class="pf-okbox">✓ No job card in this period overlaps with FG stock.</div>';
 const lagBox=lag>1?`<div class="pf-warn">Last FG app entry is dated ${esc(dmy(d.fg_last))} (${lag} days ago). FG stock is correct only when FG inward/dispatch entries are made on time.</div>`:'';
 const tabs=`<div class="pf-tabs"><button type="button" data-pft="plan" class="${P.tab==='plan'?'on':''}">Planning check <b>${rs.length}</b></button><button type="button" data-pft="old" class="${P.tab==='old'?'on':''}">Old FG stock <b class="${o60?'red':''}">${old.length}</b></button></div>`;
 const bar=`<div class="pf-bar"><label>From<input type="date" id="pfFrom" value="${esc(P.from)}"></label><label>To<input type="date" id="pfTo" value="${esc(P.to)}"></label><button type="button" id="pfLoad" class="pf-btn">${P.busy?'…':'⟳ Load'}</button><button type="button" id="pfXls" class="pf-btn">⬇ Excel</button><input id="pfQ" class="pf-q" placeholder="Search WO, item, customer…" value="${esc(P.q)}"></div>`;
 let body='';
 if(P.tab==='plan'){
  body=`<div class="pf-chips">${chip('all','All',rs.length)}${chip('alert','Alert',s.stop+s.less)}${chip('stop','No production needed',s.stop)}${chip('less','Reduce qty',s.less)}${chip('ok','OK',rs.length-s.stop-s.less)}</div>
  <div class="pf-wrap"><table class="pf-t"><thead><tr><th>Plan date</th><th>WO / JC</th><th>Customer</th><th>Item</th><th class="n">Plan qty</th><th class="n">FG stock (before plan)</th><th class="n">Actual need</th><th>Status</th><th class="n">FG now</th><th>FG last inward</th></tr></thead><tbody>
  ${shown.map(r=>`<tr class="r-${r.st}"><td>${esc(dmy(r.date))}</td><td><b>${esc(r.wo)}</b><small>JC ${esc(r.jc)}${r.started?' · started':''}</small></td><td>${esc(r.customer)}</td><td><b>${esc(r.code)}</b><small>${esc(r.model)}</small></td><td class="n">${fmt(r.plan)}</td><td class="n">${r.use?`<b>${fmt(r.fg_before)}</b>`:r.given?`${fmt(r.fg_before)}<small>allocated to WO ${esc(r.given)}</small>`:fmt(r.fg_before)}</td><td class="n need">${fmt(r.need)}</td><td class="st">${r.st==='stop'?'<b class="red">❌ No production needed — supply from FG</b>':r.st==='less'?`<b class="red">⚠ Make only ${fmt(r.need)}</b>`:'<span class="green">✓ OK</span>'}</td><td class="n">${fmt(r.fg_now)}</td><td>${esc(dmy(r.last_in))}</td></tr>`).join('')||`<tr><td colspan="10" class="pf-empty">${rs.length?'No job cards in this filter. Click "All".':'Planning for these dates has not reached the system (SQL) yet. Import the ERP planning to SQL from the Control Center, then click "Load".'}</td></tr>`}
  </tbody></table></div>
  <p class="pf-note">FG stock = FG store stock of the same item and customer up to the day before the plan date. Goods made by the same job card are not counted. If the same item has more than one job card on a day, the stock is allocated to the first job card. The stock may be reserved for another order — confirm with the FG incharge before stopping production.</p>`;
 }else{
  const shownO=old.filter(o=>!q||[o.code,o.customer,o.name].join(' ').toLowerCase().includes(q));
  body=`<div class="pf-wrap"><table class="pf-t"><thead><tr><th>Item</th><th>Customer</th><th class="n">FG stock</th><th>Oldest stock since</th><th class="n">Age (days)</th><th>Last planning</th><th>Alert</th></tr></thead><tbody>
  ${shownO.map(o=>{const dd=num(o.days),cls=dd>=90?'r-stop':dd>=60?'r-less':'';return `<tr class="${cls}"><td><b>${esc(o.code)}</b><small>${esc(o.name)}</small></td><td>${esc(o.customer)}</td><td class="n"><b>${fmt(o.stock)}</b></td><td>${o.opening?`before ${esc(dmy(o.oldest))} (opening)`:esc(dmy(o.oldest))}</td><td class="n">${dd>=60?`<b class="red">${dd}${o.opening?'+':''}</b>`:dd+(o.opening?'+':'')}</td><td>${o.lastplan?esc(dmy(o.lastplan)):'—'}</td><td>${dd>=90?'<b class="red">⚠ ALERT — 90+ days</b>':dd>=60?'<b class="red">60+ days</b>':''}</td></tr>`;}).join('')||'<tr><td colspan="7" class="pf-empty">No stock older than 30 days.</td></tr>'}
  </tbody></table></div>
  <p class="pf-note">FIFO is assumed: goods received first are dispatched first. "Opening" = opening stock of ${esc(dmy(d.opening_date))}; its real receipt date is not in the FG app, so its age is shown with "+". Only stock older than 30 days is listed.</p>`;
 }
 return head+alertBox+lagBox+tabs+bar+body;}

function xls(){const d=P.data;if(!d)return;let t;
 if(P.tab==='plan'){const rs=rows();t='<tr><th>Plan date</th><th>WO</th><th>JC</th><th>Customer</th><th>Item code</th><th>Item</th><th>Plan qty</th><th>FG stock before plan</th><th>Actual need</th><th>Status</th><th>FG now</th><th>FG last inward</th></tr>'+rs.map(r=>{const st=r.st==='stop'?'No production needed - supply from FG':r.st==='less'?'Make only '+r.need:'OK';const red=r.st!=='ok'?' style="color:#c00;font-weight:bold"':'';return `<tr${red}><td>${esc(dmy(r.date))}</td><td>${esc(r.wo)}</td><td>${esc(r.jc)}</td><td>${esc(r.customer)}</td><td>${esc(r.code)}</td><td>${esc(r.model)}</td><td>${r.plan}</td><td>${num(r.fg_before)}</td><td>${r.need}</td><td>${st}</td><td>${num(r.fg_now)}</td><td>${esc(dmy(r.last_in))}</td></tr>`;}).join('');}
 else t='<tr><th>Item code</th><th>Item</th><th>Customer</th><th>FG stock</th><th>Oldest</th><th>Days</th><th>Last planning</th><th>Alert</th></tr>'+(d.old||[]).map(o=>{const dd=num(o.days),red=dd>=60?' style="color:#c00;font-weight:bold"':'';return `<tr${red}><td>${esc(o.code)}</td><td>${esc(o.name)}</td><td>${esc(o.customer)}</td><td>${num(o.stock)}</td><td>${esc(dmy(o.oldest))}${o.opening?' (opening)':''}</td><td>${dd}${o.opening?'+':''}</td><td>${esc(dmy(o.lastplan))}</td><td>${dd>=90?'ALERT 90+':dd>=60?'60+':''}</td></tr>`;}).join('');
 const blob=new Blob(['﻿<html><head><meta charset="utf-8"></head><body><table border="1">'+t+'</table></body></html>'],{type:'application/vnd.ms-excel'});
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=(P.tab==='plan'?'Plan_vs_FG_':'Old_FG_Stock_')+P.from+'_to_'+P.to+'.xls';document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},500);}

async function load(){if(P.busy)return;P.busy=true;P.err='';draw();
 try{P.data=await rpc('planfg_data',{p_code:P.code,p_from:P.from,p_to:P.to});P.from=P.data.from;P.to=P.data.to;}
 catch(e){P.err=e.message;}finally{P.busy=false;draw();}}

function draw(){const r=P.root;if(!r||!r.isConnected)return;r.innerHTML=html();const $=s=>r.querySelector(s);
 if($('#pfBack'))$('#pfBack').onclick=()=>P.back&&P.back();
 if($('#pfLoad'))$('#pfLoad').onclick=()=>{P.from=$('#pfFrom').value;P.to=$('#pfTo').value;load();};
 if($('#pfXls'))$('#pfXls').onclick=xls;
 if($('#pfQ'))$('#pfQ').oninput=e=>{P.q=e.target.value;const pos=e.target.selectionStart;draw();const s=r.querySelector('#pfQ');if(s){s.focus();s.setSelectionRange(pos,pos);}};
 r.querySelectorAll('[data-pff]').forEach(b=>b.onclick=()=>{P.filter=b.dataset.pff;draw();});
 r.querySelectorAll('[data-pft]').forEach(b=>b.onclick=()=>{P.tab=b.dataset.pft;draw();});}

const CSS=`.pf-root{--pr:#c0262d;max-width:1400px}
.pf-top{display:flex;align-items:center;gap:12px;margin-bottom:12px}.pf-top h2{margin:0;font-size:20px}
.pf-btn{border:1px solid #d5dde5;background:#fff;border-radius:10px;padding:8px 12px;font-weight:600;cursor:pointer;color:#1f2d3a}
.pf-card{background:#fff;border-radius:14px;padding:18px;box-shadow:0 1px 3px rgba(0,0,0,.08)}
.pf-alert{background:#fde8e8;border:2px solid var(--pr);color:var(--pr);border-radius:12px;padding:12px 14px;margin-bottom:10px;font-size:15px;line-height:1.5}
.pf-okbox{background:#e7f6ee;border:1px solid #22a06b;color:#15803d;border-radius:12px;padding:12px 14px;margin-bottom:10px;font-weight:600}
.pf-warn{background:#fff6e0;border:1px solid #e6a700;color:#8a5a00;border-radius:12px;padding:10px 14px;margin-bottom:10px;font-weight:600}
.pf-tabs{display:flex;gap:8px;margin:6px 0 10px}.pf-tabs button{border:1px solid #d5dde5;background:#fff;border-radius:999px;padding:8px 14px;font-weight:600;cursor:pointer}
.pf-tabs button.on{background:#1f4e78;color:#fff;border-color:#1f4e78}.pf-tabs b.red{color:var(--pr)}.pf-tabs button.on b.red{color:#ffd1d1}
.pf-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:flex-end;margin-bottom:10px}.pf-bar label{display:flex;flex-direction:column;font-size:12px;color:#5d6b74;font-weight:600}
.pf-bar input{padding:7px 8px;border:1px solid #d5dde5;border-radius:8px}.pf-q{flex:1;min-width:200px}
.pf-chips{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px}.pf-chip{border:1px solid #d5dde5;background:#fff;border-radius:999px;padding:6px 12px;cursor:pointer;font-weight:600}
.pf-chip.on{background:#1f2d3a;color:#fff}.pf-chip.c-stop b,.pf-chip.c-less b,.pf-chip.c-alert b{color:var(--pr)}.pf-chip.on.c-stop b,.pf-chip.on.c-less b,.pf-chip.on.c-alert b{color:#ffb4b4}
.pf-wrap{overflow-x:auto;background:#fff;border-radius:12px;box-shadow:0 1px 3px rgba(0,0,0,.08)}
.pf-t{width:100%;border-collapse:collapse;font-size:13px}.pf-t th{background:#263238;color:#fff;text-align:left;padding:9px 8px;white-space:nowrap;position:sticky;top:0}
.pf-t td{padding:8px;border-bottom:1px solid #edf0f2;vertical-align:top}.pf-t td small{display:block;color:#6b7780;font-size:11.5px;max-width:280px}
.pf-t .n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}.pf-t td.st{min-width:170px}
.pf-t tr.r-stop td{background:#fde2e2}.pf-t tr.r-stop td,.pf-t tr.r-stop td b{font-weight:800;color:#a3161c}.pf-t tr.r-less td{background:#fff3f3}
.pf-t td.need{font-weight:800}.pf-t tr.r-stop td.need,.pf-t tr.r-less td.need{color:var(--pr)}
.pf-t .red{color:var(--pr);font-weight:800}.pf-t .green{color:#15803d;font-weight:600}.pf-empty{text-align:center;color:#6b7780;padding:20px}
.pf-note{color:#5d6b74;font-size:12.5px;margin:10px 2px}
/* portal buttons default to white text: force readable colours */
.pf-root .pf-btn,.pf-root .pf-chip,.pf-root .pf-tabs button{color:#1f2d3a;background:#fff}
.pf-root .pf-chip.on{color:#fff;background:#1f2d3a}.pf-root .pf-tabs button.on{color:#fff;background:#1f4e78}
@media(max-width:700px){.pf-top h2{font-size:17px}.pf-alert{font-size:14px}.pf-bar label{flex:1}.pf-q{flex-basis:100%}}`;

export function mountPlanFg(el,code,back){if(!el)return;const same=P.code===code;if(!same)P.data=null;P.root=el;P.code=code;P.back=back;el.classList.add('pf-root');
 if(!document.getElementById('pfCss')){const s=document.createElement('style');s.id='pfCss';s.textContent=CSS;document.head.appendChild(s);}
 if(!P.to){const t=new Date();P.to=iso(t);P.from=iso(new Date(t.getTime()-6*864e5));}
 draw();if(!P.data)load();}
