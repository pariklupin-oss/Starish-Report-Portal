/* Boardline Stops (30-12-2026, v3: reason can be set and added from the portal): time of more than 10 min (was 7) between two Corrugation jobs on the same production day (06:00 to 06:00).
   Reason is asked in the Production app from 30-12-2026. Supabase: corr_stop_report(p_from,p_to). */
const URL_='https://axgyeppfrcmhwrpxztvv.supabase.co/rest/v1/rpc/',KEY_='sb_publishable_fVX7S1YB3Zank8FTUmlpXg_v0nkwLCT';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>Number(v)||0,fmt=v=>Math.round(num(v)).toLocaleString('en-IN'),hm=m=>{m=Math.round(num(m));return Math.floor(m/60)+' h '+String(m%60).padStart(2,'0')+' m';};
const iso=d=>{const z=new Date(d.getTime()-d.getTimezoneOffset()*6e4);return z.toISOString().slice(0,10);};
const dmy=s=>s?String(s).slice(0,10).split('-').reverse().join('-'):'',tm=s=>s?String(s).slice(11,16):'';
async function rpc(fn,body){const r=await fetch(URL_+fn,{method:'POST',headers:{apikey:KEY_,Authorization:'Bearer '+KEY_,'Content-Type':'application/json'},body:JSON.stringify(body||{})});const t=await r.text();let j=null;try{j=t?JSON.parse(t):null}catch{}if(!r.ok)throw Error((j&&(j.message||j.hint))||('Server error '+r.status));return j;}
const KIND={bd:'Breakdown',idle:'Idle',setup:'Setup',planned:'Planned',miss:'Reason missing'};
const S={reasons:null,saving:{},msg:'',root:null,from:iso(new Date(Date.now()-6*864e5)),to:iso(new Date()),d:null,tab:'stops',busy:false,err:'',only:'all'};

function tables(){const d=S.d;if(!d)return null;
 if(S.tab==='days'){const L=d.days||[];return {head:['Production day','Jobs','Run time','Stops (over 10 min)','Stop time','Reason missing','First start','Last end'],rows:L.map(x=>[dmy(x.day),x.jobs,hm(x.run),x.stops,hm(x.stop),x.miss,tm(x.first),tm(x.last)]),cls:L.map(x=>x.miss?'warn':''),num:[1,3,5]};}
 if(S.tab==='reasons'){const L=d.reasons||[];return {head:['Reason','Type','Stops','Total time','Minutes'],rows:L.map(x=>[x.reason,KIND[x.cat]||x.cat,x.n,hm(x.min),fmt(x.min)]),cls:L.map(x=>x.cat==='miss'?'bad':x.cat==='bd'?'warn':''),num:[2,4]};}
 let L=d.gaps||[];if(S.only==='miss')L=L.filter(x=>x.cat==='miss');if(S.only==='bd')L=L.filter(x=>x.cat==='bd');L=[...L].reverse();
 return {head:['Production day','Stopped from','To','Minutes','Next job (JC)','Reason','Type','Note'],rows:L.map(x=>[dmy(x.day),tm(x.from),tm(x.to),x.min,x.jc||'',x.reason||'Reason missing',KIND[x.cat]||x.cat,x.note||'']),cls:L.map(x=>x.cat==='miss'?'bad':x.cat==='bd'?'warn':''),num:[3]};}

function stopsTable(){let L=S.d.gaps||[];if(S.only==='miss')L=L.filter(x=>x.cat==='miss');if(S.only==='bd')L=L.filter(x=>x.cat==='bd');L=[...L].reverse();
 if(!L.length)return '<div class="bs-card">No stops in these dates.</div>';
 const R=S.reasons||[],code=x=>{const f=R.find(z=>z.name===x.reason);return f?f.code:'';};
 return `<div class="bs-wrap"><table class="bs-t"><thead><tr><th>Production day</th><th>Stopped from</th><th>To</th><th class="r">Minutes</th><th>Next job (JC)</th><th>Reason</th><th>Note</th><th></th></tr></thead><tbody>${L.map(x=>{const k=x.from+'|'+x.to,c=code(x);
  return `<tr class="${x.cat==='miss'?'bad':x.cat==='bd'?'warn':''}" data-k="${esc(k)}"><td>${esc(dmy(x.day))}</td><td>${esc(tm(x.from))}</td><td>${esc(tm(x.to))}</td><td class="r">${esc(x.min)}</td><td>${esc(x.jc||'')}</td>
  <td><select class="bs-rs"><option value="">${x.cat==='miss'?'— Reason missing —':'— Choose —'}</option>${R.map(z=>`<option value="${esc(z.code)}"${z.code===c?' selected':''}>${esc(z.name)}</option>`).join('')}<option value="__new">➕ Add new reason…</option></select><div class="s">${x.cat!=='miss'?esc(KIND[x.cat]||''):''}</div></td>
  <td><input class="bs-nt" maxlength="200" placeholder="Note (optional)" value="${esc(x.note||'')}"></td><td><button type="button" class="bs-btn bs-sv"${S.saving[k]?' disabled':''}>${S.saving[k]?'…':'Save'}</button></td></tr>`;}).join('')}</tbody></table></div>${S.msg?`<p class="bs-msg">${esc(S.msg)}</p>`:''}`;}
