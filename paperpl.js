/* Paper P&L (14-12-2026): job card wise paper only (no money).
   Expected = BOM kg per box (bom_paper) x corrugation Production Qty; Actual = ERP reel-wise consumption (rc_erp_reel_cons).
   Variance split: GSM effect (paper of other GSM than BOM), Rejection (BOM kg x Rej Qty), Process wastage (rest).
   Also GSM compare (same vs higher vs lower GSM) and Mill wise (supplier) wastage + variation.
   Supabase RPC job_paper_pl(p_from,p_to,p_wo), read-only, 1 call per date range + 1 per job opened.
   Access: same as Alternate Paper (Owner / Plant Head / Mukesh / Rajesh). */
const URL_='https://axgyeppfrcmhwrpxztvv.supabase.co/rest/v1/rpc/',KEY_='sb_publishable_fVX7S1YB3Zank8FTUmlpXg_v0nkwLCT';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>Number(v)||0,fmt=v=>Math.round(num(v)).toLocaleString('en-IN');
const ton=v=>(num(v)/1000).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
const pct=(a,b)=>num(b)?(100*num(a)/num(b)).toFixed(1)+'%':'—';
const sgn=v=>(num(v)>0?'+':'')+fmt(v);
const dmy=s=>s?String(s).slice(0,10).split('-').reverse().join('-'):'';
const iso=d=>new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10);
async function rpc(fn,body){const r=await fetch(URL_+fn,{method:'POST',headers:{apikey:KEY_,Authorization:'Bearer '+KEY_,'Content-Type':'application/json'},body:JSON.stringify(body)});const t=await r.text();let j=null;try{j=t?JSON.parse(t):null}catch{}if(!r.ok)throw Error((j&&(j.message||j.hint))||('Server error '+r.status));return j;}

const S={root:null,data:null,busy:false,err:'',from:'',to:'',tab:'own',q:'',st:'all',open:'',det:{},detBusy:'',day:'',sh:'all'};
const ST={'MERGED':['Merged run (paper on main job)','pl-merge'],'GOOD':['Good (up to 3% extra)','pl-good'],'WATCH':['Watch (3-8%)','pl-watch'],'HIGH WASTE':['High waste (>8%)','pl-high'],'CHECK DATA':['Check data','pl-check'],'NO BOM':['No BOM','pl-grey'],'NO PRODUCTION':['No production qty','pl-grey'],'NO ERP PAPER':['No paper in ERP','pl-noerp'],'NOT RUN':['Not run','pl-grey']};
const stTag=s=>{const x=ST[s]||[s,'pl-grey'];return `<span class="pl-st ${x[1]}">${esc(x[0])}</span>`;};
const GT={'SAME GSM':'Same GSM as BOM','HIGHER GSM':'Higher GSM than BOM','LOWER GSM':'Lower GSM than BOM','NOT IN BOM':'Ply not in BOM','NOT USED':'BOM ply not booked'};
const vcls=v=>num(v)>0?'pl-red':num(v)<0?'pl-green':'';
const match=(o,q)=>!q||[o.wo,o.customer,o.item,o.model,o.gsm_change,o.status].join(' ').toLowerCase().includes(q);

function jobsList(){const q=S.q.trim().toLowerCase();return (S.data?.jobs||[]).filter(j=>(S.sh==='all'||j.shift===S.sh)&&(S.st==='all'||j.status===S.st||(S.st==='ok'&&['GOOD','WATCH','HIGH WASTE'].includes(j.status)))&&match(j,q));}