function html(){const d=S.d;let h=`<div class="bs-top"><h2>Boardline Stops</h2><span class="bs-sub">Gaps of more than 10 minutes between two corrugation jobs, with the reason entered in the Production app</span></div>`;
 if(S.err)return h+`<div class="bs-card bs-err">Could not load: ${esc(S.err)} <button type="button" class="bs-btn" id="bsLoad">Try again</button></div>`;
 h+=`<div class="bs-tabs">${[['stops','All stops'],['reasons','By reason'],['days','By day']].map(([k,l])=>`<button type="button" data-t="${k}" class="${S.tab===k?'on':''}">${l}</button>`).join('')}</div>`;
 h+=`<div class="bs-bar"><label>From <input type="date" id="bsFrom" value="${esc(S.from)}"></label><label>To <input type="date" id="bsTo" value="${esc(S.to)}"></label><button type="button" class="bs-btn" id="bsLoad">${S.busy?'Loading…':'Load'}</button>
 ${S.tab==='stops'?`<label>Show <select id="bsOnly"><option value="all"${S.only==='all'?' selected':''}>All stops</option><option value="miss"${S.only==='miss'?' selected':''}>Reason missing</option><option value="bd"${S.only==='bd'?' selected':''}>Breakdowns</option></select></label>`:''}<button type="button" class="bs-btn" id="bsXls">⬇ Excel</button></div>`;
 if(!d)return h+'<div class="bs-card">Loading…</div>';
 const g=d.gaps||[],tot=g.reduce((a,x)=>a+num(x.min),0),miss=g.filter(x=>x.cat==='miss'),bd=g.filter(x=>x.cat==='bd').reduce((a,x)=>a+num(x.min),0),run=(d.days||[]).reduce((a,x)=>a+num(x.run),0);
 const k=(v,l,c='')=>`<div class="bs-k ${c}"><b>${v}</b><span>${l}</span></div>`;
 h+=`<div class="bs-kpis">${k(g.length,'Stops over '+(d.limit||10)+' min')}${k(hm(tot),'Total stop time','warn')}${k(hm(bd),'Breakdown time','bad')}${k(miss.length+' ('+hm(miss.reduce((a,x)=>a+num(x.min),0))+')','Reason missing',miss.length?'bad':'ok')}${k(hm(run),'Boardline run time')}</div>`;
 const t=tables();if(S.tab==='stops'){h+=stopsTable();h+=`<p class="bs-note">Choose a reason for any stop and press Save. Saved reasons show here and in the Production app at once.</p>`;}else h+=t.rows.length?`<div class="bs-wrap"><table class="bs-t"><thead><tr>${t.head.map((x,i)=>`<th class="${t.num.includes(i)?'r':''}">${esc(x)}</th>`).join('')}</tr></thead><tbody>${t.rows.map((r,ri)=>`<tr class="${t.cls[ri]}">${r.map((c,i)=>`<td class="${t.num.includes(i)?'r':''}">${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`:'<div class="bs-card">No stops in these dates.</div>';
 h+=`<p class="bs-note">Production day runs 06:00 to 06:00. Reasons are asked in the Production app from ${dmy(d.asked_from)}; stops before that show as "Reason missing". "A job in between is not entered yet" also stays missing until that job is entered.</p>`;
 return h;}
function xls(){const t=tables();if(!t)return;const s='<tr>'+t.head.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr>'+t.rows.map(r=>'<tr>'+r.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('');
 const b=new Blob(['\ufeff<html><head><meta charset="utf-8"></head><body><table border="1">'+s+'</table></body></html>'],{type:'application/vnd.ms-excel'});
 const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='Boardline_Stops_'+S.tab+'_'+S.from+'_to_'+S.to+'.xls';document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},500);}
function bind(){const r=S.root,$=x=>r.querySelector(x);
 r.querySelectorAll('[data-t]').forEach(b=>b.onclick=()=>{S.tab=b.dataset.t;draw();});
 if($('#bsLoad'))$('#bsLoad').onclick=()=>{if($('#bsFrom')){S.from=$('#bsFrom').value;S.to=$('#bsTo').value;}load();};
 r.querySelectorAll('.bs-sv').forEach(b=>b.onclick=()=>saveRow(b.closest('tr')));
 r.querySelectorAll('.bs-rs').forEach(sel=>{sel.dataset.prev=sel.value;sel.onchange=async()=>{if(sel.value!=='__new'){sel.dataset.prev=sel.value;return}sel.value=sel.dataset.prev||'';const x=await addReason();if(!x)return;
  if(!(S.reasons||[]).some(z=>z.code===x.code)){(S.reasons=S.reasons||[]).push({code:x.code,name:x.name,cat:x.cat,on:true});
   r.querySelectorAll('.bs-rs').forEach(o=>{const op=document.createElement('option');op.value=x.code;op.textContent=x.name;o.insertBefore(op,o.querySelector('option[value="__new"]'));});}
  sel.value=x.code;sel.dataset.prev=x.code;};});
 if($('#bsOnly'))$('#bsOnly').onchange=e=>{S.only=e.target.value;draw();};if($('#bsXls'))$('#bsXls').onclick=xls;}
const TYPES=[['bd','Breakdown: machine or electrical fault'],['idle','Idle: material, plan, people, power, steam'],['setup','Setting / setup: reel, order, deckle change'],['planned','Planned: lunch, cleaning, service']];
function addReason(){return new Promise(res=>{const ov=document.createElement('div');ov.className='bs-ov';
 ov.innerHTML=`<div class="bs-dlg" role="dialog" aria-label="Add new reason"><h3>Add new Boardline reason</h3><label>Reason<input id="bsNr" maxlength="60" placeholder="e.g. Glue pump problem"></label><p class="bs-sub">Type of reason (tap one to save):</p><div id="bsTy">${TYPES.map(([k,l])=>`<button type="button" class="bs-btn" data-c="${k}">${esc(l)}</button>`).join('')}</div><p class="bs-err2" id="bsNe"></p><button type="button" class="bs-btn" id="bsNc">Cancel</button></div>`;
 document.body.appendChild(ov);const q=x=>ov.querySelector(x),end=v=>{ov.remove();res(v)};q('#bsNr').focus();q('#bsNc').onclick=()=>end(null);ov.onclick=e=>{if(e.target===ov)end(null)};
 ov.querySelectorAll('[data-c]').forEach(b=>b.onclick=async()=>{const n=q('#bsNr').value.trim();if(n.length<3){q('#bsNe').textContent='Write the reason first (3 letters or more).';q('#bsNr').focus();return}
  ov.querySelectorAll('button').forEach(x=>x.disabled=true);try{end(await rpc('print_reason_add',{p_name:n,p_cat:b.dataset.c,p_src:'portal',p_scope:'corr'}))}catch(e){q('#bsNe').textContent='Not saved: '+e.message;ov.querySelectorAll('button').forEach(x=>x.disabled=false)}});});}
async function saveRow(tr){const k=tr.dataset.k,g=(S.d.gaps||[]).find(x=>x.from+'|'+x.to===k);if(!g)return;const code=tr.querySelector('.bs-rs').value,note=tr.querySelector('.bs-nt').value.trim();
 if(!code){S.msg='Choose a reason first.';draw();return}
 S.saving[k]=1;S.msg='';draw();
 try{await rpc('print_stop_save',{p_machine:'BOARDLINE',p_items:[{from:String(g.from).slice(0,16),to:String(g.to).slice(0,16),code,kind:'gap',note,wo:g.wo||'',jc:g.jc||''}],p_src:'portal'});
  S.d=await rpc('corr_stop_report',{p_from:S.from,p_to:S.to});S.msg='Saved: '+tm(g.from)+' to '+tm(g.to)+' ('+dmy(g.day)+').';}
 catch(e){S.msg='Not saved: '+e.message;}delete S.saving[k];draw();}