/* Merged run main job: ply table has only this job's BOM; add the merged jobs' BOM paper as one row so the total matches */
function mgExp(j,pl){if(!j.merged)return 0;const own=(pl||[]).reduce((t,p)=>t+num(p.exp_kg),0);return Math.round(num(j.exp_kg)-own);}
function mgRow(j,pl){const e=mgExp(j,pl);return e>0?['Merged jobs','BOM of '+j.merged.map(w=>w.replace(/^\d+\/\d+\//,'')).join(', '),'paper booked on this job',fmt(e),'-','-'+fmt(e),'-','-',''] :null;}
function detailHtml(wo){const d=S.det[wo];if(S.detBusy===wo)return '<div class="pl-det">Loading…</div>';if(!d)return '';if(d.err)return `<div class="pl-det pl-red">${esc(d.err)}</div>`;
 const j0=(d.jobs||[])[0]||{},pl=j0.plies_d||[],rs=d.reels||[],jl=(S.data?.jobs||[]).find(x=>x.wo===wo)||{},j={...j0,merged:jl.merged,exp_kg:jl.merged?jl.exp_kg:j0.exp_kg};
 return `<div class="pl-det"><b>Ply wise</b> <small>(BOM = ERP BOM kg per box × ${fmt(j.prod)} boxes produced; reel size is for info only)</small>
 <div class="pl-wrap"><table class="pl-t"><thead><tr><th>Ply</th><th>BOM paper</th><th>Paper used</th><th class="n">Expected kg</th><th class="n">Actual kg</th><th class="n">Variance</th><th class="n">GSM effect</th><th class="n">Rejection</th><th class="n">Process waste</th><th>Mill</th></tr></thead><tbody>
 ${mgExp(j,pl)>0?`<tr class="r-att"><td><b>Merged jobs</b></td><td colspan="2">BOM paper of ${esc(j.merged.join(', '))} (their reels are booked on this job)</td><td class="n"><b>${fmt(mgExp(j,pl))}</b></td><td class="n">—</td><td class="n pl-green">−${fmt(mgExp(j,pl))}</td><td colspan="4"></td></tr>`:''}
 ${pl.map(p=>`<tr><td>${esc(p.ply_name||('Ply '+p.ply))}</td><td>${p.bgsm?`${fmt(p.bgsm)} / ${esc(p.bbf)} / ${esc(p.bshade)}<small>deckle ${esc(p.bdeckle)}</small>`:'—'}</td><td>${esc(p.specs||'—')}<small>${p.gsm_tag?esc(GT[p.gsm_tag]||p.gsm_tag):''}${num(p.full0)?` · ${fmt(p.full0)} reel(s) booked full (balance 0)`:''}</small></td>
  <td class="n">${fmt(p.exp_kg)}</td><td class="n">${fmt(p.act_kg)}</td><td class="n ${vcls(p.var_kg)}">${p.var_kg==null?'—':sgn(p.var_kg)}</td><td class="n">${p.gsm_kg==null?'—':sgn(p.gsm_kg)}</td><td class="n">${p.rej_kg==null?'—':fmt(p.rej_kg)}</td><td class="n ${vcls(p.proc_kg)}">${p.exp_kg&&p.act_kg?sgn(p.proc_kg)+'<small>'+pct(p.proc_kg,p.exp_kg)+'</small>':'—'}</td><td><small>${esc(p.sups||'')}</small></td></tr>`).join('')}
 </tbody></table></div>
 <b>Reels (ERP)</b><div class="pl-wrap"><table class="pl-t"><thead><tr><th>Ply</th><th>Reel</th><th>Mill reel</th><th>GSM / BF / Shade</th><th class="n">Size</th><th class="n">Start kg</th><th class="n">Balance kg</th><th class="n">Used kg</th><th>Mill</th></tr></thead><tbody>
 ${rs.map(r=>`<tr${num(r.end)===0?' class="r-full"':''}><td>${esc(r.ply)}</td><td>${esc(r.reel)}</td><td>${esc(r.mill)}</td><td>${fmt(r.gsm)} / ${esc(r.bf)} / ${esc(r.shade)}</td><td class="n">${esc(r.size)}</td><td class="n">${fmt(r.start)}</td><td class="n">${fmt(r.end)}</td><td class="n">${fmt(r.kg)}</td><td><small>${esc(r.supplier)}</small></td></tr>`).join('')}
 </tbody></table></div><small>Pink rows = reel booked fully used (balance 0). If the reel actually came back with a bit, the actual kg is too high.</small></div>`;}

/* Owner report (Mukesh 14-12): customer -> item -> job card; OK jobs kept apart, rest highlighted with reason, GSM and mill. */
const OKS=['GOOD','MERGED'],CNT=['GOOD','WATCH','HIGH WASTE'];
const mshort=s=>String(s||'').replace(/\(.*?\)/g,'').replace(/\b([A-Z])\.(?=[A-Z]\b|[A-Z]\.)/g,'$1').replace(/\b(pvt|private|ltd|limited|llp|industries|industry|paper|papers|mills?|co|company|and)\b\.?/gi,'').replace(/[.,]/g,' ').replace(/\s+/g,' ').trim().split(' ').slice(0,2).join(' ')||String(s||'?');
const millTxt=j=>(j.mills||[]).map(m=>mshort(m.s)+(m.pw==null?'':' '+(num(m.pw)>0?'+':'')+m.pw+'%')).join(', ');
const gsmTxt=j=>!j.gsm_change?'Same GSM as BOM':j.gsm_change.split(', ').map(x=>GT[x]||x).join(', ')+(num(j.gsm_kg)?' ('+sgn(j.gsm_kg)+' kg)':'');
function why(j){const s=j.status;const mg=j.merged?'Merged run with '+j.merged.join(', ')+' (planned includes them). ':'';const r0=why0(j);return r0?mg+r0:mg.trim();}
function why0(j){const s=j.status;
 if(s==='HIGH WASTE'||s==='WATCH'){const r=[];if(num(j.proc_kg)>0)r.push('process waste '+fmt(j.proc_kg)+' kg');if(num(j.rej_kg)>0)r.push('rejection '+fmt(j.rej_kg)+' kg');if(num(j.gsm_kg)>0)r.push('higher GSM '+fmt(j.gsm_kg)+' kg');
  const bad=(j.mills||[]).filter(m=>m.pw!=null&&num(m.pw)>8).map(m=>mshort(m.s));if(bad.length)r.push('high loss on '+bad.join(', ')+' reels');if(num(j.full0))r.push(fmt(j.full0)+' reels booked fully (balance 0)');return r.join('; ');}
 if(s==='CHECK DATA')return 'Actual paper '+(num(j.act_kg)>num(j.exp_kg)?'far above':'far below')+' planned: check reels booked to this job ('+fmt(j.full0)+' full reels, balance 0)';
 if(s==='MERGED')return 'Same reels ran with '+j.main+'; its paper and waste are counted there';if(s==='NO ERP PAPER')return 'Produced but paper not booked in ERP';if(s==='NO BOM')return 'No BOM paper for this item';if(s==='NO PRODUCTION')return 'No production qty';if(s==='NOT RUN')return 'Not run';return '';}
/* Customer group (Mukesh 15-12): branches like "Shivyaa Autopack Pvt.Ltd (Hosur)" and "Shivyaa Autopack Pvt Ltd ( s)" = one customer */
const cgk=n=>String(n||'?').replace(/\(.*?\)/g,' ').replace(/[.,&]/g,' ').toLowerCase().replace(/\b(pvt|private|ltd|limited|unit-?\w*)\b/g,' ').split(/\s+/).filter(Boolean).slice(0,2).join(' ')||'?';
const cbr=n=>{const m=String(n||'').match(/\(([^)]*)\)\s*$/);return m&&m[1].trim()?m[1].trim():'Main';};
const cnm=n=>String(n||'?').replace(/\(([^)]*)\)\s*$/,'').replace(/\s+/g,' ').trim();
function ownGroups(){const q=S.q.trim().toLowerCase();const js=(S.data?.jobs||[]).filter(j=>(S.sh==='all'||j.shift===S.sh)&&match(j,q));const cu={};
 js.forEach(j=>{const k=cgk(j.customer),c=cu[k]||(cu[k]={name:cnm(j.customer),items:{},br:{},jobs:0,ok:0,att:0,exp:0,act:0});const b=cbr(j.customer);c.br[b]=(c.br[b]||0)+1;if(cnm(j.customer).length<c.name.length)c.name=cnm(j.customer);const it=j.model||j.item||'?',g=c.items[it]||(c.items[it]={name:it,jobs:[]});g.jobs.push(j);
  c.jobs++;if(OKS.includes(j.status))c.ok++;else c.att++;if(CNT.includes(j.status)){c.exp+=num(j.exp_kg);c.act+=num(j.act_kg);}});
 const list=Object.values(cu).map(c=>({...c,items:Object.values(c.items).map(i=>{const cj=i.jobs.filter(j=>CNT.includes(j.status)),sm=cj.filter(j=>!j.gsm_change),ot=cj.filter(j=>j.gsm_change);
   const wp=a=>{const e=a.reduce((t,j)=>t+num(j.exp_kg),0),p=a.reduce((t,j)=>t+num(j.proc_kg),0);return e?(100*p/e).toFixed(1):null;};const mm={};
   cj.forEach(j=>(j.mills||[]).forEach(m=>{if(m.pw==null)return;const x=mm[m.s]||(mm[m.s]={s:m.s,kg:0,w:0});x.kg+=num(m.kg);x.w+=num(m.kg)*num(m.pw);}));
   const ml=Object.values(mm).filter(x=>x.kg>100).map(x=>({s:x.s,pw:(x.w/x.kg).toFixed(1)})).sort((a,b)=>a.pw-b.pw);
   return {...i,same:sm.length?{n:sm.length,pw:wp(sm)}:null,other:ot.length?{n:ot.length,pw:wp(ot)}:null,best:ml[0],worst:ml.length>1?ml[ml.length-1]:null};}).sort((a,b)=>b.jobs.length-a.jobs.length)}));
 return list.sort((a,b)=>(b.act-b.exp)-(a.act-a.exp)||b.jobs-a.jobs);}
function itemNote(i){const r=[];if(i.same&&i.other)r.push(`Same GSM ${i.same.pw}% process waste (${i.same.n} jobs) vs other GSM ${i.other.pw}% (${i.other.n} jobs): <b>${Math.abs(num(i.same.pw)-num(i.other.pw))<0.5?'no real difference':num(i.same.pw)<num(i.other.pw)?'same GSM better':'other GSM ran better'}</b>`);
 else if(i.same)r.push(`Same GSM: ${i.same.pw}% process waste (${i.same.n} jobs)`);else if(i.other)r.push(`Other GSM: ${i.other.pw}% process waste (${i.other.n} jobs)`);
 if(i.best)r.push(`Best mill: <b>${esc(mshort(i.best.s))}</b> ${i.best.pw}%`+(i.worst?` · most loss: ${esc(mshort(i.worst.s))} ${i.worst.pw}%`:''));return r.join(' · ');}
function ownHtml(){const cs=ownGroups();if(!cs.length)return '<div class="pl-card">No job cards.</div>';
 const row=(j,hl)=>`<tr class="pl-row${hl&&['HIGH WASTE','CHECK DATA'].includes(j.status)?' r-bad':hl?' r-att':''}" data-plwo="${esc(j.wo)}"><td>${esc(dmy(j.d))}<small>${esc(j.shift||'')} ${esc(j.start_time||'')}</small></td><td><b>${esc(j.wo)}</b>${j.merged?`<small class="pl-mg">+ merged ${esc(j.merged.join(', '))}</small>`:''}${j.main?`<small>paper on ${esc(j.main)}</small>`:''}</td><td class="n">${j.plan==null?'—':fmt(j.plan)}</td><td class="n">${fmt(j.prod)}</td><td class="n">${j.exp_kg==null?'—':fmt(j.exp_kg)}</td><td class="n">${j.act_kg==null?'—':fmt(j.act_kg)}</td><td class="n ${vcls(j.var_kg)}">${j.var_kg==null?'—':sgn(j.var_kg)}<small>${j.var_pct==null?'':(num(j.var_pct)>0?'+':'')+j.var_pct+'%'}</small></td><td><small>${esc(gsmTxt(j))}</small></td><td><small>${esc(millTxt(j))||'—'}</small></td><td>${stTag(j.status)}${hl?`<small>${esc(why(j))}</small>`:''}</td></tr>${S.open===j.wo?`<tr class="pl-drow"><td colspan="10">${detailHtml(j.wo)}</td></tr>`:''}`;
 const th='<thead><tr><th>Production date</th><th>Work order</th><th class="n">Plan qty</th><th class="n">Boxes made</th><th class="n">Planned kg</th><th class="n">Actual kg</th><th class="n">Waste kg</th><th>GSM used</th><th>Mill (process waste %)</th><th>Status / reason</th></tr></thead>';
 const sec=(att)=>cs.map(c=>{const its=c.items.map(i=>({...i,js:i.jobs.filter(j=>att!==OKS.includes(j.status))})).filter(i=>i.js.length);if(!its.length)return '';
   return `<div class="pl-cust"><h3>${esc(c.name)} <small>${Object.keys(c.br).length>1?'Branches: '+esc(Object.entries(c.br).map(([b,n])=>b+' '+n).join(', '))+' · ':''}${fmt(c.jobs)} job cards · ${fmt(c.ok)} OK · ${fmt(c.att)} need attention · waste ${c.exp?pct(c.act-c.exp,c.exp):'—'}</small></h3>
   ${its.map(i=>`<div class="pl-item"><b>${esc(i.name)}</b>${itemNote(i)?`<div class="pl-inote">${itemNote(i)}</div>`:''}<div class="pl-wrap"><table class="pl-t">${th}<tbody>${i.js.map(j=>row(j,att)).join('')}</tbody></table></div></div>`).join('')}</div>`;}).join('');
 const sumr=cs.map(c=>`<tr><td><b>${esc(c.name)}</b>${Object.keys(c.br).length>1?`<small>${esc(Object.keys(c.br).join(' + '))}</small>`:''}</td><td class="n">${fmt(c.jobs)}</td><td class="n pl-green">${fmt(c.ok)}</td><td class="n ${c.att?'pl-red':''}">${fmt(c.att)}</td><td class="n">${ton(c.exp)}</td><td class="n">${ton(c.act)}</td><td class="n ${vcls(c.act-c.exp)}"><b>${c.exp?pct(c.act-c.exp,c.exp):'—'}</b></td></tr>`).join('');
 const nAtt=cs.reduce((t,c)=>t+c.att,0),nOk=cs.reduce((t,c)=>t+c.ok,0);
 return `<p class="pl-note"><b>Owner report.</b> Customer group → item → job card (all branches of one customer, e.g. Hosur + ( s ), are shown together). <b>OK</b> = waste up to 3% over BOM. Everything else is in <b>Needs attention</b> with the reason. <b>GSM used</b> = same or different GSM than BOM (kg = extra/less paper weight because of GSM). <b>Mill %</b> = process waste on that mill's reels in this job (lower is better). Per item: same vs other GSM and best mill, from counted job cards. Tap a job card for ply and reel detail.</p>
 <div class="pl-wrap"><table class="pl-t"><thead><tr><th>Customer</th><th class="n">Job cards</th><th class="n">OK</th><th class="n">Need attention</th><th class="n">Planned t</th><th class="n">Actual t</th><th class="n">Waste %</th></tr></thead><tbody>${sumr}</tbody></table></div>
 <h2 class="pl-sec bad">Needs attention (${fmt(nAtt)} job cards)</h2>${sec(true)||'<div class="pl-card">None.</div>'}
 <h2 class="pl-sec ok">OK job cards (${fmt(nOk)})</h2>${sec(false)||'<div class="pl-card">None.</div>'}`;}
/* Shift wise totals (Mukesh 14-12): Day 07:50-18:30, Night 18:30-05:30. Planned = BOM paper of counted jobs. */
function shiftRows(d){const K=['wos','ok_wos','noerp','check','boxes','exp_kg','act_kg','act_all','rej_kg','proc_kg'],m={},t={d:'',shift:'Total'};K.forEach(k=>t[k]=0);
 /* cumulative per shift over the selected dates (Mukesh 14-12) */
 (d.shifts||[]).forEach(r=>{const g=m[r.shift]||(m[r.shift]={shift:r.shift,days:0});g.days++;K.forEach(k=>{g[k]=num(g[k])+num(r[k]);t[k]+=num(r[k]);});});
 const sh=['Day','Night','?'].filter(x=>m[x]).map(x=>m[x]);return sh.length>1?sh.concat([t]):sh;}
function shiftHtml(d){const rows=shiftRows(d);if(!rows.length)return '';
 return `<div class="pl-wrap pl-shift"><table class="pl-t"><thead><tr><th>Shift (all selected dates)</th><th class="n">Job cards</th><th class="n">Boxes</th><th class="n">Planned paper (BOM) t</th><th class="n">Actual paper t</th><th class="n">Waste t</th><th class="n">Waste %</th><th class="n">Not counted</th></tr></thead><tbody>
 ${rows.map(r=>{const w=num(r.act_kg)-num(r.exp_kg);const isT=r.shift==='Total',op=S.sh===r.shift;return `<tr class="${isT?'r-tot':'pl-row'}${op?' on':''}"${isT?'':` data-plsh="${esc(r.shift)}" title="Tap to show only this shift's job cards"`}><td><b>${esc(r.shift==='?'?'Time missing':r.shift)}</b></td><td class="n">${fmt(r.wos)}<small>${fmt(r.ok_wos)} counted</small></td><td class="n">${fmt(r.boxes)}</td><td class="n">${ton(r.exp_kg)}</td><td class="n">${ton(r.act_kg)}</td><td class="n ${vcls(w)}"><b>${w>0?'+':''}${ton(w)}</b></td><td class="n ${vcls(w)}"><b>${pct(w,r.exp_kg)}</b></td><td class="n"><small>${fmt(r.check)} check data · ${fmt(r.noerp)} no ERP paper${num(r.merged)?' · '+fmt(r.merged)+' merged':''}<br>all jobs actual ${ton(r.act_all)} t</small></td></tr>`;}).join('')}
 </tbody></table></div>
 <p class="pl-note"><b>Tap Day or Night</b> to show only that shift's job cards below (tap again for both). Day shift 07:50 AM – 6:30 PM, Night shift 6:30 PM – 5:30 AM (night after 12 midnight counts in the previous production date). Planned / Actual / Waste use only counted job cards (BOM + production + ERP paper, no data problem). Waste = Actual − Planned.</p>`;}

function html(){const d=S.data;
 const head=`<div class="pl-top"><h2>Paper P&amp;L — job card wise (paper only)</h2><div class="pl-note"><b>Production date: ${esc(S.from===S.to?dmy(S.from):dmy(S.from)+' to '+dmy(S.to))}</b>${S.sh!=='all'?' · '+esc(S.sh)+' shift':''}${S.busy?' · loading…':''}</div></div>`;
 if(!d)return head+`<div class="pl-card">${S.busy?'Loading…':esc(S.err||'Loading…')}</div>`;
 const s=d.summary||{},v=num(s.act_kg)-num(s.exp_kg);
 const kpi=`<div class="pl-kpis">
  <div class="pl-k"><small>Planned paper (BOM × production)</small><b>${ton(s.exp_kg)} t</b><span>${fmt(s.ok_wos)} job cards with BOM + production</span></div>
  <div class="pl-k"><small>Actual paper used (ERP)</small><b>${ton(s.act_kg)} t</b><span>same job cards</span></div>
  <div class="pl-k ${v>0?'red':'grn'}"><small>Waste (actual − planned)</small><b>${v>0?'+':''}${ton(v)} t</b><span>${pct(v,s.exp_kg)} of expected</span></div>
  <div class="pl-k"><small>Split of extra paper</small><span>Rejection <b class="pl-in">${ton(s.rej_kg)} t</b></span><span>GSM change <b class="pl-in">${num(s.gsm_kg)>0?'+':''}${ton(s.gsm_kg)} t</b></span><span>Process waste <b class="pl-in">${ton(s.proc_kg)} t (${pct(s.proc_kg,s.exp_kg)})</b></span></div></div>
  <div class="pl-chips">${[['ok','All good data',s.ok_wos],['GOOD','Good',s.good],['WATCH','Watch',s.watch],['HIGH WASTE','High waste',s.high],['CHECK DATA','Check data',s.check],['NO BOM','No BOM',s.nobom],['MERGED','Merged run',s.merged],['NO ERP PAPER','No paper in ERP',s.noerp],['all','All',s.wos]].map(([k,l,n])=>`<button type="button" data-plst="${esc(k)}" class="${S.st===k?'on':''}">${l} <b>${fmt(n)}</b></button>`).join('')}</div>`;
 const tabs=`<div class="pl-tabs">${[['own','Owner report'],['jobs','Job cards'],['gsm','Same vs other GSM'],['mill','Mill wise']].map(([k,l])=>`<button type="button" data-plt="${k}" class="${S.tab===k?'on':''}">${l}</button>`).join('')}</div>`;
 const bar=`<div class="pl-bar"><label>Production date from<input type="date" id="plFrom" value="${esc(S.from)}"></label><label>to<input type="date" id="plTo" value="${esc(S.to)}"></label><button type="button" id="plLoad" class="pl-btn">${S.busy?'…':'⟳ Load'}</button><button type="button" id="plXls" class="pl-btn">⬇ Excel</button><button type="button" id="plPdf" class="pl-btn">⬇ PDF</button><label>Daily A4 PDF — production date<input type="date" id="plDay" value="${esc(S.day)}"></label><button type="button" id="plDayPdf" class="pl-btn pl-main">⬇ Daily A4 PDF</button>${S.tab==='jobs'||S.tab==='own'?`<label>Shift<select id="plSh">${['all','Day','Night'].map(v=>`<option value="${v}"${S.sh===v?' selected':''}>${v==='all'?'Both shifts':v}</option>`).join('')}</select></label><input id="plQ" class="pl-q" placeholder="Search WO, customer, item…" value="${esc(S.q)}">`:''}</div>`;
 let body='';
 if(S.tab==='jobs'){const js=jobsList();
  body=`<p class="pl-note">Expected = ERP BOM paper (kg per box, all plies) × corrugation Production Qty. Actual = ERP reel-wise paper consumption of that job card. <b>Rejection</b> = BOM kg × corrugation Rej Qty. <b>GSM change</b> = extra/less paper because a different GSM than BOM was used. <b>Process waste</b> = the rest (setup, splice, trim, bit reel not returned). <b>Date</b> = Production Date of the corrugation entry; every corrugation production entry is listed. <b>No paper in ERP</b> = produced but no reel consumption saved in ERP yet. <b>Merged run</b> = same reels ran with another job and ERP booked all paper on that main job (from the reel app merge, or same customer ±1 day with extra paper); the main job shows "+ merged" and its planned paper includes them. <b>Check data</b> = actual is more than 1.5× or less than 0.85× of expected — usually full reels booked with balance 0, or one reel booked on another job. Tap a job card for ply and reel detail.</p>
  <div class="pl-wrap"><table class="pl-t"><thead><tr><th>Production date</th><th>Work order</th><th>Customer</th><th>Item</th><th class="n">Plan qty</th><th class="n">Boxes made</th><th class="n">Plan kg<br><small>(plan qty)</small></th><th class="n">Planned kg<br><small>(boxes made)</small></th><th class="n">Actual kg</th><th class="n">Waste kg</th><th class="n">Rejection</th><th class="n">GSM change</th><th class="n">Process waste</th><th>GSM used</th><th>Status</th></tr></thead><tbody>
  ${js.map(j=>`<tr class="pl-row${S.open===j.wo?' on':''}" data-plwo="${esc(j.wo)}"><td>${esc(dmy(j.d))}<small>${esc(j.shift||'')} ${esc(j.start_time||'')}</small></td><td><b>${esc(j.wo)}</b><small>${j.main?'paper booked on '+esc(j.main):fmt(j.reels)+' reels'+(num(j.full0)?' · '+fmt(j.full0)+' full':'')}</small>${j.merged?`<small class="pl-mg">+ merged ${esc(j.merged.join(', '))}</small>`:''}</td><td>${esc(j.customer)}</td><td>${esc(j.model||j.item)}<small>${esc(j.model&&j.item?j.item:'')}</small></td><td class="n">${j.plan==null?'—':fmt(j.plan)}</td><td class="n">${fmt(j.prod)}<small>rej ${fmt(j.rej)}</small></td><td class="n">${j.plan_kg==null?'—':fmt(j.plan_kg)}</td>
   <td class="n">${j.exp_kg==null?'—':fmt(j.exp_kg)}</td><td class="n">${j.act_kg==null?'—':fmt(j.act_kg)}</td><td class="n ${vcls(j.var_kg)}">${j.var_kg==null?'—':sgn(j.var_kg)}<small>${j.var_pct==null?'':(num(j.var_pct)>0?'+':'')+j.var_pct+'%'}</small></td>
   <td class="n">${j.rej_kg==null?'—':fmt(j.rej_kg)}</td><td class="n">${j.gsm_kg==null||!num(j.gsm_kg)?'—':sgn(j.gsm_kg)}</td><td class="n ${vcls(j.proc_kg)}">${j.proc_kg==null?'—':sgn(j.proc_kg)}</td>
   <td><small>${esc((j.gsm_change||'Same as BOM').split(', ').map(x=>GT[x]||x).join(', '))}</small></td><td>${stTag(j.status)}</td></tr>${S.open===j.wo?`<tr class="pl-drow"><td colspan="15">${detailHtml(j.wo)}</td></tr>`:''}`).join('')||'<tr><td colspan="15" class="pl-empty">No job cards for this filter.</td></tr>'}
  </tbody></table></div>`;
 }else if(S.tab==='own'){body=ownHtml();
 }else if(S.tab==='gsm'){const g=d.gsm||[];
  body=`<p class="pl-note">Each ply of each job card (good-data jobs only) grouped by the GSM actually used vs BOM. <b>Process waste %</b> = paper lost in running (after removing rejection and the GSM difference) — lower is better. If "Higher GSM" or "Lower GSM" has a lower process waste % than "Same GSM", that substitution ran well on the machine; the "GSM change" column shows how much paper weight it added (+) or saved (−).</p>
  <div class="pl-wrap"><table class="pl-t"><thead><tr><th>GSM used</th><th class="n">Job cards</th><th class="n">Plies</th><th class="n">Expected kg</th><th class="n">Actual kg</th><th class="n">Total extra</th><th class="n">GSM change kg</th><th class="n">Rejection kg</th><th class="n">Process waste kg</th><th class="n">Process waste %</th></tr></thead><tbody>
  ${g.map(r=>`<tr><td><b>${esc(GT[r.tag]||r.tag)}</b></td><td class="n">${fmt(r.wos)}</td><td class="n">${fmt(r.plies)}</td><td class="n">${fmt(r.exp_kg)}</td><td class="n">${fmt(r.act_kg)}</td><td class="n ${vcls(r.act_kg-r.exp_kg)}">${sgn(r.act_kg-r.exp_kg)}<small>${(num(r.var_pct)>0?'+':'')+r.var_pct}%</small></td><td class="n">${sgn(r.gsm_kg)}</td><td class="n">${fmt(r.rej_kg)}</td><td class="n">${sgn(r.proc_kg)}</td><td class="n"><b>${esc(r.proc_pct)}%</b></td></tr>`).join('')||'<tr><td colspan="10" class="pl-empty">No data.</td></tr>'}
  </tbody></table></div>`;
 }else{const m=(d.mills||[]).slice(),best=m.filter(r=>num(r.plies)>=10);const lo=best.length?Math.min(...best.map(r=>num(r.proc_pct))):null,ls=best.length?Math.min(...best.filter(r=>r.spread!=null).map(r=>num(r.spread))):null;
  body=`<p class="pl-note">Mill = supplier of the reel (from ERP inward). Each ply's process waste is shared to its reels by kg (good-data jobs only). <b>Process waste %</b> = average loss on this mill's paper — lower is better. <b>Median</b> = typical job. <b>Variation</b> = how much it jumps from job to job (std. dev. of process waste %, plies above 50 kg) — lower = more consistent paper. Trust mills with at least 10 plies. "Unknown" = reel's supplier not found in stock data.</p>
  <div class="pl-wrap"><table class="pl-t"><thead><tr><th>Mill / supplier</th><th class="n">Job cards</th><th class="n">Plies</th><th class="n">Reels</th><th class="n">Paper used kg</th><th class="n">Process waste kg</th><th class="n">Process waste %</th><th class="n">Median %</th><th class="n">Variation (±%)</th><th class="n">Best / worst %</th></tr></thead><tbody>
  ${m.map(r=>`<tr${num(r.plies)<10?' class="r-few"':''}><td><b>${esc(r.supplier)}</b>${num(r.plies)<10?'<small>few plies — not reliable</small>':''}</td><td class="n">${fmt(r.wos)}</td><td class="n">${fmt(r.plies)}<small>${fmt(r.plies_only)} only this mill</small></td><td class="n">${fmt(r.reels)}</td><td class="n">${fmt(r.kg)}</td><td class="n">${sgn(r.proc_kg)}</td>
   <td class="n ${num(r.plies)>=10&&num(r.proc_pct)===lo?'pl-green':''}"><b>${esc(r.proc_pct)}%</b></td><td class="n">${r.median==null?'—':esc(r.median)+'%'}</td><td class="n ${num(r.plies)>=10&&r.spread!=null&&num(r.spread)===ls?'pl-green':''}">${r.spread==null?'—':'±'+esc(r.spread)}</td><td class="n"><small>${r.best==null?'—':esc(r.best)+' / '+esc(r.worst)}</small></td></tr>`).join('')||'<tr><td colspan="10" class="pl-empty">No data.</td></tr>'}
  </tbody></table></div>`;}
 return head+kpi+shiftHtml(d)+tabs+bar+body;}

function tableData(){const d=S.data;if(!d)return null;
 if(S.tab==='own'){const rows=[],flag=[];ownGroups().forEach(c=>c.items.forEach(i=>i.jobs.slice().sort((a,b)=>OKS.includes(a.status)-OKS.includes(b.status)).forEach(j=>{const ok=OKS.includes(j.status);
   rows.push([ok?'OK':'Needs attention',c.name,i.name,dmy(j.d),j.shift||'',j.wo,j.plan==null?'':fmt(j.plan),fmt(j.prod),j.exp_kg==null?'':fmt(j.exp_kg),j.act_kg==null?'':fmt(j.act_kg),j.var_kg==null?'':sgn(j.var_kg),j.var_pct??'',gsmTxt(j),millTxt(j),(ST[j.status]||[j.status])[0],ok?'':why(j),itemNote(i).replace(/<[^>]+>/g,'')]);flag.push(ok?'':'red');})));
  return {title:'Owner report',head:['Section','Customer','Item','Production date','Shift','WO','Plan qty','Boxes made','Planned kg','Actual kg','Waste kg','Waste %','GSM used','Mill (process waste %)','Status','Reason','Item: GSM / best mill'],rows,flag};}
 if(S.tab==='jobs'){const js=jobsList();return {title:'Job cards',head:['Date','Shift','Start','WO','Customer','Item','Plan qty','Boxes made','Rej qty','Plan kg (plan qty)','Planned kg (boxes made)','Actual kg','Waste kg','Waste %','Rejection kg','GSM change kg','Process waste kg','GSM used','Reels','Full-balance-0 reels','Status'],
  rows:js.map(j=>[dmy(j.d),j.shift||'',j.start_time||'',j.wo+(j.merged?' (+'+j.merged.join(', ')+')':'')+(j.main?' (on '+j.main+')':''),j.customer,j.model||j.item,j.plan==null?'':fmt(j.plan),fmt(j.prod),fmt(j.rej),j.plan_kg==null?'':fmt(j.plan_kg),j.exp_kg==null?'':fmt(j.exp_kg),j.act_kg==null?'':fmt(j.act_kg),j.var_kg==null?'':fmt(j.var_kg),j.var_pct??'',j.rej_kg==null?'':fmt(j.rej_kg),j.gsm_kg==null?'':fmt(j.gsm_kg),j.proc_kg==null?'':fmt(j.proc_kg),(j.gsm_change||'Same as BOM'),fmt(j.reels),fmt(j.full0),(ST[j.status]||[j.status])[0]]),flag:js.map(j=>['HIGH WASTE','CHECK DATA'].includes(j.status)?'red':'')};}
 if(S.tab==='gsm')return {title:'Same vs other GSM',head:['GSM used','Job cards','Plies','Expected kg','Actual kg','Total extra kg','Extra %','GSM change kg','Rejection kg','Process waste kg','Process waste %'],
  rows:(d.gsm||[]).map(r=>[GT[r.tag]||r.tag,fmt(r.wos),fmt(r.plies),fmt(r.exp_kg),fmt(r.act_kg),fmt(r.act_kg-r.exp_kg),r.var_pct,fmt(r.gsm_kg),fmt(r.rej_kg),fmt(r.proc_kg),r.proc_pct]),flag:(d.gsm||[]).map(()=>'')};
 return {title:'Mill wise',head:['Mill / supplier','Job cards','Plies','Plies only this mill','Reels','Paper used kg','Process waste kg','Process waste %','Median %','Variation +/-%','Best %','Worst %'],
  rows:(d.mills||[]).map(r=>[r.supplier,fmt(r.wos),fmt(r.plies),fmt(r.plies_only),fmt(r.reels),fmt(r.kg),fmt(r.proc_kg),r.proc_pct,r.median??'',r.spread??'',r.best??'',r.worst??'']),flag:(d.mills||[]).map(r=>num(r.plies)<10?'grey':'')};}

function xls(){const t=tableData();if(!t)return;
 const body='<tr>'+t.head.map(h=>`<th>${esc(h)}</th>`).join('')+'</tr>'+t.rows.map((r,i)=>`<tr${t.flag[i]==='red'?' style="color:#c00;font-weight:bold"':''}>${r.map(c=>`<td>${esc(c)}</td>`).join('')}</tr>`).join('');
 const blob=new Blob(['﻿<html><head><meta charset="utf-8"></head><body><table border="1">'+body+'</table></body></html>'],{type:'application/vnd.ms-excel'});
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='Paper_PL_'+t.title.replace(/\W+/g,'_')+'_'+S.from+'_to_'+S.to+'.xls';document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},500);}