function draw(){if(S.root){S.root.innerHTML=html();bind();}}
async function load(){if(S.busy)return;S.busy=true;S.err='';draw();try{const [d,l]=await Promise.all([rpc('corr_stop_report',{p_from:S.from,p_to:S.to}),S.reasons?null:rpc('print_reason_list',{p_scope:'corr'})]);S.d=d;if(l)S.reasons=l.filter(x=>x.on);}catch(e){S.err=e.message;}S.busy=false;draw();}
const CSS=`.bs-root{max-width:1400px;color:#1f2d3a}.bs-top{display:flex;flex-wrap:wrap;align-items:baseline;gap:10px;margin:4px 0 8px}.bs-top h2{margin:0}.bs-sub{color:#5d6b74;font-size:13px}
.bs-tabs{display:flex;gap:8px;margin:6px 0 10px;flex-wrap:wrap}.bs-tabs button{border:1px solid #d5dde5;background:#fff;border-radius:8px;padding:7px 14px;font-weight:600;cursor:pointer;color:#1f2d3a}.bs-tabs button.on{background:#1f4e78;color:#fff;border-color:#1f4e78}
.bs-card{background:#fff;border-radius:14px;padding:14px 16px;box-shadow:0 1px 3px rgba(0,0,0,.08);margin:10px 0}.bs-err{border-left:4px solid #d32f2f;color:#8e1b1b}
.bs-bar{display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end;margin:8px 0}.bs-bar label{display:flex;flex-direction:column;font-size:12px;color:#5d6b74;gap:3px}.bs-bar input,.bs-bar select{padding:7px;border:1px solid #d5dde5;border-radius:8px}
.bs-btn{padding:8px 14px;border:1px solid #c9d3dc;border-radius:8px;background:#fff;cursor:pointer;font-weight:600;color:#1f2d3a}
.bs-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin:10px 0}.bs-k{background:#fff;border-radius:12px;padding:12px 14px;box-shadow:0 1px 3px rgba(0,0,0,.08);border-top:4px solid #1f4e78;display:flex;flex-direction:column}.bs-k b{font-size:20px}.bs-k span{font-size:12.5px;color:#5d6b74}.bs-k.bad{border-top-color:#c62828}.bs-k.bad b{color:#c62828}.bs-k.warn{border-top-color:#e08a00}.bs-k.ok{border-top-color:#1e6b35}
.bs-wrap{overflow-x:auto;background:#fff;border-radius:12px;box-shadow:0 1px 3px rgba(0,0,0,.08)}.bs-t{width:100%;border-collapse:collapse;font-size:13px}.bs-t th{background:#f3e5d8;text-align:left;padding:8px;font-size:12px;white-space:nowrap}.bs-t td{border-top:1px solid #eef1f4;padding:7px 8px}.bs-t .r{text-align:right}
.bs-t tr.bad td{background:#fdecec}.bs-t tr.warn td{background:#fff7ea}.bs-t select,.bs-t input{padding:6px;border:1px solid #d5dde5;border-radius:6px;max-width:240px}.bs-t .s{color:#6b7780;font-size:11.5px}.bs-msg{color:#1e6b35;font-weight:600;margin:8px 2px}.bs-ov{position:fixed;inset:0;background:rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center;z-index:9999}.bs-dlg{background:#fff;border-radius:14px;padding:18px;width:min(440px,92vw);box-shadow:0 10px 30px rgba(0,0,0,.25)}.bs-dlg h3{margin:0 0 10px;color:#1f4e78}.bs-dlg label{display:flex;flex-direction:column;font-size:12px;color:#5d6b74;gap:4px}.bs-dlg input{padding:9px;border:1px solid #d5dde5;border-radius:8px;font-size:15px}#bsTy{display:grid;gap:8px;margin-bottom:10px}#bsTy .bs-btn{text-align:left}.bs-err2{color:#b42318;font-size:13px;min-height:1em;margin:4px 0}.bs-note{color:#5d6b74;font-size:12.5px;margin:8px 2px}`;
export function mountBoardStops(el){if(!el)return;S.root=el;el.classList.add('bs-root');
 if(!document.getElementById('bsCss')){const s=document.createElement('style');s.id='bsCss';s.textContent=CSS;document.head.appendChild(s);}
 draw();if(!S.d)load();}