const asc=v=>String(v??'').replace(/[≤]/g,'<=').replace(/[–—]/g,'-').replace(/[^\x00-\x7F]/g,'');
const loadJs=src=>new Promise((res,rej)=>{if(document.querySelector('script[src="'+src+'"]'))return res();const s=document.createElement('script');s.src=src;s.onload=()=>res();s.onerror=()=>rej(Error('PDF library could not load. Check internet and try again.'));document.head.appendChild(s);});
async function pdf(btn){const t=tableData();if(!t)return;if(btn){btn.disabled=true;btn.textContent='…';}
 try{if(!(window.jspdf&&window.jspdf.jsPDF))await loadJs('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js');
  if(!(window.jspdf.jsPDF.API&&window.jspdf.jsPDF.API.autoTable))await loadJs('https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js');
  const doc=new window.jspdf.jsPDF({orientation:'landscape',unit:'pt',format:'a4'}),W=doc.internal.pageSize.getWidth(),s=S.data.summary||{};
  doc.setFillColor(31,78,120);doc.rect(28,24,W-56,30,'F');doc.setTextColor(255,255,255);doc.setFont('helvetica','bold');doc.setFontSize(14);doc.text('STARISH AUTOPAC - Paper P&L: '+t.title,38,44);
  doc.setTextColor(0);doc.setFont('helvetica','normal');doc.setFontSize(9);
  doc.text('Production '+dmy(S.from)+' to '+dmy(S.to)+'  |  Expected '+ton(s.exp_kg)+' t  |  Actual '+ton(s.act_kg)+' t  |  Extra '+ton(num(s.act_kg)-num(s.exp_kg))+' t ('+pct(num(s.act_kg)-num(s.exp_kg),s.exp_kg)+')  |  Rejection '+ton(s.rej_kg)+' t  |  GSM change '+ton(s.gsm_kg)+' t  |  Process '+ton(s.proc_kg)+' t  |  Generated '+new Date().toLocaleString('en-IN'),28,68);
  doc.autoTable({head:[t.head],body:t.rows.map(r=>r.map(asc)),startY:80,margin:{left:28,right:28},alternateRowStyles:{fillColor:[255,255,255]},styles:{textColor:0,lineColor:[0,0,0],lineWidth:0.4,font:'helvetica',fontSize:7,cellPadding:3,overflow:'linebreak',valign:'top'},headStyles:{fillColor:[38,50,56],textColor:255,fontStyle:'bold'},
   didParseCell:c=>{if(c.section==='body'&&t.flag[c.row.index]==='red'){c.cell.styles.textColor=[170,0,0];c.cell.styles.fontStyle='bold';}},
   didDrawPage:()=>{doc.setFontSize(8);doc.setTextColor(0);doc.text('Page '+doc.internal.getNumberOfPages(),W-70,doc.internal.pageSize.getHeight()-14);}});
  doc.save('Paper_PL_'+t.title.replace(/\W+/g,'_')+'_'+S.from+'_to_'+S.to+'.pdf');}
 catch(e){alert(e.message);}finally{if(btn){btn.disabled=false;btn.textContent='⬇ PDF';}}}

/* Daily A4 PDF (Mukesh 14-12-2026): one production day (shift date) -> A4 portrait: summary, job card list, ply detail per job, GSM + mill summary. */
async function dailyPdf(btn){const day=S.day||S.to;if(!day)return;if(btn){btn.disabled=true;btn.textContent='…';}
 try{const d=await rpc('job_paper_pl',{p_from:day,p_to:day});
  if(!(window.jspdf&&window.jspdf.jsPDF))await loadJs('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js');
  if(!(window.jspdf.jsPDF.API&&window.jspdf.jsPDF.API.autoTable))await loadJs('https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js');
  const doc=new window.jspdf.jsPDF({orientation:'portrait',unit:'pt',format:'a4'}),W=doc.internal.pageSize.getWidth(),H=doc.internal.pageSize.getHeight(),M=28,s=d.summary||{},js=d.jobs||[];
  const ex=num(s.act_kg)-num(s.exp_kg),red=[170,0,0],grn=[0,90,0];
  doc.setFillColor(31,78,120);doc.rect(M,24,W-2*M,34,'F');doc.setTextColor(255,255,255);doc.setFont('helvetica','bold');doc.setFontSize(14);
  doc.text('STARISH AUTOPAC - Paper P&L (job card wise)',M+10,40);doc.setFontSize(10);doc.text('Production date: '+dmy(day),M+10,53);
  doc.setFont('helvetica','normal');doc.setFontSize(8);doc.text('Generated '+new Date().toLocaleString('en-IN'),W-M-10,53,{align:'right'});
  doc.autoTable({startY:68,margin:{left:M,right:M},theme:'grid',alternateRowStyles:{fillColor:[255,255,255]},styles:{textColor:0,lineColor:[0,0,0],lineWidth:0.4,fontSize:9,cellPadding:4,halign:'center'},headStyles:{fillColor:[255,255,255],textColor:0,fontStyle:'bold'},
   head:[['Job cards','Planned (BOM)','Actual (ERP)','Waste','Rejection','GSM change','Process waste']],
   body:[[fmt(s.wos)+' ('+fmt(s.ok_wos)+' counted, '+fmt(s.noerp)+' no ERP paper)',ton(s.exp_kg)+' t',ton(s.act_kg)+' t',(ex>0?'+':'')+ton(ex)+' t ('+pct(ex,s.exp_kg)+')',ton(s.rej_kg)+' t',(num(s.gsm_kg)>0?'+':'')+ton(s.gsm_kg)+' t',ton(s.proc_kg)+' t ('+pct(s.proc_kg,s.exp_kg)+')']],
   didParseCell:c=>{if(c.section==='body'&&c.column.index===3){c.cell.styles.textColor=ex>0?red:grn;c.cell.styles.fontStyle='bold';}}});
  doc.autoTable({startY:doc.lastAutoTable.finalY+8,margin:{left:M,right:M},theme:'grid',alternateRowStyles:{fillColor:[255,255,255]},styles:{textColor:0,lineColor:[0,0,0],lineWidth:0.4,fontSize:8.5,cellPadding:3,halign:'right'},headStyles:{fillColor:[31,78,120],textColor:255,halign:'center'},columnStyles:{0:{halign:'left',fontStyle:'bold'}},
   head:[['Shift','Job cards','Boxes','Planned t (BOM)','Actual t','Waste t','Waste %','Not counted']],
   body:shiftRows(d).map(r=>{const w=num(r.act_kg)-num(r.exp_kg);return [r.shift==='?'?'Time missing':r.shift+(r.shift==='Day'?' (7:50-18:30)':r.shift==='Night'?' (18:30-5:30)':''),fmt(r.wos)+' ('+fmt(r.ok_wos)+' counted)',fmt(r.boxes),ton(r.exp_kg),ton(r.act_kg),(w>0?'+':'')+ton(w),pct(w,r.exp_kg),fmt(r.check)+' check, '+fmt(r.noerp)+' no ERP'];}),
   didParseCell:c=>{if(c.section==='body'&&c.row.raw&&c.row.raw[0]==='Total'){c.cell.styles.fontStyle='bold';c.cell.styles.fillColor=[255,255,255];}if(c.section==='body'&&(c.column.index===5||c.column.index===6)){c.cell.styles.fontStyle='bold';}}});
  doc.setFontSize(7.5);doc.setTextColor(0);
  doc.text(doc.splitTextToSize('All corrugation production entries of this Production Date. No paper in ERP = produced but no reel consumption saved in ERP yet. Expected = ERP BOM kg per box x corrugation Production Qty. Actual = ERP reel-wise consumption. Rejection = BOM kg x Rej Qty. GSM change = paper added (+) / saved (-) by using another GSM than BOM. Process waste = rest (setup, splice, trim, bit reel not returned). Totals use only jobs with BOM + production and no data problem. Check data = actual >1.5x or <0.85x expected (often full reels booked with balance 0).',W-2*M),M,doc.lastAutoTable.finalY+12);
  doc.autoTable({startY:doc.lastAutoTable.finalY+40,margin:{left:M,right:M},alternateRowStyles:{fillColor:[255,255,255]},styles:{textColor:0,lineColor:[0,0,0],lineWidth:0.4,font:'helvetica',fontSize:7.5,cellPadding:2.5,overflow:'linebreak',valign:'top'},headStyles:{fillColor:[38,50,56],textColor:255,fontStyle:'bold'},
   columnStyles:{3:{halign:'right'},4:{halign:'right'},5:{halign:'right'},6:{halign:'right'},7:{halign:'right'},8:{halign:'right'},9:{halign:'right'}},
   head:[['WO','Shift','Customer / item','Boxes','Plan kg','Act kg','Waste kg','Rej kg','GSM chg','Process','Status']],
   body:js.map(j=>[j.wo.replace(/^\d+\/\d+\//,''),(j.shift||'')+'\n'+(j.start_time||''),(j.customer||'')+'\n'+(j.model||j.item||''),fmt(j.prod),j.exp_kg==null?'-':fmt(j.exp_kg),j.act_kg==null?'-':fmt(j.act_kg),j.var_kg==null?'-':sgn(j.var_kg)+(j.var_pct==null?'':'\n'+(num(j.var_pct)>0?'+':'')+j.var_pct+'%'),j.rej_kg==null?'-':fmt(j.rej_kg),j.gsm_kg==null||!num(j.gsm_kg)?'-':sgn(j.gsm_kg),j.proc_kg==null?'-':sgn(j.proc_kg),(ST[j.status]||[j.status])[0]]),
   didParseCell:c=>{c.cell.text=(c.cell.text||[]).map(asc);if(c.section!=='body')return;const j=js[c.row.index];if(c.column.index===6&&num(j.var_kg)>0){c.cell.styles.textColor=red;c.cell.styles.fontStyle='bold';}if(c.column.index===10){if(j.status==='HIGH WASTE'||j.status==='CHECK DATA'){c.cell.styles.textColor=red;c.cell.styles.fontStyle='bold';}else if(j.status==='GOOD'){c.cell.styles.textColor=grn;c.cell.styles.fontStyle='bold';}}}});
  for(const j of js){const pl=j.plies_d||[];if(!pl.length)continue;let y=doc.lastAutoTable.finalY+14;if(y>H-110){doc.addPage();y=40;}
   doc.setFont('helvetica','bold');doc.setFontSize(9);doc.setTextColor(31,78,120);doc.text(asc(j.wo+'  '+(j.shift?j.shift+' '+(j.start_time||'')+'  ':'')+(j.customer||'').slice(0,40)+'  |  '+fmt(j.prod)+' boxes  |  '+(ST[j.status]||[j.status])[0]),M,y);
   doc.setFont('helvetica','normal');doc.setFontSize(7.5);doc.setTextColor(0);doc.text(asc(j.model||j.item||'').slice(0,110),M,y+10);
   doc.autoTable({startY:y+14,margin:{left:M,right:M},theme:'grid',alternateRowStyles:{fillColor:[255,255,255]},styles:{textColor:0,lineColor:[0,0,0],lineWidth:0.4,fontSize:7,cellPadding:2,overflow:'linebreak'},headStyles:{fillColor:[38,50,56],textColor:255},
    columnStyles:{3:{halign:'right'},4:{halign:'right'},5:{halign:'right'},6:{halign:'right'},7:{halign:'right'}},
    head:[['Ply','BOM GSM/BF/Shade','Used (GSM/BF/Shade size)','Exp kg','Act kg','Var kg','GSM chg','Process','Mill']],
    body:pl.map(p=>[p.ply_name||('Ply '+p.ply),p.bgsm?fmt(p.bgsm)+'/'+p.bbf+'/'+String(p.bshade||'').slice(0,3)+' ('+p.bdeckle+')':'-',(p.specs||'-')+(num(p.full0)?'\n'+fmt(p.full0)+' reel full (bal 0)':''),p.exp_kg==null?'-':fmt(p.exp_kg),p.act_kg==null?'-':fmt(p.act_kg),p.var_kg==null?'-':sgn(p.var_kg),p.gsm_kg==null||!num(p.gsm_kg)?'-':sgn(p.gsm_kg),p.exp_kg&&p.act_kg?sgn(p.proc_kg):'-',String(p.sups||'').replace(/Private Limited|Pvt\.? ?Ltd\.?|\(P\)|Limited/gi,'').trim()]).concat(mgRow(j,pl)?[mgRow(j,pl)]:[]),
    didParseCell:c=>{c.cell.text=(c.cell.text||[]).map(asc);if(c.section==='body'&&c.column.index===5&&pl[c.row.index]&&num(pl[c.row.index].var_kg)>0){c.cell.styles.textColor=red;c.cell.styles.fontStyle='bold';}if(c.section==='body'&&!pl[c.row.index])c.cell.styles.fontStyle='bold';}});}
  let y=doc.lastAutoTable.finalY+18;if(y>H-160){doc.addPage();y=40;}
  doc.setFont('helvetica','bold');doc.setFontSize(10);doc.setTextColor(31,78,120);doc.text('Same vs other GSM (this day)',M,y);
  doc.autoTable({startY:y+6,margin:{left:M,right:M},theme:'grid',alternateRowStyles:{fillColor:[255,255,255]},styles:{textColor:0,lineColor:[0,0,0],lineWidth:0.4,fontSize:7.5,cellPadding:2.5},headStyles:{fillColor:[38,50,56],textColor:255},
   head:[['GSM used','Jobs','Plies','Exp kg','Act kg','GSM chg kg','Rej kg','Process kg','Process %']],
   body:(d.gsm||[]).map(r=>[GT[r.tag]||r.tag,fmt(r.wos),fmt(r.plies),fmt(r.exp_kg),fmt(r.act_kg),sgn(r.gsm_kg),fmt(r.rej_kg),sgn(r.proc_kg),r.proc_pct+'%'])});
  y=doc.lastAutoTable.finalY+18;if(y>H-140){doc.addPage();y=40;}
  doc.setFont('helvetica','bold');doc.setFontSize(10);doc.setTextColor(31,78,120);doc.text('Mill wise (this day)',M,y);
  doc.autoTable({startY:y+6,margin:{left:M,right:M},theme:'grid',alternateRowStyles:{fillColor:[255,255,255]},styles:{textColor:0,lineColor:[0,0,0],lineWidth:0.4,fontSize:7.5,cellPadding:2.5},headStyles:{fillColor:[38,50,56],textColor:255},
   head:[['Mill / supplier','Jobs','Plies','Reels','Used kg','Process kg','Process %','Variation +/-%']],
   body:(d.mills||[]).map(r=>[r.supplier,fmt(r.wos),fmt(r.plies),fmt(r.reels),fmt(r.kg),sgn(r.proc_kg),r.proc_pct+'%',r.spread==null?'-':r.spread])});
  const n=doc.internal.getNumberOfPages();for(let i=1;i<=n;i++){doc.setPage(i);doc.setFont('helvetica','normal');doc.setFontSize(7.5);doc.setTextColor(0);doc.text('Paper P&L '+dmy(day)+'  -  Page '+i+' of '+n,W-M,H-14,{align:'right'});}
  if(!js.length){doc.setPage(1);doc.setFontSize(11);doc.setTextColor(192,0,0);doc.text('No ERP paper consumption found for this production date yet.',M,200);}
  doc.save('Paper_PL_Daily_'+day+'.pdf');}
 catch(e){alert(e.message);}finally{if(btn){btn.disabled=false;btn.textContent='⬇ Daily A4 PDF';}}}

async function load(){if(S.busy){S.again=true;return;}S.busy=true;S.again=false;S.err='';draw();const f=S.from,t=S.to;
 try{const d=await rpc('job_paper_pl',{p_from:f,p_to:t});if(S.from===f&&S.to===t){S.data=d;S.from=d.from;S.to=d.to;S.det={};S.open='';}else S.again=true;}
 catch(e){S.err=e.message;}finally{S.busy=false;draw();if(S.again)load();}}
async function openJob(wo){if(S.open===wo){S.open='';draw();return;}S.open=wo;if(S.det[wo]){draw();return;}S.detBusy=wo;draw();
 try{S.det[wo]=await rpc('job_paper_pl',{p_wo:wo});}catch(e){S.det[wo]={err:e.message};}finally{S.detBusy='';draw();}}

function draw(){const r=S.root;if(!r||!r.isConnected)return;r.innerHTML=html();const $=s=>r.querySelector(s);
 if($('#plLoad'))$('#plLoad').onclick=()=>{S.from=$('#plFrom').value;S.to=$('#plTo').value;load();};
 if($('#plXls'))$('#plXls').onclick=xls;if($('#plDay'))$('#plDay').onchange=e=>{S.day=e.target.value;};if($('#plDayPdf'))$('#plDayPdf').onclick=e=>dailyPdf(e.currentTarget);if($('#plPdf'))$('#plPdf').onclick=e=>pdf(e.currentTarget);
 if($('#plSh'))$('#plSh').onchange=e=>{S.sh=e.target.value;draw();};if($('#plQ'))$('#plQ').oninput=e=>{S.q=e.target.value;const pos=e.target.selectionStart;draw();const s=r.querySelector('#plQ');if(s){s.focus();s.setSelectionRange(pos,pos);}};
 r.querySelectorAll('[data-plt]').forEach(b=>b.onclick=()=>{S.tab=b.dataset.plt;draw();});
 r.querySelectorAll('[data-plst]').forEach(b=>b.onclick=()=>{S.st=b.dataset.plst;S.tab='jobs';draw();});
 r.querySelectorAll('[data-plsh]').forEach(b=>b.onclick=()=>{S.sh=S.sh===b.dataset.plsh?'all':b.dataset.plsh;if(S.tab!=='own')S.tab='jobs';draw();});
 r.querySelectorAll('[data-plwo]').forEach(b=>b.onclick=()=>openJob(b.dataset.plwo));}

export function mountPaperPL(el,o){if(!el)return;S.root=el;el.classList.add('pl-root');o=o||{};
 if(!document.getElementById('plCss')){const s=document.createElement('style');s.id='plCss';s.textContent=CSS;document.head.appendChild(s);}
 if(!S.to){const t=new Date();S.to=iso(new Date(t.getTime()-864e5));S.from=iso(new Date(t.getTime()-30*864e5));S.day=S.to;S.st='all';}
 /* Follow the portal's top From / To / Shift filter (Mukesh 14-12: 12-12 selected but 30 days shown) */
 let chg=false;if(o.from&&o.to){const f=o.from<=o.to?o.from:o.to,t=o.from<=o.to?o.to:o.from;if(f!==S.from||t!==S.to){S.from=f;S.to=t;S.day=t;chg=true;}}
 if(o.shift){const sh=['Day','Night'].includes(o.shift)?o.shift:'all';if(sh!==S.sh)S.sh=sh;}
 draw();if(!S.data||chg)load();}

const CSS=`.pl-root{max-width:1500px}.pl-mg{color:#6a1b9a!important;font-weight:600}.pl-merge{background:#f3e5f5;color:#6a1b9a}.pl-sec{margin:18px 0 8px;font-size:18px;padding:8px 12px;border-radius:8px}.pl-sec.bad{background:#fdecea;color:#b71c1c}.pl-sec.ok{background:#e8f5e9;color:#1b5e20}.pl-cust{margin:10px 0 16px}.pl-cust h3{margin:6px 0;font-size:16px}.pl-cust h3 small{font-weight:400;color:#607d8b;font-size:12px;margin-left:6px}.pl-item{margin:6px 0 10px 10px}.pl-inote{font-size:12px;color:#37474f;margin:2px 0 4px}.r-bad td{background:#fff1f0}.r-att td{background:#fffaf0}
.pl-top{display:flex;align-items:center;gap:12px;margin-bottom:12px}.pl-top h2{margin:0;font-size:20px}
.pl-root .pl-btn,.pl-root .pl-tabs button,.pl-root .pl-chips button{border:1px solid #d5dde5;background:#fff;color:#1f2d3a;border-radius:10px;padding:8px 12px;font-weight:600;cursor:pointer}
.pl-root .pl-tabs button.on{background:#1f4e78;color:#fff;border-color:#1f4e78}.pl-tabs{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}
.pl-root .pl-chips button{padding:5px 10px;font-size:12.5px}.pl-root .pl-chips button.on{background:#263238;color:#fff}.pl-chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
.pl-card{background:#fff;border-radius:14px;padding:18px;box-shadow:0 1px 3px rgba(0,0,0,.08)}
.pl-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px}.pl-k{background:#fff;border-radius:12px;padding:12px 14px;box-shadow:0 1px 3px rgba(0,0,0,.08);border-top:4px solid #1f4e78}
.pl-k small{display:block;color:#5d6b74;font-size:12px}.pl-k>b{display:block;font-size:24px;margin:2px 0}.pl-k span{display:block;color:#5d6b74;font-size:12.5px}.pl-in{color:#1f2d3a}
.pl-k.red{border-top-color:#d32f2f}.pl-k.red>b{color:#c62828}.pl-k.grn{border-top-color:#2e7d32}.pl-k.grn>b{color:#2e7d32}
.pl-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:flex-end;margin-bottom:10px}.pl-bar label{display:flex;flex-direction:column;font-size:12px;color:#5d6b74;font-weight:600}
.pl-bar select{padding:7px 8px;border:1px solid #d5dde5;border-radius:8px}.pl-bar input{padding:7px 8px;border:1px solid #d5dde5;border-radius:8px}.pl-q{flex:1;min-width:200px}
.pl-note{color:#5d6b74;font-size:12.5px;margin:4px 2px 10px}
.pl-wrap{overflow-x:auto;background:#fff;border-radius:12px;box-shadow:0 1px 3px rgba(0,0,0,.08);margin-bottom:8px}
.pl-t{width:100%;border-collapse:collapse;font-size:13px}.pl-t th{background:#263238;color:#fff;text-align:left;padding:9px 8px;white-space:nowrap}
.pl-t td{padding:8px;border-bottom:1px solid #edf0f2;vertical-align:top}.pl-t td small{display:block;color:#6b7780;font-size:11.5px}
.pl-t .n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}.pl-row{cursor:pointer}.pl-row:hover td,.pl-row.on td{background:#f3f7fb}
.pl-drow>td{background:#f8fafc;padding:10px}.pl-det .pl-t th{background:#455a64}.r-full td{background:#fdecea}.r-few td{color:#8a959c}
.pl-root .pl-main{background:#1f4e78;color:#fff;border-color:#1f4e78}
.pl-t tr.r-tot td{background:#eef3f8;font-weight:700}.pl-shift{margin-top:12px}
.pl-red{color:#c0262d!important;font-weight:700}.pl-green{color:#2e7d32!important;font-weight:700}.pl-empty{text-align:center;color:#6b7780;padding:20px}
.pl-st{display:inline-block;font-size:11px;font-weight:700;border-radius:8px;padding:2px 8px;white-space:nowrap}.pl-good{background:#e7f6ee;color:#15803d}.pl-watch{background:#fff3e0;color:#c25e00}.pl-high{background:#fdecea;color:#c62828}.pl-check{background:#ede7f6;color:#5e35b1}.pl-grey{background:#eceff1;color:#546e7a}.pl-noerp{background:#e3f2fd;color:#1565c0}
@media(max-width:700px){.pl-top h2{font-size:17px}.pl-bar label{flex:1}.pl-q{flex-basis:100%}}`;
