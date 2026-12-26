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
const bxTxt=j=>+j.bx===0.5?'2 joint: corr '+fmt(j.prod_raw)+' ÷2':+j.bx===2?'1 board=2 box: corr '+fmt(j.prod_raw)+' ×2':'';
const pct=(a,b)=>num(b)?(100*num(a)/num(b)).toFixed(1)+'%':'—';
const sgn=v=>(num(v)>0?'+':'')+fmt(v);
const dmy=s=>s?String(s).slice(0,10).split('-').reverse().join('-'):'';
const iso=d=>new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10);
async function rpc(fn,body,n=0){try{return await rpc1(fn,body);}catch(e){if(n<2&&/timeout|50[234]|Failed to fetch/i.test(e.message)){await new Promise(r=>setTimeout(r,1500*(n+1)));return rpc(fn,body,n+1);}if(/timeout/i.test(e.message))throw Error('Server busy. Please tap Apply dates again after 1 minute.');throw e;}}
async function rpc1(fn,body){const r=await fetch(URL_+fn,{method:'POST',headers:{apikey:KEY_,Authorization:'Bearer '+KEY_,'Content-Type':'application/json'},body:JSON.stringify(body)});const t=await r.text();let j=null;try{j=t?JSON.parse(t):null}catch{}if(!r.ok)throw Error((j&&(j.message||j.hint))||('Server error '+r.status));return j;}

const S={root:null,data:null,busy:false,err:'',from:'',to:'',tab:'easy',q:'',st:'all',open:'',det:{},detBusy:'',day:'',sh:'all'};
const ST={'MERGED':['Merged run (paper on main job)','pl-merge'],'GOOD':['Good (up to 3% extra)','pl-good'],'WATCH':['Watch (3-8%)','pl-watch'],'HIGH WASTE':['High waste (>8%)','pl-high'],'CHECK DATA':['Check data','pl-check'],'NO BOM':['No BOM','pl-grey'],'NO PRODUCTION':['No production qty','pl-grey'],'NO ERP PAPER':['No paper in ERP','pl-noerp'],'NOT RUN':['Not run','pl-grey']};
const stTag=s=>{const x=ST[s]||[s,'pl-grey'];return `<span class="pl-st ${x[1]}">${esc(x[0])}</span>`;};
const GT={'SAME GSM':'Same GSM as BOM','HIGHER GSM':'Higher GSM than BOM','LOWER GSM':'Lower GSM than BOM','NOT IN BOM':'Ply not in BOM','NOT USED':'BOM ply not booked','SHARED':'Shared reel'};
const vcls=v=>num(v)>0?'pl-red':num(v)<0?'pl-green':'';
const match=(o,q)=>!q||[o.wo,o.customer,o.item,o.model,o.gsm_change,o.status].join(' ').toLowerCase().includes(q);

function jobsList(){const q=S.q.trim().toLowerCase();return (S.data?.jobs||[]).filter(j=>(S.sh==='all'||j.shift===S.sh)&&(S.st==='all'||j.status===S.st||(S.st==='ok'&&['GOOD','WATCH','HIGH WASTE'].includes(j.status)))&&match(j,q));}

/* Merged run main job: ply table has only this job's BOM; add the merged jobs' BOM paper as one row so the total matches */
function addKids(pl,kids){if(!kids||!kids.length)return pl;return (pl||[]).map(p=>{let ae=0,ar=0,ag=0,aa=0;for(const k of kids)for(const c of (k||[]))if(String(c.ply)===String(p.ply)){ae+=num(c.exp_kg);ar+=num(c.rej_kg);aa+=num(c.act_kg);if(num(p.gsm_w)&&num(c.bgsm))ag+=num(c.exp_kg)*(num(p.gsm_w)/num(c.bgsm)-1);}if(!ae&&!ar&&!aa)return p;const oe=num(p.exp_kg),e=Math.round((oe+ae)*10)/10,r=Math.round((num(p.rej_kg)+ar)*10)/10,g=p.gsm_kg==null?null:Math.round((num(p.gsm_kg)+ag)*10)/10,act=p.act_kg==null&&!aa?null:Math.round((num(p.act_kg)+aa)*10)/10,v=act==null?null:Math.round((act-e)*10)/10;return {...p,act_kg:act,exp_kg:e,rej_kg:r,gsm_kg:g,var_kg:v,proc_kg:v==null?p.proc_kg:Math.round((v-num(g)-r)*10)/10,kid_kg:Math.round(ae)};});}
function mgExp(j,pl){if(!j.merged)return 0;const own=(pl||[]).reduce((t,p)=>t+num(p.exp_kg),0);return Math.round(num(j.exp_kg)-own);}
function mgRow(j,pl){const e=mgExp(j,pl);return e>5?['Merged jobs','BOM of '+j.merged.map(w=>w.replace(/^\d+\/\d+\//,'')).join(', '),'paper booked on this job',fmt(e),'-','-'+fmt(e),'-','-',''] :null;}
/* Shared reels (ply-wise): a ply of this job ran on another job's reels (sh_to) / this ply also carries another job's BOM (sh_from) */
const sw=w=>String(w||'').replace(/^\d+\/\d+\//,'');
function shTxt(j){const a=[];if(j.sh_to&&j.sh_to.length&&!j.main)a.push('Some plies ran on '+j.sh_to.map(sw).join(', ')+' reels');if(j.sh_from&&j.sh_from.length)a.push('+ shared plies of '+j.sh_from.map(sw).join(', '));return a.join('; ');}
function shTag(j){return shTxt(j)?`<small class="pl-mg">${esc(shTxt(j))}</small>`:'';}
function plyNote(p){if(p.sh_to)return 'Ran on '+sw(p.sh_to)+' reels; BOM '+fmt(p.sh_exp)+' kg counted there';if(p.sh_from&&p.sh_from.length)return '+ BOM of '+p.sh_from.map(x=>sw(x.wo)+' '+x.ply+' '+fmt(x.kg)+' kg').join(', ');return '';}
/* Job merge (Mukesh 17-12): user picks the main job / keep separate / auto; saved in rc_ply_share via PIN-checked RPC */
function mergeBox(wo){const jl=(S.data?.jobs||[]).find(x=>x.wo===wo)||{},cur=jl.man||'',m=S.mg||{};
 const dd=x=>Math.abs((new Date(x.d)-new Date(jl.d))/864e5);
 const opts=(S.data?.jobs||[]).filter(x=>x.wo!==wo&&x.status!=='NOT RUN'&&dd(x)<=1).sort((a,b)=>dd(a)-dd(b)||String(a.wo).localeCompare(b.wo));
 const sel=m.wo===wo&&m.main!=null?m.main:cur;
 const now=cur==='-'?'Kept separate (by you)':cur&&jl.main!==cur&&(jl.merged||[]).includes(cur)?'Merged with '+sw(cur)+' (by you). This job is the main one because the paper is booked here':cur&&jl.main&&jl.main!==cur?'Merged into '+sw(jl.main)+' (you chose '+sw(cur)+', its paper is on '+sw(jl.main)+')':cur&&!jl.main?'You chose '+sw(cur)+', but not added yet: no paper in ERP on '+sw(cur):cur?'Merged into '+sw(cur)+' (by you)':jl.main&&(((S.data?.jobs||[]).find(x=>x.wo===jl.main)||{}).man===wo)?'Merged into '+sw(jl.main)+' (by you, saved on '+sw(jl.main)+')':jl.main?'Auto: merged into '+sw(jl.main):(jl.sh_to||[]).length?'Auto: some plies on '+jl.sh_to.map(sw).join(', '):'Auto: not merged';
 return `<div class="pl-mbox"><b>Job merge</b> <small>Now: ${esc(now)}</small>
 <div class="pl-mrow"><select id="plMMain"><option value=""${sel===''?' selected':''}>Auto (system decides)</option><option value="-"${sel==='-'?' selected':''}>Keep separate (no merge)</option>
 ${opts.map(x=>`<option value="${esc(x.wo)}"${sel===x.wo?' selected':''}>Merge into ${esc(sw(x.wo))} · ${esc(String(x.customer||'').slice(0,28))} · ${esc(x.shift||'')} ${esc(dmy(x.d))}</option>`).join('')}</select>
 <input id="plMName" placeholder="Approver name" value="${esc(m.name||'')}"><input id="plMPin" type="password" placeholder="PIN" autocomplete="off"><button class="pl-btn" data-plmsave="${esc(wo)}">Save</button></div>
 ${m.msg&&m.wo===wo?`<small class="${m.ok?'pl-green':'pl-red'}">${esc(m.msg)}</small>`:''}</div>`;}
async function saveMerge(wo){const r=S.root,main=r.querySelector('#plMMain').value,name=r.querySelector('#plMName').value.trim(),pin=r.querySelector('#plMPin').value;
 S.mg={wo,main,name,msg:'Saving…',ok:true};draw();
 try{const d=main?await rpc('pl_set_pair',{p_wo:wo,p_main:main,p_name:name,p_pin:pin}):await rpc('pl_clear_pair',{p_wo:wo,p_name:name,p_pin:pin});
  S.mg={wo,name,msg:d&&d.msg||'',ok:!!(d&&d.ok)};if(d&&d.ok){const keep=S.open;await load();S.open='';await openJob(keep);}else draw();}
 catch(e){S.mg={wo,main,name,msg:e.message,ok:false};draw();}}
function bomBox(wo,j0){const own=(j0.plies_d||[]).filter(p=>p.kpb!=null).sort((a,b)=>a.ply-b.ply),code=j0.code||'',be=j0.berp||{},b=S.bf||{};if(!code||!own.length)return '';
 const tot=own.reduce((t,p)=>t+Number(p.kpb||0),0),fixed=Object.keys(be).length;
 return `<div class="pl-mbox"><b>BOM weight fix</b> <small>Item ${esc(code)} · kg per box per ply · now total ${(+tot).toFixed(3)} kg/box${fixed?' · <span class="pl-red">fixed by you on '+fixed+' ply (ERP: '+Object.entries(be).map(([k,v])=>'ply '+k+' = '+(+v).toFixed(3)).join(', ')+')</span>':' · from ERP BOM'}. Fix applies to ALL job cards of this item.</small>
 <div class="pl-mrow">${own.map(p=>`<label class="pl-bply">${esc(p.ply_name||('Ply '+p.ply))}<input data-plbply="${p.ply}" type="number" step="0.001" min="0" value="${(+p.kpb).toFixed(4).replace(/0+$/,'').replace(/\.$/,'')}"></label>`).join('')}<span class="pl-btot" id="plBTot">Total ${(+tot).toFixed(3)} kg/box</span></div>
 <div class="pl-mrow"><input id="plBName" placeholder="Approver name" value="${esc(b.name||(S.mg||{}).name||'')}"><input id="plBPin" type="password" placeholder="PIN" autocomplete="off"><button class="pl-btn" data-plbsave="${esc(wo)}">Save BOM</button>${fixed?`<button class="pl-btn" data-plbclr="${esc(wo)}">Reset to ERP BOM</button>`:''}</div>
 ${b.msg&&b.wo===wo?`<small class="${b.ok?'pl-green':'pl-red'}">${esc(b.msg)}</small>`:''}</div>`;}
async function saveBom(wo,clear){const r=S.root,d=S.det[wo]||{},j0=(d.jobs||[])[0]||{},code=j0.code||'',name=r.querySelector('#plBName').value.trim(),pin=r.querySelector('#plBPin').value;
 const k={};r.querySelectorAll('[data-plbply]').forEach(i=>{k[i.dataset.plbply]=i.value;});
 S.bf={wo,name,msg:'Saving…',ok:true};draw();
 try{const x=clear?await rpc('pl_clear_bom',{p_item:code,p_name:name,p_pin:pin}):await rpc('pl_set_bom',{p_item:code,p_kpb:k,p_name:name,p_pin:pin});
  S.bf={wo,name,msg:x&&x.msg||'',ok:!!(x&&x.ok)};if(x&&x.ok){const keep=S.open;await load();S.open='';await openJob(keep);}else draw();}
 catch(e){S.bf={wo,name,msg:e.message,ok:false};draw();}}
function splitBox(wo){const p=S.sp;if(!p||p.wo!==wo)return '';const jl=(S.data?.jobs||[]).find(x=>x.wo===wo)||{};
 const dd=x=>Math.abs((new Date(x.d)-new Date(jl.d))/864e5),jobs=(S.data?.jobs||[]).filter(x=>x.wo===wo||(x.status!=='NOT RUN'&&dd(x)<=2)).sort((a,b)=>dd(a)-dd(b)||String(a.wo).localeCompare(b.wo));
 const tot=p.rows.reduce((t,r)=>t+num(r.kg),0),L=['','1 Top','2 Flute 1','3 Liner 1 / Bottom','4 Flute 2','5 Liner 2 / Bottom'];
 return `<div class="pl-mbox"><b>Reel split · reel ${esc(p.reel)}</b> <small>${p.busy?'Loading…':p.has?'Saved split shown. Change and Save, or Remove split.':'Not split yet.'} ERP used kg for this reel: ${p.erp!=null?fmt(p.erp):'?'} · split total now <b id="plSTot">${fmt(tot)}</b> kg (must not be more than ERP kg; first job = ERP kg minus the others)</small>
 ${p.rows.map((r,i)=>`<div class="pl-mrow"><select data-plsr="${i}" data-f="wo"><option value="">Job card…</option>${jobs.map(x=>`<option value="${esc(x.wo)}"${r.wo===x.wo?' selected':''}>${esc(sw(x.wo))} · ${esc(String(x.customer||'').slice(0,24))} · ${esc(x.shift||'')} ${esc(dmy(x.d))}</option>`).join('')}${r.wo&&!jobs.some(x=>x.wo===r.wo)?`<option value="${esc(r.wo)}" selected>${esc(sw(r.wo))}</option>`:''}</select>
 <select data-plsr="${i}" data-f="ply">${[1,2,3,4,5].map(n=>`<option value="${n}"${Number(r.ply)===n?' selected':''}>Layer ${L[n]}</option>`).join('')}</select>
 <input data-plsr="${i}" data-f="kg" type="number" step="1" min="0" placeholder="kg" value="${esc(r.kg??'')}"><button class="pl-btn" data-plsdel="${i}">✕</button></div>`).join('')}
 <div class="pl-mrow"><button class="pl-btn" id="plSAdd">+ Add job card</button></div>
 <div class="pl-mrow"><input id="plSName" placeholder="Approver name" value="${esc(p.name||(S.mg||{}).name||'')}"><input id="plSPin" type="password" placeholder="PIN" autocomplete="off"><button class="pl-btn" id="plSSave">Save split</button>${p.has?'<button class="pl-btn" id="plSClr">Remove split</button>':''}<button class="pl-btn" id="plSClose">Close</button></div>
 ${p.msg?`<small class="${p.ok?'pl-green':'pl-red'}">${esc(p.msg)}</small>`:''}</div>`;}
async function openSplit(wo,reel,ply,kg){S.sp={wo,reel,rows:[{wo,ply,kg:Math.round(num(kg))},{wo:'',ply,kg:''}],busy:true,has:false,erp:null};draw();
 try{const l=await rpc('rc_split_list',{p_reel:reel})||[];S.sp.has=l.length>0;if(l.length){S.sp.rows=l.map(x=>({wo:x.wo_no,ply:x.ply_no,kg:x.kg}));S.sp.erp=l[0].erp_kg;}else{const rs=((S.det[wo]||{}).reels||[]).filter(x=>x.reel===reel);S.sp.erp=rs.reduce((t,x)=>t+num(x.kg),0)||null;}}catch(e){S.sp.msg=e.message;S.sp.ok=false;}
 S.sp.busy=false;draw();}
function spRead(){const r=S.root,p=S.sp;if(!p)return;r.querySelectorAll('[data-plsr]').forEach(i=>{const row=p.rows[+i.dataset.plsr];if(row)row[i.dataset.f]=i.value;});const n=r.querySelector('#plSName');if(n)p.name=n.value.trim();}
async function saveSplit(clear){const p=S.sp,r=S.root;spRead();const pin=(r.querySelector('#plSPin')||{}).value||'';
 const rows=p.rows.filter(x=>x.wo&&num(x.kg)>0).map(x=>({wo:x.wo,ply:Number(x.ply),kg:num(x.kg)}));
 if(!clear&&rows.length<2){p.msg='Give at least 2 rows with job card and kg.';p.ok=false;draw();return;}
 const tot=rows.reduce((t,x)=>t+x.kg,0);if(!clear&&p.erp&&tot>num(p.erp)+1){p.msg='Total '+fmt(tot)+' kg is more than the reel\'s ERP used kg '+fmt(p.erp)+'. Reduce the kg of the job where ERP booked it (ERP kg minus the other jobs).';p.ok=false;draw();return;}
 p.msg='Saving…';p.ok=true;draw();
 try{const x=clear?await rpc('rc_split_clear',{p_reel:p.reel,p_name:p.name,p_pin:pin}):await rpc('rc_split_set',{p_reel:p.reel,p_rows:rows,p_name:p.name,p_pin:pin,p_src:'portal'});
  p.msg=x&&x.msg||'';p.ok=!!(x&&x.ok);if(p.ok){p.has=!clear;const keep=S.open,sp=S.sp;await load();S.open='';await openJob(keep);S.sp=sp;}draw();}
 catch(e){p.msg=e.message;p.ok=false;draw();}}
function detailHtml(wo){const d=S.det[wo];if(S.detBusy===wo)return '<div class="pl-det">Loading…</div>';if(!d)return '';if(d.err)return `<div class="pl-det pl-red">${esc(d.err)}</div>`;
 const j0=(d.jobs||[])[0]||{},pl=addKids(j0.plies_d||[],d.kids),rs=d.reels||[],jl=(S.data?.jobs||[]).find(x=>x.wo===wo)||{},j={...j0,merged:jl.merged,exp_kg:jl.merged?jl.exp_kg:j0.exp_kg};
 return `<div class="pl-det">${mergeBox(wo)}${bomBox(wo,j0)}<b>Ply wise</b> <small>(BOM = ERP BOM kg per box × ${fmt(j.prod)} boxes produced${bxTxt(j)?' ('+esc(bxTxt(j))+')':''}${d.kids&&d.kids.length?' + BOM of merged jobs '+esc((j.merged||[]).map(w=>w.replace(/^\d+\/\d+\//,'')).join(', '))+' (their BOM and reels) added to each ply':''}; reel size is for info only)</small>
 <div class="pl-wrap"><table class="pl-t"><thead><tr><th>Ply</th><th>BOM paper</th><th>Paper used</th><th class="n">Expected kg</th><th class="n">Actual kg</th><th class="n">Variance</th><th class="n">GSM effect</th><th class="n">Rejection</th><th class="n">Process waste</th><th>Mill</th></tr></thead><tbody>
 ${mgExp(j,pl)>5?`<tr class="r-att"><td><b>Merged jobs</b></td><td colspan="2">BOM paper of ${esc(j.merged.join(', '))} (their reels are booked on this job)</td><td class="n"><b>${fmt(mgExp(j,pl))}</b></td><td class="n">—</td><td class="n pl-green">−${fmt(mgExp(j,pl))}</td><td colspan="4"></td></tr>`:''}
 ${pl.map(p=>`<tr><td>${esc(p.ply_name||('Ply '+p.ply))}</td><td>${p.bgsm?`${fmt(p.bgsm)} / ${esc(p.bbf)} / ${esc(p.bshade)}<small>deckle ${esc(p.bdeckle)}</small>`:'—'}</td><td>${esc(p.specs||'—')}<small>${p.gsm_tag?esc(GT[p.gsm_tag]||p.gsm_tag):''}${num(p.full0)?` · ${fmt(p.full0)} reel(s) booked full (balance 0)`:''}${plyNote(p)?' · '+esc(plyNote(p)):''}</small></td>
  <td class="n">${fmt(p.exp_kg)}</td><td class="n">${fmt(p.act_kg)}</td><td class="n ${vcls(p.var_kg)}">${p.var_kg==null?'—':sgn(p.var_kg)}</td><td class="n">${p.gsm_kg==null?'—':sgn(p.gsm_kg)}</td><td class="n">${p.rej_kg==null?'—':fmt(p.rej_kg)}</td><td class="n ${vcls(p.proc_kg)}">${p.exp_kg&&p.act_kg?sgn(p.proc_kg)+'<small>'+pct(p.proc_kg,p.exp_kg)+'</small>':'—'}</td><td><small>${esc(p.sups||'')}</small></td></tr>`).join('')}
 </tbody></table></div>
 <b>Reels (ERP)</b><div class="pl-wrap"><table class="pl-t"><thead><tr><th>Ply</th><th>Reel</th><th>Mill reel</th><th>GSM / BF / Shade</th><th class="n">Size</th><th class="n">Start kg</th><th class="n">Balance kg</th><th class="n">Used kg</th><th>Mill</th><th>Reel split</th></tr></thead><tbody>
 ${rs.map(r=>{const spl=r.start==null&&r.end==null;return `<tr${spl?' class="r-att"':num(r.end)===0?' class="r-full"':''}><td>${esc(r.ply)}</td><td>${esc(r.reel)}</td><td>${esc(r.mill)}</td><td>${fmt(r.gsm)} / ${esc(r.bf)} / ${esc(r.shade)}</td><td class="n">${esc(r.size)}</td><td class="n">${spl?'—':fmt(r.start)}</td><td class="n">${spl?'—':fmt(r.end)}</td><td class="n">${fmt(r.kg)}</td><td><small>${esc(r.supplier)}</small></td><td>${spl?'<small class="pl-mg">Split reel</small> ':''}<button class="pl-btn pl-sbtn" data-plsplit="${esc(r.reel)}" data-plsply="${esc(r.ply)}" data-plskg="${esc(r.kg)}" data-plswo="${esc(wo)}">Split</button></td></tr>`;}).join('')}
 </tbody></table></div><small>Pink rows = reel booked fully used (balance 0). If the reel actually came back with a bit, the actual kg is too high. Yellow rows = reel split across job cards (kg shared out of the reel's ERP total). Tap Split when one reel ran on more than one job card or layer.</small>${splitBox(wo)}</div>`;}

/* Owner report (Mukesh 14-12): customer -> item -> job card; OK jobs kept apart, rest highlighted with reason, GSM and mill. */
/* OK = waste up to 3%; a merged job follows its main job */
const isOk=j=>{if(j.status==='MERGED'){const m=(S.data?.jobs||[]).find(x=>x.wo===j.main);return !m||m.status==='GOOD';}return j.status==='GOOD';};
const wcls=(w,e)=>{if(!num(e))return '';const p=100*num(w)/num(e);return p>6?'pl-red':p>3?'pl-amber':'pl-green';};
const OKS=['GOOD','MERGED'],CNT=['GOOD','WATCH','HIGH WASTE'];
const mshort=s=>String(s||'').replace(/\(.*?\)/g,'').replace(/\b([A-Z])\.(?=[A-Z]\b|[A-Z]\.)/g,'$1').replace(/\b(pvt|private|ltd|limited|llp|industries|industry|paper|papers|mills?|co|company|and)\b\.?/gi,'').replace(/[.,]/g,' ').replace(/\s+/g,' ').trim().split(' ').slice(0,2).join(' ')||String(s||'?');
const millTxt=j=>(j.mills||[]).map(m=>mshort(m.s)+(m.pw==null?'':' '+(num(m.pw)>0?'+':'')+m.pw+'%')).join(', ');
const gsmTxt=j=>!j.gsm_change?'Same GSM as BOM':j.gsm_change.split(', ').map(x=>GT[x]||x).join(', ')+(num(j.gsm_kg)?' ('+sgn(j.gsm_kg)+' kg)':'');
function why(j){const s=j.status;const mg=(j.merged?'Merged run with '+j.merged.join(', ')+' (planned includes them). ':'')+(shTxt(j)?shTxt(j)+'. ':'');const r0=why0(j);return r0?mg+r0:mg.trim();}
/* Check data reason + fix (Mukesh 22-12): from ply-wise expected vs actual. */
function chk(j){const pl=(j.plies_d||[]).filter(p=>num(p.exp_kg)>20),e=num(j.exp_kg),a=num(j.act_kg),pn=p=>p.ply_name||('Ply '+p.ply),rt=p=>num(p.act_kg)/num(p.exp_kg);
 if(!e)return {why:'No planned paper',fix:'check BOM',sh:'Check BOM'};
 if(a>e){if(pl.length>=3&&pl.every(p=>rt(p)>=1.6&&rt(p)<=2.6))return {why:'Every ply about 2x BOM',fix:'BOM weight looks half. Check ERP One Box Weight, then use BOM weight fix',sh:'BOM half? Check ERP box wt, BOM fix'};
  const hi=pl.filter(p=>rt(p)>1.4).sort((x,y)=>(num(y.act_kg)-num(y.exp_kg))-(num(x.act_kg)-num(x.exp_kg)));const w=[];
  if(hi.length)w.push('extra on '+hi.slice(0,3).map(p=>pn(p)+' +'+fmt(num(p.act_kg)-num(p.exp_kg))+' kg').join(', '));if(num(j.full0))w.push(fmt(j.full0)+' reel(s) booked full (balance 0)');
  return {why:w.join('; ')||'Actual far above planned',fix:(num(j.full0)?'if a bit came back, enter balance weight in ERP; ':'')+'if that reel also ran on another job, Split the reel (or Merge the jobs)',sh:(num(j.full0)?'Bit wt in ERP / ':'')+'Split reel or Merge'};}
 if(pl.length>=3&&pl.every(p=>rt(p)>=0.4&&rt(p)<=0.6))return {why:'Every ply about half of BOM',fix:'BOM weight may be double. Check ERP One Box Weight, then use BOM weight fix',sh:'BOM double? Check ERP box wt, BOM fix'};
 const lo=pl.filter(p=>rt(p)<0.7);
 return {why:lo.length?'short on '+lo.slice(0,3).map(p=>pn(p)+' '+fmt(p.act_kg)+' of '+fmt(p.exp_kg)+' kg').join(', '):'Actual far below planned',fix:'reel probably booked on another job: open that job and Split the reel (or Merge the jobs); if not entered at all, add consumption in ERP',sh:'Split reel / Merge, or ERP entry'};}
function why0(j){const s=j.status;
 if(s==='HIGH WASTE'||s==='WATCH'){const r=[];if(num(j.proc_kg)>0)r.push('process waste '+fmt(j.proc_kg)+' kg');if(num(j.rej_kg)>0)r.push('rejection '+fmt(j.rej_kg)+' kg');if(num(j.gsm_kg)>0)r.push('higher GSM '+fmt(j.gsm_kg)+' kg');
  const bad=(j.mills||[]).filter(m=>m.pw!=null&&num(m.pw)>8).map(m=>mshort(m.s));if(bad.length)r.push('high loss on '+bad.join(', ')+' reels');if(num(j.full0))r.push(fmt(j.full0)+' reels booked fully (balance 0)');return r.join('; ');}
 if(s==='CHECK DATA'){const c=chk(j);return c.why+'. Fix: '+c.fix;}
 if(s==='MERGED')return 'Same reels ran with '+j.main+'; its paper and waste are counted there';if(s==='NO ERP PAPER')return 'Produced but paper not booked in ERP';if(s==='NO BOM')return 'No BOM paper for this item';if(s==='NO PRODUCTION')return 'No production qty';if(s==='NOT RUN')return 'Not run';return '';}
/* Customer group (Mukesh 15-12): branches like "Shivyaa Autopack Pvt.Ltd (Hosur)" and "Shivyaa Autopack Pvt Ltd ( s)" = one customer */
const cgk=n=>String(n||'?').replace(/\(.*?\)/g,' ').replace(/[.,&]/g,' ').toLowerCase().replace(/\b(pvt|private|ltd|limited|unit-?\w*)\b/g,' ').split(/\s+/).filter(Boolean).slice(0,2).join(' ')||'?';
const cbr=n=>{const m=String(n||'').match(/\(([^)]*)\)\s*$/);return m&&m[1].trim()?m[1].trim():'Main';};
const cnm=n=>String(n||'?').replace(/\(([^)]*)\)\s*$/,'').replace(/\s+/g,' ').trim();
function ownGroups(){const q=S.q.trim().toLowerCase();const js=(S.data?.jobs||[]).filter(j=>(S.sh==='all'||j.shift===S.sh)&&match(j,q));const cu={};
 js.forEach(j=>{const k=cgk(j.customer),c=cu[k]||(cu[k]={name:cnm(j.customer),items:{},br:{},jobs:0,ok:0,att:0,exp:0,act:0});const b=cbr(j.customer);c.br[b]=(c.br[b]||0)+1;if(cnm(j.customer).length<c.name.length)c.name=cnm(j.customer);const it=j.model||j.item||'?',g=c.items[it]||(c.items[it]={name:it,jobs:[]});g.jobs.push(j);
  c.jobs++;if(isOk(j))c.ok++;else c.att++;if(CNT.includes(j.status)){c.exp+=num(j.exp_kg);c.act+=num(j.act_kg);}});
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
 const row=(j,hl)=>`<tr class="pl-row${hl&&['HIGH WASTE','CHECK DATA'].includes(j.status)?' r-bad':hl?' r-att':''}" data-plwo="${esc(j.wo)}"><td>${esc(dmy(j.d))}<small>${esc(j.shift||'')} ${esc(j.start_time||'')}</small></td><td><b>${esc(j.wo)}</b>${j.merged?`<small class="pl-mg">+ merged ${esc(j.merged.join(', '))}</small>`:''}${shTag(j)}${j.main?`<small>paper on ${esc(j.main)}</small>`:''}</td><td class="n">${j.plan==null?'—':fmt(j.plan)}</td><td class="n">${fmt(j.prod)}${bxTxt(j)?`<small class="pl-fix">${esc(bxTxt(j))}</small>`:''}</td><td class="n">${j.exp_kg==null?'—':fmt(j.exp_kg)}</td><td class="n">${j.act_kg==null?'—':fmt(j.act_kg)}</td><td class="n ${vcls(j.var_kg)}">${j.var_kg==null?'—':sgn(j.var_kg)}<small>${j.var_pct==null?'':(num(j.var_pct)>0?'+':'')+j.var_pct+'%'}</small></td><td><small>${esc(gsmTxt(j))}</small></td><td><small>${esc(millTxt(j))||'—'}</small></td><td>${stTag(j.status)}${hl?`<small>${esc(why(j))}</small>`:''}</td></tr>${S.open===j.wo?`<tr class="pl-drow"><td colspan="10">${detailHtml(j.wo)}</td></tr>`:''}`;
 const th='<thead><tr><th>Production date</th><th>Work order</th><th class="n">Plan qty</th><th class="n">Boxes made</th><th class="n">Planned kg</th><th class="n">Actual kg</th><th class="n">Waste kg</th><th>GSM used</th><th>Mill (process waste %)</th><th>Status / reason</th></tr></thead>';
 const sec=(att)=>cs.map(c=>{const its=c.items.map(i=>({...i,js:i.jobs.filter(j=>att!==isOk(j))})).filter(i=>i.js.length);if(!its.length)return '';
   return `<div class="pl-cust"><h3>${esc(c.name)} <small>${Object.keys(c.br).length>1?'Branches: '+esc(Object.entries(c.br).map(([b,n])=>b+' '+n).join(', '))+' · ':''}${fmt(c.jobs)} job cards · ${fmt(c.ok)} OK · ${fmt(c.att)} need attention · waste ${c.exp?pct(c.act-c.exp,c.exp):'—'}</small></h3>
   ${its.map(i=>`<div class="pl-item"><b>${esc(i.name)}</b>${itemNote(i)?`<div class="pl-inote">${itemNote(i)}</div>`:''}<div class="pl-wrap"><table class="pl-t">${th}<tbody>${i.js.map(j=>row(j,att)).join('')}</tbody></table></div></div>`).join('')}</div>`;}).join('');
 const sumr=cs.map(c=>`<tr><td><b>${esc(c.name)}</b>${Object.keys(c.br).length>1?`<small>${esc(Object.keys(c.br).join(' + '))}</small>`:''}</td><td class="n">${fmt(c.jobs)}</td><td class="n pl-green">${fmt(c.ok)}</td><td class="n ${c.att?'pl-red':''}">${fmt(c.att)}</td><td class="n">${ton(c.exp)}</td><td class="n">${ton(c.act)}</td><td class="n ${wcls(c.act-c.exp,c.exp)}"><b>${c.exp?pct(c.act-c.exp,c.exp):'—'}</b></td></tr>`).join('');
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
 ${rows.map(r=>{const w=num(r.act_kg)-num(r.exp_kg);const isT=r.shift==='Total',op=S.sh===r.shift;return `<tr class="${isT?'r-tot':'pl-row'}${op?' on':''}"${isT?'':` data-plsh="${esc(r.shift)}" title="Tap to show only this shift's job cards"`}><td><b>${esc(r.shift==='?'?'Time missing':r.shift)}</b></td><td class="n">${fmt(r.wos)}<small>${fmt(r.ok_wos)} counted</small></td><td class="n">${fmt(r.boxes)}</td><td class="n">${ton(r.exp_kg)}</td><td class="n">${ton(r.act_kg)}</td><td class="n ${vcls(w)}"><b>${w>0?'+':''}${ton(w)}</b></td><td class="n ${wcls(w,r.exp_kg)}"><b>${pct(w,r.exp_kg)}</b></td><td class="n"><small>${fmt(r.check)} check data · ${fmt(r.noerp)} no ERP paper${num(r.merged)?' · '+fmt(r.merged)+' merged':''}<br>all jobs actual ${ton(r.act_all)} t</small></td></tr>`;}).join('')}
 </tbody></table></div>
 <p class="pl-note"><b>Tap Day or Night</b> to show only that shift's job cards below (tap again for both). Day shift 07:50 AM – 6:30 PM, Night shift 6:30 PM – 5:30 AM (night after 12 midnight counts in the previous production date). Planned / Actual / Waste use only counted job cards (BOM + production + ERP paper, no data problem). Waste = Actual − Planned.</p>`;}


/* Easy view (Mukesh 26-12): one row per job, merged jobs in one row, plain reason + team, Hindi/English */
const LK='paper.owner.language';function lang(){try{return localStorage.getItem(LK)==='en'?'en':'hi'}catch{return 'hi'}}
const T=(hi,en)=>lang()==='en'?en:hi;
function easyWhy(j){const full=num(j.full0),rej=num(j.rej_kg),g=num(j.gsm_kg),pr=num(j.proc_kg),v=num(j.var_kg);const W=(a,b,c,d)=>[T(a,b),T(c,d)];
 if(j.status==='NO ERP PAPER')return W('ERP में paper (reel) entry नहीं हुई','No reel consumption entered in ERP','Store','Store');
 if(j.status==='NO BOM')return W('ERP में इस item का BOM नहीं है','Item has no BOM in ERP','Planning','Planning');
 if(j.status==='NO PRODUCTION'||j.status==='NOT RUN')return W('Production qty नहीं है','No production quantity','Production','Production');
 if(j.status==='CHECK DATA'){if(v>0)return full?W(full+' reel पूरी खपत में लिखी (balance 0)। बची reel store में वापस नहीं लिखी','Wrote '+full+' reel(s) as fully used (balance 0); leftover reel not returned','Store — बची reel वापस लिखें','Store — return leftover reel'):W('लगना था उससे बहुत ज़्यादा paper दर्ज है। शायद दूसरे job की reel भी इसी पर लिखी है','Far more paper than needed; another job\'s reel may be booked here','Store / job जोड़ें','Store / link job');
  return W('पूरा paper दर्ज नहीं। कुछ reel दूसरे job पर लिखी गई है','Not all paper booked; some reels booked on another job','🔗 job जोड़ें','🔗 Link job');}
 if(v<=0||j.status==='GOOD')return g<-5?W('ठीक। पतले GSM से paper बचा','OK. Lighter GSM saved paper','—','—'):W('ठीक','OK','—','—');
 const top=Math.max(rej,g,pr);
 if(top===rej&&rej>0)return W('Rejection ज़्यादा: '+fmt(j.rej)+' box खराब','High rejection: '+fmt(j.rej)+' boxes rejected','Production','Production');
 if(top===g&&g>0)return W('BOM से भारी GSM का paper लगा','Heavier GSM used than BOM','Planning / Store','Planning / Store');
 if(full)return W('Setup / trim waste ज़्यादा, और '+full+' reel पूरी लिखी (बची reel वापस लिखें?)','High setup/trim waste; '+full+' reel(s) booked full (return leftover?)','Boardline + Store','Boardline + Store');
 return W('Machine पर setup / trim waste ज़्यादा','High setup / trim waste on machine','Boardline operator','Boardline operator');}
function easyRes(j){const p=num(j.var_pct);
 if(j.status==='NO ERP PAPER'||j.status==='NO BOM'||j.status==='NO PRODUCTION'||j.status==='NOT RUN')return ['⚪ '+T('entry बाकी','entry pending'),'e-grey'];
 if(j.status==='CHECK DATA')return ['⚠️ '+T('entry जाँचें','check entry'),'e-chk'];
 if(j.status==='HIGH WASTE')return ['🔴 '+T('ज़्यादा','high')+' (+'+p+'%)','e-red'];
 if(j.status==='WATCH')return ['🟠 '+T('थोड़ा ज़्यादा','slightly high')+' (+'+p+'%)','e-org'];
 return ['🟢 '+T('ठीक','OK')+(j.var_pct==null?'':' ('+(p>0?'+':'')+p+'%)'),'e-grn'];}
function easyHtml(){const d=S.data,s=d.summary||{},v=num(s.act_kg)-num(s.exp_kg);const q=S.q.trim().toLowerCase();
 const js=(d.jobs||[]).filter(j=>j.status!=='MERGED'&&(S.sh==='all'||j.shift===S.sh)&&match(j,q));
 const ord={'CHECK DATA':0,'HIGH WASTE':1,'WATCH':2,'NO ERP PAPER':3,'NO BOM':4,'GOOD':5};js.sort((a,b)=>(ord[a.status]??6)-(ord[b.status]??6)||num(b.var_kg)-num(a.var_kg));
 const pend=(d.jobs||[]).filter(j=>['NO ERP PAPER','NO BOM'].includes(j.status)).length;
 const lb=`<div class="e-lang">${T('भाषा','Language')}: <button type="button" data-pllang="hi" class="${lang()==='hi'?'on':''}">Hindi</button><button type="button" data-pllang="en" class="${lang()==='en'?'on':''}">English</button></div>`;
 const tiles=`<div class="e-tiles"><div><small>${T('लगना था (BOM)','Should use (BOM)')}</small><b>${ton(s.exp_kg)} t</b></div><div><small>${T('लगा (ERP)','Used (ERP)')}</small><b>${ton(s.act_kg)} t</b></div><div class="${v>0?'e-red':'e-grn'}"><small>${v>0?T('ज़्यादा लगा','Extra used'):T('बचा','Saved')}</small><b>${v>0?'+':''}${ton(v)} t <span>(${pct(v,s.exp_kg)})</span></b></div></div>
 <p class="e-note">${T('सिर्फ उन jobs का जोड़ जिनका BOM और ERP paper दोनों हैं','Only jobs that have both BOM and ERP paper are added')} (${fmt(s.ok_wos)} / ${fmt(s.wos)} job).${pend?' <b class="e-redt">'+pend+' '+T('job की entry बाकी है, ये जोड़ में नहीं हैं','jobs have pending entries and are not added')+'.</b>':''}</p>`;
 const row=j=>{const [why,team]=easyWhy(j),[res,cls]=easyRes(j),kids=(j.merged||[]).map(sw),sh=[...(j.sh_from||[])].map(sw);
  return `<tr class="pl-row ${cls}${S.open===j.wo?' on':''}" data-plwo="${esc(j.wo)}"><td><b>${esc(sw(j.wo))}</b>${kids.length?` <b class="pl-mg">+ ${esc(kids.join(' + '))} 🔗</b>`:''}<small>${esc(j.shift||'')} ${esc(j.start_time||'')}</small></td>
  <td>${esc(String(j.customer||'').slice(0,30))}<small>${esc(j.model||j.item||'')}</small></td>
  <td class="n">${j.exp_kg==null?'—':fmt(j.exp_kg)} → <b>${j.act_kg==null?'—':fmt(j.act_kg)}</b> kg${j.var_kg==null?'':`<small class="${vcls(j.var_kg)}">${sgn(j.var_kg)} kg</small>`}</td>
  <td><span class="e-badge ${cls}">${esc(res)}</span></td>
  <td>${esc(why)}${kids.length?`<small class="pl-mg">${esc(T(kids.join(', ')+' इसी reel पर चले, paper यहीं दर्ज है',kids.join(', ')+' ran on the same reels; paper booked here'))}</small>`:''}${sh.length?`<small class="pl-mg">${esc(T(sh.join(', ')+' की कुछ ply भी इसी reel पर',sh.join(', ')+': some plies also on these reels'))}</small>`:''}</td>
  <td><b>${esc(team)}</b></td>
  <td><button type="button" class="pl-btn e-link">🔗 ${T('जोड़ें / देखें','Link / detail')}</button></td></tr>${S.open===j.wo?`<tr class="pl-drow"><td colspan="7">${detailHtml(j.wo)}</td></tr>`:''}`;};
 return lb+tiles+`<div class="pl-wrap"><table class="pl-t e-t"><thead><tr><th>Job</th><th>${T('Customer / Item','Customer / Item')}</th><th class="n">${T('लगना था → लगा','Should → Used')}</th><th>${T('नतीजा','Result')}</th><th>${T('वजह','Reason')}</th><th>${T('ज़िम्मेदार','Team')}</th><th></th></tr></thead><tbody>${js.map(row).join('')||`<tr><td colspan="7" class="pl-empty">${T('कोई job नहीं','No jobs')}</td></tr>`}</tbody></table></div>
 <p class="e-note">${T('Job पर tap करें → ऊपर "Job merge" box में दूसरा job चुनें, नाम + PIN डालें, Save करें। Report अपने आप दोबारा बनेगी।','Tap a job → in the "Job merge" box choose the other job, enter name + PIN, Save. The report refreshes by itself.')}</p>`;}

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
 const tabs=`<div class="pl-tabs">${[['easy','आसान रिपोर्ट / Easy'],['sum','Owner summary'],['own','Owner report'],['jobs','Job cards'],['gsm','Same vs other GSM'],['mill','Mill wise']].map(([k,l])=>`<button type="button" data-plt="${k}" class="${S.tab===k?'on':''}">${l}</button>`).join('')}</div>`;
 const bar=`<div class="pl-bar"><label>Production date from<input type="date" id="plFrom" value="${esc(S.from)}"></label><label>to<input type="date" id="plTo" value="${esc(S.to)}"></label><button type="button" id="plLoad" class="pl-btn">${S.busy?'…':'⟳ Load'}</button><button type="button" id="plXls" class="pl-btn">⬇ Excel</button><button type="button" id="plPdf" class="pl-btn">⬇ PDF</button><label>Daily A4 PDF — production date<input type="date" id="plDay" value="${esc(S.day)}"></label><button type="button" id="plDayPdf" class="pl-btn pl-main">⬇ Daily A4 PDF</button>${S.tab==='jobs'||S.tab==='own'||S.tab==='easy'?`<label>Shift<select id="plSh">${['all','Day','Night'].map(v=>`<option value="${v}"${S.sh===v?' selected':''}>${v==='all'?'Both shifts':v}</option>`).join('')}</select></label><input id="plQ" class="pl-q" placeholder="Search WO, customer, item…" value="${esc(S.q)}">`:''}</div>`;
 let body='';
 if(S.tab==='easy'){body=easyHtml();
 }else if(S.tab==='jobs'){const js=jobsList();
  body=`<p class="pl-note">Expected = ERP BOM paper (kg per box, all plies) × corrugation Production Qty. Actual = ERP reel-wise paper consumption of that job card. <b>Rejection</b> = BOM kg × corrugation Rej Qty. <b>GSM change</b> = extra/less paper because a different GSM than BOM was used. <b>Process waste</b> = the rest (setup, splice, trim, bit reel not returned). <b>Date</b> = Production Date of the corrugation entry; every corrugation production entry is listed. <b>No paper in ERP</b> = produced but no reel consumption saved in ERP yet. <b>Merged run</b> = same reels ran with another job and ERP booked all paper on that main job (from the reel app merge, or same customer ±1 day with extra paper); the main job shows "+ merged" and its planned paper includes them. <b>Check data</b> = actual is more than 1.5× or less than 0.85× of expected — usually full reels booked with balance 0, or one reel booked on another job. Tap a job card for ply and reel detail.</p>
  <div class="pl-wrap"><table class="pl-t"><thead><tr><th>Production date</th><th>Work order</th><th>Customer</th><th>Item</th><th class="n">Plan qty</th><th class="n">Boxes made</th><th class="n">Plan kg<br><small>(plan qty)</small></th><th class="n">Planned kg<br><small>(boxes made)</small></th><th class="n">Actual kg</th><th class="n">Waste kg</th><th class="n">Rejection</th><th class="n">GSM change</th><th class="n">Process waste</th><th>GSM used</th><th>Status</th></tr></thead><tbody>
  ${js.map(j=>`<tr class="pl-row${S.open===j.wo?' on':''}" data-plwo="${esc(j.wo)}"><td>${esc(dmy(j.d))}<small>${esc(j.shift||'')} ${esc(j.start_time||'')}</small></td><td><b>${esc(j.wo)}</b><small>${j.main?'paper booked on '+esc(j.main):fmt(j.reels)+' reels'+(num(j.full0)?' · '+fmt(j.full0)+' full':'')}</small>${j.merged?`<small class="pl-mg">+ merged ${esc(j.merged.join(', '))}</small>`:''}${shTag(j)}</td><td>${esc(j.customer)}</td><td>${esc(j.model||j.item)}<small>${esc(j.model&&j.item?j.item:'')}</small></td><td class="n">${j.plan==null?'—':fmt(j.plan)}</td><td class="n">${fmt(j.prod)}<small>rej ${fmt(j.rej)}</small>${bxTxt(j)?`<small class="pl-fix">${esc(bxTxt(j))}</small>`:''}</td><td class="n">${j.plan_kg==null?'—':fmt(j.plan_kg)}</td>
   <td class="n">${j.exp_kg==null?'—':fmt(j.exp_kg)}</td><td class="n">${j.act_kg==null?'—':fmt(j.act_kg)}</td><td class="n ${vcls(j.var_kg)}">${j.var_kg==null?'—':sgn(j.var_kg)}<small>${j.var_pct==null?'':(num(j.var_pct)>0?'+':'')+j.var_pct+'%'}</small></td>
   <td class="n">${j.rej_kg==null?'—':fmt(j.rej_kg)}</td><td class="n">${j.gsm_kg==null||!num(j.gsm_kg)?'—':sgn(j.gsm_kg)}</td><td class="n ${vcls(j.proc_kg)}">${j.proc_kg==null?'—':sgn(j.proc_kg)}</td>
   <td><small>${esc((j.gsm_change||'Same as BOM').split(', ').map(x=>GT[x]||x).join(', '))}</small></td><td>${stTag(j.status)}${j.status==='CHECK DATA'?`<small class="pl-fix">${esc(chk(j).why)}. <b>Fix:</b> ${esc(chk(j).fix)}</small>`:''}</td></tr>${S.open===j.wo?`<tr class="pl-drow"><td colspan="15">${detailHtml(j.wo)}</td></tr>`:''}`).join('')||'<tr><td colspan="15" class="pl-empty">No job cards for this filter.</td></tr>'}
  </tbody></table></div>`;
 }else if(S.tab==='sum'){body=sumHtml();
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
 return S.tab==='easy'?head+tabs+bar+body:head+kpi+shiftHtml(d)+tabs+bar+body;}

function tableData(){const d=S.data;if(!d)return null;
 if(S.tab==='own'){const rows=[],flag=[];ownGroups().forEach(c=>c.items.forEach(i=>i.jobs.slice().sort((a,b)=>isOk(a)-isOk(b)).forEach(j=>{const ok=isOk(j);
   rows.push([ok?'OK':'Needs attention',c.name,i.name,dmy(j.d),j.shift||'',j.wo,j.plan==null?'':fmt(j.plan),fmt(j.prod),j.exp_kg==null?'':fmt(j.exp_kg),j.act_kg==null?'':fmt(j.act_kg),j.var_kg==null?'':sgn(j.var_kg),j.var_pct??'',gsmTxt(j),millTxt(j),(ST[j.status]||[j.status])[0],ok?'':why(j),itemNote(i).replace(/<[^>]+>/g,'')]);flag.push(ok?'':'red');})));
  return {title:'Owner report',head:['Section','Customer','Item','Production date','Shift','WO','Plan qty','Boxes made','Planned kg','Actual kg','Waste kg','Waste %','GSM used','Mill (process waste %)','Status','Reason','Item: GSM / best mill'],rows,flag};}
 if(S.tab==='jobs'){const js=jobsList();return {title:'Job cards',head:['Date','Shift','Start','WO','Customer','Item','Plan qty','Boxes made','Rej qty','Plan kg (plan qty)','Planned kg (boxes made)','Actual kg','Waste kg','Waste %','Rejection kg','GSM change kg','Process waste kg','GSM used','Reels','Full-balance-0 reels','Status'],
  rows:js.map(j=>[dmy(j.d),j.shift||'',j.start_time||'',j.wo+(j.merged?' (+'+j.merged.join(', ')+')':'')+(j.main?' (on '+j.main+')':'')+(shTxt(j)?' ['+shTxt(j)+']':''),j.customer,j.model||j.item,j.plan==null?'':fmt(j.plan),fmt(j.prod),fmt(j.rej),j.plan_kg==null?'':fmt(j.plan_kg),j.exp_kg==null?'':fmt(j.exp_kg),j.act_kg==null?'':fmt(j.act_kg),j.var_kg==null?'':fmt(j.var_kg),j.var_pct??'',j.rej_kg==null?'':fmt(j.rej_kg),j.gsm_kg==null?'':fmt(j.gsm_kg),j.proc_kg==null?'':fmt(j.proc_kg),(j.gsm_change||'Same as BOM'),fmt(j.reels),fmt(j.full0),(ST[j.status]||[j.status])[0]]),flag:js.map(j=>['HIGH WASTE','CHECK DATA'].includes(j.status)?'red':'')};}
 if(S.tab==='gsm')return {title:'Same vs other GSM',head:['GSM used','Job cards','Plies','Expected kg','Actual kg','Total extra kg','Extra %','GSM change kg','Rejection kg','Process waste kg','Process waste %'],
  rows:(d.gsm||[]).map(r=>[GT[r.tag]||r.tag,fmt(r.wos),fmt(r.plies),fmt(r.exp_kg),fmt(r.act_kg),fmt(r.act_kg-r.exp_kg),r.var_pct,fmt(r.gsm_kg),fmt(r.rej_kg),fmt(r.proc_kg),r.proc_pct]),flag:(d.gsm||[]).map(()=>'')};
 return {title:'Mill wise',head:['Mill / supplier','Job cards','Plies','Plies only this mill','Reels','Paper used kg','Process waste kg','Process waste %','Median %','Variation +/-%','Best %','Worst %'],
  rows:(d.mills||[]).map(r=>[r.supplier,fmt(r.wos),fmt(r.plies),fmt(r.plies_only),fmt(r.reels),fmt(r.kg),fmt(r.proc_kg),r.proc_pct,r.median??'',r.spread??'',r.best??'',r.worst??'']),flag:(d.mills||[]).map(r=>num(r.plies)<10?'grey':'')};}

function xls(){const tb=S.tab;if(tb==='sum')S.tab='own';const t=tableData();S.tab=tb;if(!t)return;
 const body='<tr>'+t.head.map(h=>`<th>${esc(h)}</th>`).join('')+'</tr>'+t.rows.map((r,i)=>`<tr${t.flag[i]==='red'?' style="color:#c00;font-weight:bold"':''}>${r.map(c=>`<td>${esc(c)}</td>`).join('')}</tr>`).join('');
 const blob=new Blob(['﻿<html><head><meta charset="utf-8"></head><body><table border="1">'+body+'</table></body></html>'],{type:'application/vnd.ms-excel'});
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='Paper_PL_'+t.title.replace(/\W+/g,'_')+'_'+S.from+'_to_'+S.to+'.xls';document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},500);}

const asc=v=>String(v??'').replace(/[≤]/g,'<=').replace(/[–—]/g,'-').replace(/[^\x00-\x7F]/g,'');
const loadJs=src=>new Promise((res,rej)=>{if(document.querySelector('script[src="'+src+'"]'))return res();const s=document.createElement('script');s.src=src;s.onload=()=>res();s.onerror=()=>rej(Error('PDF library could not load. Check internet and try again.'));document.head.appendChild(s);});
async function pdf(btn){if(S.tab==='sum')return sumPdf(btn);const t=tableData();if(!t)return;if(btn){btn.disabled=true;btn.textContent='…';}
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
/* Owner summary (Mukesh 15-12): one page, plain words — is paper waste OK, Day vs Night, where it goes, who/what to look at. */
const CNTS=['GOOD','WATCH','HIGH WASTE'];
function sumData(){const d=S.data;if(!d)return null;const s=d.summary||{},jobs=d.jobs||[],cj=jobs.filter(j=>CNTS.includes(j.status));
 const exp=num(s.exp_kg),act=num(s.act_kg),w=act-exp,wp=exp?100*w/exp:0;
 const verdict=wp<=3?['GOOD','Paper use is under control']:wp<=6?['WATCH','Paper waste is a little high']:['HIGH','Paper waste is too high'];
 const sh={};(d.shifts||[]).forEach(r=>{const k=r.shift==='?'?'Time missing':r.shift,x=sh[k]||(sh[k]={shift:k,jobs:0,exp:0,act:0,boxes:0});x.jobs+=num(r.ok_wos);x.exp+=num(r.exp_kg);x.act+=num(r.act_kg);x.boxes+=num(r.boxes);});
 const shifts=['Day','Night'].filter(k=>sh[k]).map(k=>({...sh[k],wp:sh[k].exp?100*(sh[k].act-sh[k].exp)/sh[k].exp:null}));
 const dy={};(d.shifts||[]).forEach(r=>{const x=dy[r.d]||(dy[r.d]={d:r.d,exp:0,act:0});x.exp+=num(r.exp_kg);x.act+=num(r.act_kg);});
 const days=Object.values(dy).sort((a,b)=>a.d<b.d?-1:1).map(x=>({...x,wp:x.exp?100*(x.act-x.exp)/x.exp:null}));
 const cu={};cj.forEach(j=>{const k=cgk(j.customer),x=cu[k]||(cu[k]={name:cnm(j.customer),jobs:0,exp:0,act:0});x.jobs++;x.exp+=num(j.exp_kg);x.act+=num(j.act_kg);if(cnm(j.customer).length<x.name.length)x.name=cnm(j.customer);});
 const custs=Object.values(cu).map(x=>({...x,w:x.act-x.exp,wp:x.exp?100*(x.act-x.exp)/x.exp:0})).filter(x=>x.w>0).sort((a,b)=>b.w-a.w).slice(0,5);
 const topJobs=cj.filter(j=>num(j.var_kg)>0).sort((a,b)=>num(b.var_kg)-num(a.var_kg)).slice(0,5);
 const mills=(d.mills||[]).filter(m=>num(m.plies)>=10&&m.supplier!=='Unknown').sort((a,b)=>num(a.proc_pct)-num(b.proc_pct));
 const g={};(d.gsm||[]).forEach(r=>g[r.tag]=r);
 const notChecked={nobom:num(s.nobom),check:num(s.check),noerp:num(s.noerp),merged:num(s.merged)};
 return {s,exp,act,w,wp,verdict,shifts,days,custs,topJobs,mills,g,notChecked,counted:cj.length,total:jobs.length};}
function sumLines(x){const L=[];const t=v=>(num(v)/1000).toFixed(1)+' t';
 L.push(`${x.counted} job cards checked: planned ${t(x.exp)}, actually used ${t(x.act)} — ${x.w>=0?'extra':'saved'} ${t(Math.abs(x.w))} (${x.wp.toFixed(1)}%).`);
 const ex=Math.max(x.w,0);if(ex>0){const r=num(x.s.rej_kg),gk=num(x.s.gsm_kg),pr=num(x.s.proc_kg);L.push(`Where the extra went: running/setup waste ${t(pr)}, rejected boxes ${t(r)}${Math.abs(gk)>=100?', '+(gk>0?'heavier':'lighter')+' GSM used '+t(Math.abs(gk)):''}.`);}
 const D=x.shifts.find(s=>s.shift==='Day'),N=x.shifts.find(s=>s.shift==='Night');
 if(D&&N&&D.wp!=null&&N.wp!=null)L.push(Math.abs(D.wp-N.wp)<1?`Day and Night shift are about the same (${D.wp.toFixed(1)}% vs ${N.wp.toFixed(1)}%).`:`${D.wp>N.wp?'Day':'Night'} shift wastes more: Day ${D.wp.toFixed(1)}%, Night ${N.wp.toFixed(1)}%.`);
 if(x.mills.length>1){const b=x.mills[0],w=x.mills[x.mills.length-1];L.push(`Best paper on the machine: ${mshort(b.supplier)} (${b.proc_pct}% loss). Most loss: ${mshort(w.supplier)} (${w.proc_pct}%).`);}
 const sg=x.g['SAME GSM'],hg=x.g['HIGHER GSM'],lg=x.g['LOWER GSM'];
 if(sg&&(hg||lg)){const o=[hg?`higher GSM ${hg.proc_pct}%`:'',lg?`lower GSM ${lg.proc_pct}%`:''].filter(Boolean).join(', ');L.push(`Running loss with BOM GSM ${sg.proc_pct}% vs ${o}.`+(hg&&num(hg.proc_pct)>num(sg.proc_pct)+1?' Changing to higher GSM costs extra paper.':''));}
 return L;}
function sumActions(x){const A=[];if(x.topJobs[0])A.push(`Ask about job ${x.topJobs[0].wo.replace(/^\d+\/\d+\//,'')} (${cnm(x.topJobs[0].customer)}): ${fmt(x.topJobs[0].var_kg)} kg extra.`);
 if(x.custs[0])A.push(`Most extra paper for customer ${x.custs[0].name}: ${(x.custs[0].w/1000).toFixed(1)} t (${x.custs[0].wp.toFixed(1)}%).`);
 if(x.notChecked.check)A.push(`${x.notChecked.check} job cards have wrong reel booking (paper far from BOM) — store/ERP to correct.`);
 if(x.notChecked.noerp)A.push(`${x.notChecked.noerp} job cards produced but no paper booked in ERP.`);
 if(x.notChecked.nobom)A.push(`${x.notChecked.nobom} job cards have no BOM paper in the system, so they cannot be checked.`);return A;}
const VC={GOOD:'#1b5e20',WATCH:'#e65100',HIGH:'#b71c1c'};
function sumHtml(){const x=sumData();if(!x)return '';const mx=Math.max(8,...x.days.map(d=>Math.abs(num(d.wp))));
 const bar=v=>v==null?'':`<span class="sb ${v>6?'b-h':v>3?'b-w':'b-g'}" style="width:${Math.min(100,Math.abs(v)/mx*100)}%"></span>`;
 return `<div class="pl-sum"><div class="pl-verd" style="border-color:${VC[x.verdict[0]]}"><b style="color:${VC[x.verdict[0]]}">${x.verdict[1]}</b><span>Waste ${x.wp.toFixed(1)}% · ${(x.w/1000).toFixed(1)} t extra paper · ${esc(dmy(S.from))}${S.from!==S.to?' to '+esc(dmy(S.to)):''}</span><small>Target: up to 3% = good, 3–6% = watch, above 6% = too high</small></div>
 <ul class="pl-lines">${sumLines(x).map(l=>`<li>${esc(l)}</li>`).join('')}</ul>
 <div class="pl-sgrid">
 <div><h4>Day vs Night</h4><table class="pl-t"><thead><tr><th>Shift</th><th class="n">Jobs</th><th class="n">Planned t</th><th class="n">Used t</th><th class="n">Waste %</th></tr></thead><tbody>${x.shifts.map(s=>`<tr><td><b>${s.shift}</b></td><td class="n">${s.jobs}</td><td class="n">${ton(s.exp)}</td><td class="n">${ton(s.act)}</td><td class="n ${s.wp>6?'pl-red':s.wp<=3?'pl-green':''}"><b>${s.wp==null?'—':s.wp.toFixed(1)+'%'}</b></td></tr>`).join('')}</tbody></table></div>
 <div><h4>Waste % day by day</h4><table class="pl-t pl-trend"><tbody>${x.days.map(d=>`<tr><td>${esc(dmy(d.d).slice(0,5))}</td><td class="n"><b>${d.wp==null?'—':d.wp.toFixed(1)+'%'}</b></td><td class="tb">${bar(d.wp)}</td></tr>`).join('')}</tbody></table></div>
 <div><h4>Customers with most extra paper</h4><table class="pl-t"><thead><tr><th>Customer</th><th class="n">Jobs</th><th class="n">Extra t</th><th class="n">Waste %</th></tr></thead><tbody>${x.custs.map(c=>`<tr><td>${esc(c.name)}</td><td class="n">${c.jobs}</td><td class="n">${(c.w/1000).toFixed(2)}</td><td class="n"><b>${c.wp.toFixed(1)}%</b></td></tr>`).join('')||'<tr><td colspan="4">None</td></tr>'}</tbody></table></div>
 <div><h4>Job cards with most extra paper</h4><table class="pl-t"><thead><tr><th>Job</th><th>Customer / item</th><th class="n">Extra kg</th><th class="n">%</th></tr></thead><tbody>${x.topJobs.map(j=>`<tr><td><b>${esc(j.wo.replace(/^\d+\/\d+\//,''))}</b><small>${esc(dmy(j.d))} ${esc(j.shift||'')}</small></td><td>${esc(cnm(j.customer))}<small>${esc(j.model||j.item||'')}</small></td><td class="n">${fmt(j.var_kg)}</td><td class="n"><b>${j.var_pct}%</b></td></tr>`).join('')||'<tr><td colspan="4">None</td></tr>'}</tbody></table></div>
 </div>
 <h4>What to do</h4><ol class="pl-lines">${sumActions(x).map(a=>`<li>${esc(a)}</li>`).join('')}</ol>
 <p class="pl-note">Waste = paper actually used (ERP reels) minus paper needed as per BOM for the boxes made. Only job cards with BOM, production and ERP paper are counted (${x.counted} of ${x.total}). Use the Owner report / Job cards tabs for details. ⬇ PDF gives this page on one A4 sheet.</p></div>`;}
async function sumPdf(btn){const x=sumData();if(!x)return;if(btn){btn.disabled=true;btn.textContent='…';}
 try{if(!(window.jspdf&&window.jspdf.jsPDF))await loadJs('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js');
  if(!(window.jspdf.jsPDF.API&&window.jspdf.jsPDF.API.autoTable))await loadJs('https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js');
  const doc=new window.jspdf.jsPDF({unit:'pt',format:'a4'}),W=doc.internal.pageSize.getWidth(),M=32;
  const T={theme:'grid',alternateRowStyles:{fillColor:[255,255,255]},styles:{textColor:0,lineColor:[0,0,0],lineWidth:0.5,fontSize:8.5,cellPadding:3},headStyles:{fillColor:[30,30,30],textColor:255,fontStyle:'bold'}};
  doc.setFillColor(30,30,30);doc.rect(0,0,W,46,'F');doc.setTextColor(255);doc.setFont('helvetica','bold');doc.setFontSize(15);doc.text('STARISH AUTOPAC - Paper Use Summary (Owner)',M,22);
  doc.setFontSize(9);doc.setFont('helvetica','normal');doc.text(asc('Production date: '+dmy(S.from)+(S.from!==S.to?' to '+dmy(S.to):'')+'   |   Generated '+new Date().toLocaleString('en-IN')),M,37);
  let y=66;doc.setDrawColor(0);doc.setLineWidth(1.5);doc.rect(M,y-14,W-2*M,40);doc.setTextColor(0);doc.setFont('helvetica','bold');doc.setFontSize(14);
  doc.text(asc(x.verdict[1].toUpperCase()+'  -  Waste '+x.wp.toFixed(1)+'%  ('+(x.w/1000).toFixed(1)+' t extra)'),M+8,y+4);
  doc.setFont('helvetica','normal');doc.setFontSize(8);doc.text('Target: up to 3% = good, 3-6% = watch, above 6% = too high',M+8,y+18);y+=40;
  doc.setFontSize(9.5);sumLines(x).forEach(l=>{const t=doc.splitTextToSize(asc('- '+l),W-2*M);doc.text(t,M,y);y+=t.length*12+2;});
  const half=(W-2*M-12)/2;
  doc.autoTable({...T,startY:y+4,margin:{left:M,right:W-M-half},head:[['Shift','Jobs','Planned t','Used t','Waste %']],body:x.shifts.map(s=>[s.shift,s.jobs,ton(s.exp),ton(s.act),s.wp==null?'-':s.wp.toFixed(1)+'%']),columnStyles:{1:{halign:'right'},2:{halign:'right'},3:{halign:'right'},4:{halign:'right',fontStyle:'bold'}}});
  const yL=doc.lastAutoTable.finalY;
  // day trend bars (right)
  const bx=M+half+12;let by=y+4;doc.setFont('helvetica','bold');doc.setFontSize(9);doc.text('Waste % day by day',bx,by+8);by+=14;doc.setFont('helvetica','normal');doc.setFontSize(7.5);
  const mx=Math.max(8,...x.days.map(d=>Math.abs(num(d.wp)))),rowH=Math.min(11,Math.max(6,(170)/Math.max(1,x.days.length)));
  x.days.forEach(d=>{doc.text(dmy(d.d).slice(0,5),bx,by+rowH-2);const v=num(d.wp),bw=(half-80)*Math.min(1,Math.abs(v)/mx);doc.setFillColor(v>6?20:v>3?90:160);if(d.wp!=null)doc.rect(bx+30,by+1,bw,rowH-3,'F');doc.text(d.wp==null?'-':v.toFixed(1)+'%',bx+34+bw,by+rowH-2);by+=rowH;});
  y=Math.max(yL,by)+14;
  doc.setFont('helvetica','bold');doc.setFontSize(10);doc.text('Customers with most extra paper',M,y);
  doc.autoTable({...T,startY:y+5,margin:{left:M,right:M},head:[['Customer','Jobs','Extra t','Waste %']],body:x.custs.map(c=>[asc(c.name),c.jobs,(c.w/1000).toFixed(2),c.wp.toFixed(1)+'%']),columnStyles:{1:{halign:'right'},2:{halign:'right'},3:{halign:'right',fontStyle:'bold'}}});
  y=doc.lastAutoTable.finalY+14;doc.text('Job cards with most extra paper',M,y);
  doc.autoTable({...T,startY:y+5,margin:{left:M,right:M},head:[['Job','Date / shift','Customer','Item','Extra kg','%','Why']],body:x.topJobs.map(j=>[j.wo.replace(/^\d+\/\d+\//,''),dmy(j.d)+' '+(j.shift||''),asc(cnm(j.customer)),asc((j.model||j.item||'').slice(0,40)),fmt(j.var_kg),j.var_pct+'%',asc(why0(j)).slice(0,90)]),columnStyles:{4:{halign:'right'},5:{halign:'right',fontStyle:'bold'},6:{cellWidth:150}},styles:{...T.styles,fontSize:7.5}});
  y=doc.lastAutoTable.finalY+14;if(x.mills.length){doc.setFont('helvetica','bold');doc.setFontSize(10);doc.text('Paper mills (running loss, lower is better)',M,y);
   doc.autoTable({...T,startY:y+5,margin:{left:M,right:M},head:[['Mill','Jobs','Paper used t','Loss %','Ups & downs (+/-%)']],body:x.mills.slice(0,8).map(m=>[asc(mshort(m.supplier)),m.wos,(num(m.kg)/1000).toFixed(1),m.proc_pct+'%',m.spread==null?'-':'+/-'+m.spread]),columnStyles:{1:{halign:'right'},2:{halign:'right'},3:{halign:'right',fontStyle:'bold'},4:{halign:'right'}}});y=doc.lastAutoTable.finalY+14;}
  const H=doc.internal.pageSize.getHeight();if(y>H-110){doc.addPage();y=40;}
  doc.setFont('helvetica','bold');doc.setFontSize(10);doc.text('What to do',M,y);y+=13;doc.setFont('helvetica','normal');doc.setFontSize(9);
  sumActions(x).forEach((a,i)=>{const t=doc.splitTextToSize(asc((i+1)+'. '+a),W-2*M);doc.text(t,M,y);y+=t.length*11+2;});
  doc.setFontSize(7.5);doc.text(doc.splitTextToSize(asc('Waste = paper actually used (ERP reels) minus paper needed as per BOM for the boxes made. Counted: '+x.counted+' of '+x.total+' job cards (others: no BOM, wrong reel booking or no ERP paper).'),W-2*M),M,H-28);
  doc.save('Paper_Owner_Summary_'+S.from+(S.from!==S.to?'_to_'+S.to:'')+'.pdf');}
 catch(e){alert(e.message||e);}finally{if(btn){btn.disabled=false;btn.textContent='⬇ PDF';}}}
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
   body:[[fmt(s.wos)+' ('+fmt(s.ok_wos)+' counted, '+(num(s.merged)?fmt(s.merged)+' merged, ':'')+fmt(s.noerp)+' no ERP paper)',ton(s.exp_kg)+' t',ton(s.act_kg)+' t',(ex>0?'+':'')+ton(ex)+' t ('+pct(ex,s.exp_kg)+')',ton(s.rej_kg)+' t',(num(s.gsm_kg)>0?'+':'')+ton(s.gsm_kg)+' t',ton(s.proc_kg)+' t ('+pct(s.proc_kg,s.exp_kg)+')']],
   didParseCell:c=>{if(c.section==='body'&&c.column.index===3){c.cell.styles.textColor=ex>0?red:grn;c.cell.styles.fontStyle='bold';}}});
  doc.autoTable({startY:doc.lastAutoTable.finalY+8,margin:{left:M,right:M},theme:'grid',alternateRowStyles:{fillColor:[255,255,255]},styles:{textColor:0,lineColor:[0,0,0],lineWidth:0.4,fontSize:8.5,cellPadding:3,halign:'right'},headStyles:{fillColor:[31,78,120],textColor:255,halign:'center'},columnStyles:{0:{halign:'left',fontStyle:'bold'}},
   head:[['Shift','Job cards','Boxes','Planned t (BOM)','Actual t','Waste t','Waste %','Not counted']],
   body:shiftRows(d).map(r=>{const w=num(r.act_kg)-num(r.exp_kg);return [r.shift==='?'?'Time missing':r.shift+(r.shift==='Day'?' (7:50-18:30)':r.shift==='Night'?' (18:30-5:30)':''),fmt(r.wos)+' ('+fmt(r.ok_wos)+' counted)',fmt(r.boxes),ton(r.exp_kg),ton(r.act_kg),(w>0?'+':'')+ton(w),pct(w,r.exp_kg),fmt(r.check)+' check, '+fmt(r.noerp)+' no ERP'];}),
   didParseCell:c=>{if(c.section==='body'&&c.row.raw&&c.row.raw[0]==='Total'){c.cell.styles.fontStyle='bold';c.cell.styles.fillColor=[255,255,255];}if(c.section==='body'&&(c.column.index===5||c.column.index===6)){c.cell.styles.fontStyle='bold';}}});
  doc.setFontSize(7.5);doc.setTextColor(0);
  doc.text(doc.splitTextToSize('All corrugation production entries of this Production Date. No paper in ERP = produced but no reel consumption saved in ERP yet. Expected = ERP BOM kg per box x corrugation Production Qty. Actual = ERP reel-wise consumption. Rejection = BOM kg x Rej Qty. GSM change = paper added (+) / saved (-) by using another GSM than BOM. Process waste = rest (setup, splice, trim, bit reel not returned). Totals use only jobs with BOM + production and no data problem. Check data = actual >1.5x or <0.85x expected (often full reels booked with balance 0).',W-2*M),M,doc.lastAutoTable.finalY+12);
  doc.autoTable({startY:doc.lastAutoTable.finalY+40,margin:{left:M,right:M},alternateRowStyles:{fillColor:[255,255,255]},styles:{textColor:0,lineColor:[0,0,0],lineWidth:0.4,font:'helvetica',fontSize:7.5,cellPadding:2.5,overflow:'linebreak',valign:'top'},headStyles:{fillColor:[38,50,56],textColor:255,fontStyle:'bold'},
   columnStyles:{3:{halign:'right'},4:{halign:'right'},5:{halign:'right'},6:{halign:'right'},7:{halign:'right'},8:{halign:'right'},9:{halign:'right'},10:{halign:'right'}},
   head:[['WO','Shift','Customer / item','Plan qty','Boxes made','BOM kg','Act kg','Waste kg','Rej kg','GSM chg','Process','Status']],
   body:js.map(j=>[j.wo.replace(/^\d+\/\d+\//,''),(j.shift||'')+'\n'+(j.start_time||''),(j.customer||'')+'\n'+(j.model||j.item||'')+(j.merged&&j.merged.length?'\n+ Merged: '+j.merged.map(w=>String(w).replace(/^\d+\/\d+\//,'')).join(', ')+' (their BOM + reels added here)':'')+(shTxt(j)?'\n'+shTxt(j):''),j.plan==null?'-':fmt(j.plan),fmt(j.prod)+(bxTxt(j)?'\n'+bxTxt(j).replace('÷','/').replace('×','x'):''),j.exp_kg==null?'-':fmt(j.exp_kg),j.act_kg==null?'-':fmt(j.act_kg),j.var_kg==null?'-':sgn(j.var_kg)+(j.var_pct==null?'':'\n'+(num(j.var_pct)>0?'+':'')+j.var_pct+'%'),j.rej_kg==null?'-':fmt(j.rej_kg),j.gsm_kg==null||!num(j.gsm_kg)?'-':sgn(j.gsm_kg),j.proc_kg==null?'-':sgn(j.proc_kg),j.status==='MERGED'&&j.main?'Merged in '+(w=>String(w).replace(/^\d+\/\d+\//,''))(j.main)+' (paper booked there)':(ST[j.status]||[j.status])[0]+(j.status==='CHECK DATA'?'\n'+chk(j).sh:'')]),
   didParseCell:c=>{c.cell.text=(c.cell.text||[]).map(asc);if(c.section!=='body')return;const j=js[c.row.index];if(c.column.index===7&&num(j.var_kg)>0){c.cell.styles.textColor=red;c.cell.styles.fontStyle='bold';}if(c.column.index===11){if(j.status==='HIGH WASTE'||j.status==='CHECK DATA'){c.cell.styles.textColor=red;c.cell.styles.fontStyle='bold';}else if(j.status==='GOOD'){c.cell.styles.textColor=grn;c.cell.styles.fontStyle='bold';}}}});
  for(const j of js){const pl=addKids(j.plies_d||[],(j.merged||[]).map(k=>((js.find(x=>x.wo===k)||{}).plies_d)||[]));if(!pl.length)continue;let y=doc.lastAutoTable.finalY+14;if(y>H-110){doc.addPage();y=40;}
   doc.setFont('helvetica','bold');doc.setFontSize(9);doc.setTextColor(31,78,120);doc.text(asc(j.wo+'  '+(j.shift?j.shift+' '+(j.start_time||'')+'  ':'')+(j.customer||'').slice(0,40)+'  |  '+fmt(j.prod)+' boxes  |  '+(j.status==='MERGED'&&j.main?'Merged in '+String(j.main).replace(/^\d+\/\d+\//,'')+' (paper booked there)':(ST[j.status]||[j.status])[0])+(j.merged&&j.merged.length?'  |  + Merged: '+j.merged.map(w=>String(w).replace(/^\d+\/\d+\//,'')).join(', '):'')),M,y);
   doc.setFont('helvetica','normal');doc.setFontSize(7.5);doc.setTextColor(0);doc.text(asc(j.model||j.item||'').slice(0,110),M,y+10);
   doc.autoTable({startY:y+14,margin:{left:M,right:M},theme:'grid',alternateRowStyles:{fillColor:[255,255,255]},styles:{textColor:0,lineColor:[0,0,0],lineWidth:0.4,fontSize:7,cellPadding:2,overflow:'linebreak'},headStyles:{fillColor:[38,50,56],textColor:255},
    columnStyles:{3:{halign:'right'},4:{halign:'right'},5:{halign:'right'},6:{halign:'right'},7:{halign:'right'}},
    head:[['Ply','BOM GSM/BF/Shade','Used (GSM/BF/Shade size)','Exp kg','Act kg','Var kg','GSM chg','Process','Mill']],
    body:pl.map(p=>[p.ply_name||('Ply '+p.ply),p.bgsm?fmt(p.bgsm)+'/'+p.bbf+'/'+String(p.bshade||'').slice(0,3)+' ('+p.bdeckle+')':'-',(p.specs||'-')+(num(p.full0)?'\n'+fmt(p.full0)+' reel full (bal 0)':'')+(plyNote(p)?'\n'+plyNote(p):''),p.exp_kg==null?'-':fmt(p.exp_kg),p.act_kg==null?'-':fmt(p.act_kg),p.var_kg==null?'-':sgn(p.var_kg),p.gsm_kg==null||!num(p.gsm_kg)?'-':sgn(p.gsm_kg),p.exp_kg&&p.act_kg?sgn(p.proc_kg):'-',String(p.sups||'').replace(/Private Limited|Pvt\.? ?Ltd\.?|\(P\)|Limited/gi,'').trim()]).concat(mgRow(j,pl)?[mgRow(j,pl)]:[]),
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

async function load(){if(S.busy){S.again=true;return;}S.busy=true;S.again=false;S.err='';S.data=null;draw();const f=S.from,t=S.to;
 try{const d=await rpc('job_paper_pl',{p_from:f,p_to:t});if(S.from===f&&S.to===t){S.data=d;S.from=d.from;S.to=d.to;S.det={};S.open='';}else S.again=true;}
 catch(e){S.err=e.message;}finally{S.busy=false;draw();if(S.again)load();}}
async function openJob(wo){if(S.open===wo){S.open='';draw();return;}S.open=wo;if(S.det[wo]){draw();return;}S.detBusy=wo;draw();
 try{const d=await rpc('job_paper_pl',{p_wo:wo});const jl=(S.data?.jobs||[]).find(x=>x.wo===wo)||{};if(jl.merged&&jl.merged.length){d.kids=[];for(const k of jl.merged){try{const kd=await rpc('job_paper_pl',{p_wo:k});d.kids.push(((kd.jobs||[])[0]||{}).plies_d||[]);}catch(e){}}}S.det[wo]=d;}catch(e){S.det[wo]={err:e.message};}finally{S.detBusy='';draw();}}

function draw(){const r=S.root;if(!r||!r.isConnected)return;r.innerHTML=html();const $=s=>r.querySelector(s);
 if($('#plLoad'))$('#plLoad').onclick=()=>{S.from=$('#plFrom').value;S.to=$('#plTo').value;load();};
 if($('#plXls'))$('#plXls').onclick=xls;if($('#plDay'))$('#plDay').onchange=e=>{S.day=e.target.value;};if($('#plDayPdf'))$('#plDayPdf').onclick=e=>dailyPdf(e.currentTarget);if($('#plPdf'))$('#plPdf').onclick=e=>pdf(e.currentTarget);
 if($('#plSh'))$('#plSh').onchange=e=>{S.sh=e.target.value;draw();};if($('#plQ'))$('#plQ').oninput=e=>{S.q=e.target.value;const pos=e.target.selectionStart;draw();const s=r.querySelector('#plQ');if(s){s.focus();s.setSelectionRange(pos,pos);}};
 r.querySelectorAll('[data-plt]').forEach(b=>b.onclick=()=>{S.tab=b.dataset.plt;draw();});
 r.querySelectorAll('[data-pllang]').forEach(b=>b.onclick=()=>{try{localStorage.setItem(LK,b.dataset.pllang)}catch{}draw();});
 r.querySelectorAll('[data-plst]').forEach(b=>b.onclick=()=>{S.st=b.dataset.plst;S.tab='jobs';draw();});
 r.querySelectorAll('[data-plsh]').forEach(b=>b.onclick=()=>{S.sh=S.sh===b.dataset.plsh?'all':b.dataset.plsh;if(S.tab!=='own')S.tab='jobs';draw();});
 r.querySelectorAll('[data-plwo]').forEach(b=>b.onclick=()=>openJob(b.dataset.plwo));
 r.querySelectorAll('[data-plmsave]').forEach(b=>b.onclick=()=>saveMerge(b.dataset.plmsave));
 r.querySelectorAll('[data-plsplit]').forEach(b=>b.onclick=()=>openSplit(b.dataset.plswo,b.dataset.plsplit,b.dataset.plsply,b.dataset.plskg));
 r.querySelectorAll('[data-plsr]').forEach(i=>i.oninput=i.onchange=()=>{spRead();const t=r.querySelector('#plSTot');if(t&&S.sp)t.textContent=fmt(S.sp.rows.reduce((a,x)=>a+num(x.kg),0));});
 r.querySelectorAll('[data-plsdel]').forEach(b=>b.onclick=()=>{spRead();S.sp.rows.splice(+b.dataset.plsdel,1);draw();});
 if($('#plSAdd'))$('#plSAdd').onclick=()=>{spRead();const l=S.sp.rows[S.sp.rows.length-1]||{};S.sp.rows.push({wo:'',ply:l.ply||1,kg:''});draw();};
 if($('#plSSave'))$('#plSSave').onclick=()=>saveSplit(false);if($('#plSClr'))$('#plSClr').onclick=()=>saveSplit(true);if($('#plSClose'))$('#plSClose').onclick=()=>{S.sp=null;draw();};
 r.querySelectorAll('[data-plbsave]').forEach(b=>b.onclick=()=>saveBom(b.dataset.plbsave,false));r.querySelectorAll('[data-plbclr]').forEach(b=>b.onclick=()=>saveBom(b.dataset.plbclr,true));
 r.querySelectorAll('[data-plbply]').forEach(i=>i.oninput=()=>{let t=0;r.querySelectorAll('[data-plbply]').forEach(x=>t+=Number(x.value||0));const e=r.querySelector('#plBTot');if(e)e.textContent='Total '+t.toFixed(3)+' kg/box';});}

export function mountPaperPL(el,o){if(!el)return;const parent=el;if(!parent.isConnected)return;
 if(parent._paperSync){parent._paperSync(o||{});return}
 parent.replaceChildren();mountOwner(parent);el=document.createElement('div');parent.append(el);S.root=el;el.classList.add('pl-root');o=o||{};
 if(!document.getElementById('plCss')){const s=document.createElement('style');s.id='plCss';s.textContent=CSS;document.head.appendChild(s);}
 if(!S.to){const t=new Date();S.to=iso(new Date(t.getTime()-864e5));S.from=iso(new Date(t.getTime()-30*864e5));S.day=S.to;S.st='all';}
 /* Follow the portal's top From / To / Shift filter (Mukesh 14-12: 12-12 selected but 30 days shown) */
 let chg=false;if(o.from&&o.to){const f=o.from<=o.to?o.from:o.to,t=o.from<=o.to?o.to:o.from;if(f!==S.from||t!==S.to){S.from=f;S.to=t;S.day=t;chg=true;}}
 if(o.shift){const sh=['Day','Night'].includes(o.shift)?o.shift:'all';if(sh!==S.sh)S.sh=sh;}
 let previousFilters=JSON.stringify([o.from,o.to,o.shift]);
 parent._paperSync=next=>{
 if(!parent.isConnected||S.root!==el)return;
 const key=JSON.stringify([next.from,next.to,next.shift]);if(key===previousFilters)return;
 previousFilters=key;
 const sh=['Day','Night'].includes(next.shift)?next.shift:'all';
 if(next.from&&next.to){
 const [f,t]=[next.from,next.to].sort();
 if(f!==S.from||t!==S.to){S.from=f;S.to=t;S.day=t;S.sh=sh;load();return}
 }
 if(sh!==S.sh){S.sh=sh;draw()}
 };
 draw();if(!S.data||chg)load();}

const CSS=`.e-lang{display:flex;gap:6px;align-items:center;margin:6px 0;font-weight:600}.pl-root .e-lang button{border:1px solid #1f4e78;background:#fff;color:#1f4e78;font-weight:700;border-radius:8px;padding:4px 10px;cursor:pointer}.pl-root .e-lang button.on{background:#1f4e78;color:#fff}.e-tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;margin:8px 0}.e-tiles>div{background:#fff;border-radius:12px;padding:12px 14px;border-top:4px solid #1f4e78}.e-tiles small{display:block;color:#546e7a}.e-tiles b{font-size:26px}.e-tiles b span{font-size:14px}.e-tiles .e-red{border-top-color:#c62828;color:#c62828}.e-tiles .e-grn{border-top-color:#2e7d32;color:#2e7d32}.e-note{font-size:13px;color:#37474f}.e-redt{color:#c62828}.e-badge{display:inline-block;padding:3px 8px;border-radius:8px;font-weight:700;white-space:nowrap}.e-badge.e-red{background:#fdecea;color:#b71c1c}.e-badge.e-org{background:#fff3e0;color:#e65100}.e-badge.e-grn{background:#e8f5e9;color:#1b5e20}.e-badge.e-chk{background:#fff8e1;color:#8d6e00}.e-badge.e-grey{background:#eceff1;color:#455a64}.e-t td{vertical-align:top}.e-t small{display:block}.pl-root .e-link{padding:4px 8px;font-size:12px;white-space:nowrap}.pl-root{max-width:1500px}.pl-mbox{border:2px solid #1f4e78;border-radius:10px;padding:8px 10px;margin:4px 0 10px;background:#fff}.pl-mrow{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0}.pl-mrow select{min-width:280px;max-width:100%}.pl-mrow select,.pl-mrow input{padding:6px;border:1px solid #888;border-radius:6px}.pl-mrow input{width:140px}.pl-bply{display:flex;flex-direction:column;font-size:12px;color:#37474f}.pl-bply input{width:110px}.pl-fix{display:block;max-width:260px;color:#111;margin-top:3px;line-height:1.3}.pl-sbtn{padding:3px 8px;font-size:12px}.pl-btot{align-self:flex-end;font-weight:600;padding:6px}.pl-sum{background:#fff;border-radius:12px;padding:14px 16px;margin-top:8px}.pl-verd{border:3px solid;border-radius:12px;padding:12px 16px;display:flex;flex-direction:column;gap:2px}.pl-verd b{font-size:22px}.pl-verd span{font-size:16px;color:#263238}.pl-lines{font-size:15px;line-height:1.6;color:#111}.pl-sgrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(380px,1fr));gap:14px}.pl-sum h4{margin:10px 0 6px;font-size:15px}.pl-trend td{padding:2px 6px}.pl-trend .tb{width:60%}.sb{display:inline-block;height:10px;border-radius:3px}.b-g{background:#2e7d32}.b-w{background:#ef6c00}.b-h{background:#c62828}.pl-mg{color:#6a1b9a!important;font-weight:600}.pl-merge{background:#f3e5f5;color:#6a1b9a}.pl-sec{margin:18px 0 8px;font-size:18px;padding:8px 12px;border-radius:8px}.pl-sec.bad{background:#fdecea;color:#b71c1c}.pl-sec.ok{background:#e8f5e9;color:#1b5e20}.pl-cust{margin:10px 0 16px}.pl-cust h3{margin:6px 0;font-size:16px}.pl-cust h3 small{font-weight:400;color:#607d8b;font-size:12px;margin-left:6px}.pl-item{margin:6px 0 10px 10px}.pl-inote{font-size:12px;color:#37474f;margin:2px 0 4px}.r-bad td{background:#fff1f0}.r-att td{background:#fffaf0}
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
.pl-red{color:#c0262d!important;font-weight:700}.pl-amber{color:#e65100!important;font-weight:700}.pl-green{color:#2e7d32!important;font-weight:700}.pl-empty{text-align:center;color:#6b7780;padding:20px}
.pl-st{display:inline-block;font-size:11px;font-weight:700;border-radius:8px;padding:2px 8px;white-space:nowrap}.pl-good{background:#e7f6ee;color:#15803d}.pl-watch{background:#fff3e0;color:#c25e00}.pl-high{background:#fdecea;color:#c62828}.pl-check{background:#ede7f6;color:#5e35b1}.pl-grey{background:#eceff1;color:#546e7a}.pl-noerp{background:#e3f2fd;color:#1565c0}
@media(max-width:700px){.pl-top h2{font-size:17px}.pl-bar label{flex:1}.pl-q{flex-basis:100%}}`;

// Owner review: read existing SQL production months independently.
function ownerCalc(d,m,end,rates){
 const norm=v=>{let t=String(v??'').trim(),r=t.match(/^(\d{2})[-/](\d{2})[-/](\d{4})$/);return r?r[3]+'-'+r[2]+'-'+r[1]:t.slice(0,10)};
 const within=j=>/^\d{4}-\d\d-\d\d$/.test(j.d)&&j.d.slice(0,7)===m&&j.d<=end&&+j.d.slice(-2)>0&&+j.d.slice(-2)<=new Date(Date.UTC(+m.slice(0,4),+m.slice(5),0)).getUTCDate();
 const raw=(d.jobs||[]).map(j=>({...j,d:norm(j.d)})),jobs=raw.filter(within),eligible=jobs.filter(j=>CNTS.includes(j.status)),ok=eligible.filter(j=>+j.exp_kg>0&&Number.isFinite(+j.exp_kg)&&j.act_kg!=null&&Number.isFinite(+j.act_kg)&&+j.act_kg>=0);
 const excluded=raw.length-jobs.length+eligible.length-ok.length;
 const ss=(d.shifts||[]).map(j=>({...j,d:norm(j.d)})).filter(within);
 const sum=(arr,k)=>arr.reduce((n,j)=>n+num(j[k]),0);
 const s=excluded?Object.fromEntries(['rej_kg','proc_kg','gsm_kg'].map(k=>[k,sum(ok,k)])):d.summary||{};
 if(raw.length&&!jobs.length&&!ss.length)throw Error('No matching production dates for '+m+' · SQL returned '+raw.length+' rows');
 const days={},customers=new Map(),shifts=new Map();
 let plan=0,used=0,cost=0,target=0,missing=0,first='',last='';
 for(const j of jobs){if(!first||j.d<first)first=j.d;if(j.d>last)last=j.d}
 for(const j of ok){
 const p=+j.exp_kg,u=+j.act_kg,w=u-p;
 if(!(p>0)||j.act_kg==null||!Number.isFinite(u)||u<0)throw Error('Invalid counted weights');
 plan+=p;used+=u;
 j.pricing=gradePrice(j,rates);
 if(!j.pricing.unit)missing++;else{cost+=w*j.pricing.unit;target+=(w-.03*p)*j.pricing.unit}
 days[j.d]=(days[j.d]||0)+w;
 for(const [map,name] of [[customers,j.customer||'Unknown'],[shifts,j.shift||'Unknown']]){
 let row=map.get(name)||{name,n:0,p:0,w:0};row.n++;row.p+=p;row.w+=w;map.set(name,row)}
 }
 const shiftOnly=!ok.length&&ss.length>0&&sum(ss,'exp_kg')>0;
 if(shiftOnly)for(const j of ss){
 const p=num(j.exp_kg),u=num(j.act_kg),w=u-p;plan+=p;used+=u;
 if(!first||j.d<first)first=j.d;if(j.d>last)last=j.d;
 missing+=num(j.ok_wos)||1;
 const name=j.shift||'Unknown',row=shifts.get(name)||{name,n:0,p:0,w:0};row.n+=num(j.ok_wos);row.p+=p;row.w+=w;shifts.set(name,row)
 }
 const count=shiftOnly?sum(ss,'ok_wos'):ok.length,total=shiftOnly?sum(ss,'wos'):jobs.length;
 const extra=used-plan,split=extra-num(s.rej_kg)-num(s.proc_kg)-num(s.gsm_kg);
 return {count,total,excluded,shiftOnly,jobs,ok,s,first,last,plan,used,extra,split,missing,cost,target,customers,shifts,days,
 pct:plan?extra*100/plan:null,top:ok.filter(j=>+j.act_kg>+j.exp_kg).sort((a,b)=>(b.act_kg-b.exp_kg)-(a.act_kg-a.exp_kg)).slice(0,8),
 mismatch:!!excluded||!!shiftOnly||Math.abs(plan-num(s.exp_kg))>Math.max(1,ok.length*.51)||Math.abs(used-num(s.act_kg))>Math.max(1,ok.length*.51)};
}
async function ownerMonth(m,end,active,progress){
 if(!active())throw Error('Paused');
 const start=m+'-01';
 progress(start+' – '+end);
 try{
 let d=await rpc1('job_paper_pl',{p_from:start,p_to:end});
 if(typeof d==='string')d=JSON.parse(d);
 if(!d||(!('jobs' in d)&&!('shifts' in d)))throw Error(d?.error||'Missing SQL results');
 if(!Array.isArray(d.jobs??[]))throw Error('Invalid job list');
 if((d.from&&d.from!==start)||(d.to&&d.to!==end))throw Error('SQL returned a different production period');
 d.jobs=d.jobs||[];return d
 }catch(e){
 if(!/timeout|canceling statement|50[234]|server busy/i.test(e.message))throw e;
 ownerMonth.pauseUntil=Date.now()+60000;
 throw Error('SQL timeout · '+m+' · retry whole month in 1 minute')
 }
}
function ownerSignal(j){
 const gap=num(j.act_kg)-num(j.exp_kg),a=num(j.proc_kg),b=num(j.rej_kg),c=num(j.gsm_kg);
 if(Math.abs(gap-a-b-c)>2)return ['ERP मिलान','Store + Accounts','रील का बचा वजन और BOM मिलाएँ'];
 if(b>0&&b>=Math.max(a,c))return ['Rejection '+fmt(b)+' kg','Quality + Boardline','Reject register और खराब बोर्ड का वजन मिलाएँ'];
 if(c>0&&c>=a)return ['Higher GSM '+fmt(c)+' kg','Planning + Store','BOM, उपलब्ध GSM और मंजूरी जाँचें'];
 return ['Process '+fmt(a)+' kg','Boardline Incharge',num(j.full0)?'Zero balance वाली रील की वापसी जाँचें':'Trim, setup और splice का स्क्रैप तौलें']
}
function gradeName(b,s){
 const bf=String(b??'').toUpperCase().replace(/BF|\s/g,'');
 const shade=String(s??'').trim().toUpperCase().replace(/\s+/g,' ');
 return /^\d+(\.\d+)?$/.test(bf)&&+bf>0&&shade&&!/^(?:-|—|N\/?A|NULL|UNKNOWN|NONE|0)$/.test(shade)&&!shade.includes('|')?Number(bf)+'|'+shade:''
}
function gradePrice(j,book){
 const rows=book.reels.get(j.wo);
 if(!rows?.length)return {error:'ERP reel details pending'};
 const weight=rows.reduce((s,r)=>s+Number(r.kg),0);
 const parts=rows.map(row=>{
 const grade=gradeName(row.bf,row.shade),dates=grade?book.dates[grade]||[]:[];
 const historical=dates.find(d=>d<=j.d);
 const key=historical||(!book.strict?dates[0]:undefined);
 return {grade,kg:+row.kg,unit:key?book.rates[key+'|'+grade]:null,key,
 source:!grade?'unknown':!dates.length?'missing':!key?'later':!historical?'latest':key===j.d?'same':'carry',
 reel:row.reelNo||row.reel||'—',bf:row.bf,shade:row.shade};
 });
 if(!Number.isFinite(weight)||weight<=0||Math.abs(weight-j.act_kg)>.51||rows.some(r=>!(r.kg>0)))return {unmatched:parts,error:'ERP reel kg और WO kg मिलाएँ'};
 let cost=0,priced=0,fallback=0;
 for(const p of parts)if(p.unit){cost+=p.kg*p.unit;priced+=p.kg;if(p.source==='latest')fallback+=p.kg}
 return {parts,cost,priced,fallback,...(parts.every(p=>p.unit)?{unit:cost/weight}:{error:'BF / Shade rate missing'})}
}
const factoryFields=[['glue','Starch, glue और chemicals'],['ink','Ink, stitching wire, strapping और packing'],['labour','Direct labour व OT'],['power','Power, boiler fuel और water'],['machine','Machine maintenance और depreciation'],['overhead','Factory rent, supervisor व अन्य factory overhead'],['outside','Job work / outsourced processing']];
function conversionRate(p,changes){
 const dates=Object.keys(changes).sort().reverse();
 return p.units.reduce((v,[day,qty])=>v+qty*(changes[dates.find(d=>d<=day)]??8),0)/p.qty
}
function ownerOqc(data){
 const byWo=new Map(),hold=new Set((data?.holds||[]).map(x=>x.wo));
 for(const job of data?.jobs||[]){
 const r=job.d||{},wo=r['WO No'];
 if(!wo||hold.has(wo)||!/(^|\W)OQC(\W|$)|OUTGOING QUALITY/i.test(r['Process Name']||''))continue;
 const rows=byWo.get(wo)||[];rows.push(r);byWo.set(wo,rows)
 }
 return byWo
}
function ownerFinished(jobs,map){
 if(!map||!jobs.length)return 0;
 const norm=v=>String(v??'').trim().replace(/\s+/g,' ').toUpperCase();
 let total=0;const seen=new Set();
 for(const j of jobs){
 const rows=map.get(j.wo),code=norm(j.code||String(j.item||'').split(/\s+/)[0]);
 if(!code||!norm(j.customer)||seen.has(j.wo)||rows?.length!==1||j.merged?.length||j.sh_from?.length||j.sh_to?.length)return 0;
 const r=rows[0],qty=Number(String(r['Production Qty']??'').replace(/,/g,''));
 if(norm(r['Item Code'])!==code||norm(r.Customer)!==norm(j.customer)||!Number.isSafeInteger(qty)||qty<=0||norm(r['ERP Status'])!=='SUBMITTED')return 0;
 seen.add(j.wo);total+=qty
 }
 return total
}
function ownerPrior(id,items){
 const [month,...identity]=JSON.parse(id);
 if(!identity[0]||!identity[1])return null;
 return Object.entries(items).flatMap(([k,v])=>{try{
 const [m,...other]=JSON.parse(k);
 return m<month&&JSON.stringify(other)===JSON.stringify(identity)&&v.sell>0?[{m,v}]:[]
 }catch{return []}}).sort((a,b)=>b.m.localeCompare(a.m))[0]||null
}
function groupedSaleRates(data,month){
 const result=new Map();
 for(const [d,rows] of Object.entries(data)){
 if(!/^\d{4}-\d\d-\d\d$/.test(d)||!d.startsWith(month+'-')||!Array.isArray(rows))continue;
 for(const r of rows){
 const key=invoiceKey(r.customer,r.code);if(!key)continue;
 const v=result.get(key)||{qty:0,value:0,days:new Set()};
 if(r.invalid||!Number.isFinite(r.qty)||!Number.isFinite(r.value)||r.qty<=0||r.value<=0)v.invalid=true;
 else{v.qty+=r.qty;v.value+=r.value;v.days.add(d)}
 result.set(key,v)
 }}
 return result
}
function invoiceKey(c,code){
 const clean=v=>String(v||'').trim().replace(/\s+/g,' ').toUpperCase();
 return clean(c)&&clean(code)?JSON.stringify([clean(c),clean(code)]):''
}
function matchedInvoice(map,j){
 const r=map.get(invoiceKey(j.customer,j.code||String(j.item||'').trim().split(/\s+/)[0]));
 if(!r||r.invalid||!r.qty)return null;
 return {rate:r.value/r.qty,qty:r.qty,days:r.days.size}
}
function ownerSpread(sale,cost){
 if(!(sale>0)||!Number.isFinite(+sale)||!Number.isFinite(cost))return null;
 const amount=sale-cost;
 return {amount,percent:100*amount/sale}
}
function ownerMargin(p,c){
 if(!p.qty||p.missing)return {};
 if(!c?.finished||c.scope!==p.scope){const q=p.fg||p.qty;return {paper:p.paper/q,factory:p.paper/q+p.standard,estimated:true}}
 const paper=p.paper/c.finished;
 const factory=paper+(c.basis==='standard'?p.standard:c.basis==='custom'?c.custom:factoryFields.reduce((s,[k])=>s+c[k],0)/c.finished);
 const cost=factory+(c.freight+c.admin)/c.finished;
 if(!(c.sell>0))return {paper,factory,cost};
 const margin=100*(c.sell-cost)/c.sell;
 return {paper,factory,cost,margin,low:margin<c.goal,price:cost/(1-c.goal/100)}
}
function mountOwner(host){
 const box=document.createElement('details');host.prepend(box);
 box.className='om26';box.innerHTML=`<style>
 .om26{margin:12px 0;background:white;color:#19374c;border:1px solid #c5d6df;border-radius:13px;overflow:hidden;font:14px/1.5 system-ui}
 .om26 summary{background:#12364e;color:white;padding:15px;cursor:pointer;font-weight:700}
 .om26 article{padding:15px}.om26 .ownerBar,.om26 .tiles{display:flex;gap:10px;flex-wrap:wrap;align-items:center}
 .om26 button,.om26 input,.om26 select{background:white;border:1px solid #b5c8d3;color:#174963;padding:8px;border-radius:6px;font:inherit;max-width:100%}
 .om26 button{cursor:pointer;font-weight:600}.om26 button:hover,.om26 .on{background:#096c65;color:white}
 .om26 h3{margin:20px 0 7px;font-size:16px}.om26 .tiles div{background:#edf6f6;padding:12px;flex:1;min-width:130px;border-radius:9px}.om26 strong{display:block;font-size:21px}
 .om26 section{overflow:auto}.om26 table{border-collapse:collapse;width:100%;font-size:13px}.om26 td,.om26 th{padding:7px;text-align:right;border-bottom:1px solid #dde7eb;white-space:nowrap}.om26 th{background:#e9f0f5;color:#18394d}.om26 :is(td,th):first-child{text-align:left}
 .om26 .warn{color:#973710;background:#fff4de;padding:9px}.om26 small{color:#456278}
 @media print{body:has(.om26[open]) *{visibility:hidden}body:has(.om26[open]) .om26,body:has(.om26[open]) .om26 *{visibility:visible}.om26[open]{position:absolute;top:0;left:0;width:100%;overflow:visible}.om26 .ownerBar,.om26 details,.om26 button{display:none!important}.om26 section{overflow:visible}.om26 td,.om26 th{font-size:9px;white-space:normal;padding:3px}.om26 tr{break-inside:avoid}}
.om26 .briefTools{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:14px 0}.om26 [data-brief] h2{font-size:20px;color:#133a53;margin:10px 0}.om26 .note{border-left:4px solid #0b8076;background:#edf7f5;padding:12px;margin:10px 0}.om26 .tiles div{align-self:stretch}.om26 .tiles div:first-child{background:#143c55;color:white}.om26 .tiles div:first-child small{color:#e0f1f6}.om26 [data-decisions] td,.om26 [data-brief] td{max-width:265px;white-space:normal;vertical-align:top;text-align:left;min-width:78px}.om26 [data-brief] th,.om26 [data-decisions] th{text-align:left}.om26 dialog{width:min(540px,92vw);border:none;border-radius:12px;color:#163b51;max-height:85vh;overflow:auto}.om26 dialog::backdrop{background:#132e43aa}.om26 dialog label{display:block;margin:10px 0}.om26 dialog input,.om26 dialog select{display:block;width:100%;box-sizing:border-box}.om26 [data-decisions] section{max-height:365px}.om26 [data-decisions] th{position:sticky;top:0}.om26 [data-brief] section{max-height:295px}.om26 [data-brief] tr:nth-child(even),.om26 [data-decisions] tr:nth-child(even){background:#f6f9fb}
@media print{.om26 .briefTools,.om26 dialog,.om26 [data-progress]{display:none!important}.om26 [data-decisions] section,.om26 [data-brief] section{max-height:none}.om26 [data-decisions] td,.om26 [data-brief] td{min-width:0}.om26 article{padding:0}.om26 h3{break-after:avoid}} .om26[data-page=day] :is([data-trend],[data-decisions],[data-monthly],[data-products],[data-more],[data-product],[data-monthload]),.om26[data-page=month] :is([data-brief],[data-decisions],[data-products],.briefTools),.om26[data-page=cost] :is([data-brief],[data-decisions],[data-trend],[data-monthly],[data-more],[data-action],.briefTools label,[data-yesterday]),.om26[data-page=action] :is([data-brief],[data-trend],[data-monthly],[data-products],[data-more],[data-product],.briefTools label,[data-yesterday],[data-monthload]){display:none}
 .om26 [data-tools]{display:flex;gap:12px;flex-wrap:wrap;margin:10px 0}.om26 [data-tools] details{flex:1 1 250px;min-width:0}.om26 [data-tools] details[open]{flex-basis:100%}.om26 [data-tools] summary{color:#153c56;background:#eff4f8;border-radius:7px;padding:10px}.om26 [data-tabs]{padding:10px 0;border-bottom:1px solid #cad7df}.om26 [data-tabs] button{flex:auto}.om26 [data-lang]{margin-left:auto}.om26 [data-monthload]{margin:8px 0}.om26 [data-products] section{max-height:500px}.om26 [data-products] th{position:sticky;top:0}
 @media print{.om26 [data-tools],.om26 [data-monthload]{display:none!important}.om26 [data-products] section{max-height:none}}
 .om26 .rateEntry{max-width:620px;padding:8px 0;color:#17374a;background:white}.om26 .rateGrid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,2.15fr) minmax(0,1.45fr) 30px;align-items:center;gap:6px;margin:4px 0}.om26 .rateGrid input{background:#fff;min-width:0;width:100%;box-sizing:border-box;padding:6px;height:36px}.om26 .rateHead{font-size:13px;color:#335570}.om26 .rateGrid button{padding:2px;height:30px;color:#a32929}.om26 .rateLine{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:6px 0}.om26 .rateLine input{width:auto;padding:5px}.om26 [data-rows],.om26 [data-history]{max-height:178px;overflow-y:auto}.om26 .rateEntry details summary{padding:4px;background:white;font-size:12px;color:#47627d}.om26 [data-gradepanel]{min-width:0}.om26 [data-feedback]{color:#096c65}
 .om26 tr.gradeBad td{color:#a91326!important;background:#fff0ef!important;font-weight:600}.om26 tr.gradeEst td{background:#fff6d9!important;color:#774100!important}.om26 .rateNote{border-left:4px solid #097568;background:#eef9f5;padding:10px;margin:10px 0}.om26 .gradeScroll section{max-height:310px}.om26 .gradeScroll th{position:sticky;top:0}
 .om26:not([data-page=cost]) [data-salecontrols]{display:none}
 </style><summary>Owner Report · पेपर खर्च और बचत</summary><article>
 <div class="ownerBar"><b>महीना</b><select aria-label="Production month"></select><button class="on" data-refresh>Refresh SQL</button><button data-print>Print / PDF</button><select aria-label="Language" data-lang><option value="hi">हिन्दी</option><option value="en">English</option></select></div><div class="ownerBar" data-tabs><button data-page-btn="day">दिन का खर्च</button><button data-page-btn="month">महीने की तुलना</button><button data-page-btn="cost">लागत और मार्जिन</button><button data-page-btn="action">कार्रवाई</button></div>
 <div data-tools>
 <details data-gradepanel><summary>पेपर रेट · BF + Shade · ₹/kg</summary>
 <div class="rateEntry"><label>Rate basis <select data-policy><option value="auto">Historical + Latest Rate</option><option value="strict">Historical only</option></select></label><label class="rateLine"><span>Effective date</span><input type="date" min="2026-04-01" aria-label="Effective date"></label>
 <datalist id="paperShades26"><option value="Natural"></option><option value="Golden"></option></datalist>
 <div class="rateGrid rateHead"><b>BF</b><b>Shade</b><b>Rate ₹/kg</b></div>
 <div data-rows></div>
 <div class="rateLine"><button type="button" data-add>+ Add New Row</button><button class="on" type="button" data-save>Save All</button><small data-feedback role="status"></small></div>
 <details><summary>Saved rates</summary><div data-history></div></details></div></details>
 <details data-conversion><summary>फैक्टरी खर्च · ₹/box · <span data-active></span></summary><p>पेपर के अतिरिक्त फैक्टरी खर्च। पहली दर से पहले ₹8/box। नई दर चुनी तारीख से अगली दर तक लागू होगी।</p><div class="ownerBar"><label>Effective date <input type="date" data-start min="2026-04-01"></label><label>₹/box <input type="number" data-amount min="0" step="0.01" value="8"></label><button data-setcost>Save manufacturing rate</button></div><div data-log></div></details></div><div data-monthload> <div class="ownerBar"><button data-reels>Retry BF / Shade</button><button data-cancel-reels>Stop</button><small data-reelstatus></small></div><small><span data-costinfo></span></small></div><small data-progress></small><div class="briefTools"><label>दिन की समीक्षा <input type="date" data-review min="2026-04-01"></label> <button data-yesterday>कल</button> <button data-action>Action दर्ज करें</button> <button data-product>Manufacturing Cost / Item</button></div>
<div data-salecontrols><button data-saleconnect>Connect Owner Rates</button> <small data-salestate>Invoice rates · not connected</small><p>Sale · same month, customer and item code. Quantity-weighted rate from synced invoice lines. Manual rates apply only when no invoice match is available.</p></div><div data-brief></div><div data-monthly></div><div data-products></div><div data-trend></div><div data-decisions></div>
<details data-more><summary>Production details · Shift, GSM, Mill और Job Cards</summary><div data-body></div></details>
<dialog data-edit><form><h3 data-title></h3><label>चुनें<select required data-choice></select></label><div data-fields></div><p>यह जानकारी इसी ब्राउज़र में सेव होगी।</p><button class="on">Save</button> <button type="button" data-cancel>Cancel</button></form></dialog></article>`;
 const $=s=>box.querySelector(s),sel=$('select'),date=$('[type=date]'),key='starish.paper.owner.gradeRates.v2';
const lng=$('[data-lang]'),langKey='paper.owner.language',originals=new WeakMap();
 try{lng.value=localStorage.getItem(langKey)==='en'?'en':'hi'}catch{}
 function page(k){box.dataset.page=k;if(k==='cost')void loadSales();if(k==='cost'||k==='month'){stopped=false;void autoCost()}else if(k==='day'&&typeof readGrades==='function'){queueMicrotask(()=>{if(box.open&&!busy&&!fetching&&!stopped)readGrades()})}box.querySelectorAll('[data-page-btn]').forEach(b=>{b.classList.toggle('on',b.dataset.pageBtn===k);b.setAttribute('aria-pressed',String(b.dataset.pageBtn===k))})}
 if(box.dataset){page('day');box.querySelectorAll('[data-page-btn]').forEach(b=>b.onclick=()=>page(b.dataset.pageBtn))}
 const hi={'+ Add New Row':'+ नई पंक्ति जोड़ें','Save All':'सभी दरें सेव करें','Saved rates':'पुरानी दरें','Rate ₹/kg':'दर ₹/kg','Refresh SQL':'डेटा अपडेट करें','Print / PDF':'प्रिंट / PDF','Effective date':'लागू तारीख','Save rate':'दर सेव करें','Save manufacturing rate':'दर सेव करें','Load month BF / Shade':'महीने की रीलें लाएँ','Stop':'रोकें','Manufacturing Cost / Item':'आइटम की लागत भरें','Action दर्ज करें':'कार्रवाई दर्ज करें','Monthly comparison':'महीने की तुलना','Month':'महीना','Counted / total':'शामिल / कुल','Extra t':'अतिरिक्त टन','Extra %':'अतिरिक्त %','Potential saving ₹ · 3%':'संभावित बचत ₹ · 3%','Owner Action Report':'कार्रवाई रिपोर्ट','No rates saved. Add the earliest known effective date first.':'पहली दर और उसकी तारीख भरें।','Save':'सेव करें','Cancel':'रद्द करें','Job / Shift':'जॉब / शिफ्ट','Customer / Item':'ग्राहक / आइटम','Due date':'समय सीमा','Status':'स्थिति','Open':'खुला','In progress':'काम जारी','Verified':'सत्यापित','Closed':'पूरा','Factory cost':'फैक्टरी लागत','Full cost':'कुल लागत','Net selling price':'बिक्री दर','Grade':'ग्रेड','Paper cost':'पेपर खर्च','Paper':'पेपर','Jobs':'जॉब','Customer':'ग्राहक','Reason':'कारण','Team':'टीम','Date':'तारीख','Item':'आइटम','Issue':'समस्या','Review':'जाँच','BF / Shade rate missing':'ग्रेड की दर बाकी','ERP reel details pending':'रील विवरण बाकी','Finished good boxes · Qty':'बिक्री योग्य बॉक्स','Date-wise rate':'तारीख की दर','Manufacturing cost':'निर्माण खर्च'};
 const en={"पेपर खर्च और बचत":"Paper cost and savings","महीने की तुलना":"Monthly comparison","लागत और मार्जिन":"Cost and margin","महीना":"Month","दिन का खर्च":"Daily cost","पेपर रेट":"Paper rate","फैक्टरी खर्च":"Manufacturing cost","आज":"Today","दिन के जॉब अपने आप लोड होंगे। पूरे महीने के खर्च के लिए Load month BF / Shade चुनें।":"Daily jobs load automatically. Load the month’s reels for monthly costs.","हर BF और Shade की अपनी दर है। 18 BF Natural और 18 BF Golden अलग भरें। उसी ग्रेड की नई दर आने तक पुरानी दर लागू रहेगी। पुरानी एकल दर इस्तेमाल नहीं होगी। रकम स्क्रैप रिकवरी से पहले का अनुमान है। दरें इसी ब्राउज़र में सेव होंगी।":"Enter a dated rate for each BF and shade. It stays active until replaced for that grade. Old blended rates are excluded. Estimates exclude scrap recovery. Rates stay in this browser.","पेपर के अतिरिक्त फैक्टरी खर्च। पहली दर से पहले ₹8/box। नई दर चुनी तारीख से अगली दर तक लागू होगी।":"Conversion cost excludes paper. The starting rate is ₹8/box. Each change applies from its effective date.","दिन की समीक्षा":"Review date","कल की रिपोर्ट":"Yesterday","कल":"Yesterday","दिन की रिपोर्ट":"Daily report","पेपर रेट में दिन की दर भरें।":"Enter the applicable paper rates above.","Action दर्ज करें":"Record action","चुनें":"Select","यह जानकारी इसी ब्राउज़र में सेव होगी।":"Saved in this browser only.","जिम्मेदार व्यक्ति या विभाग":"Responsible person or team","काम पूरा करने की तारीख":"Due date","जाँच में मिला कारण":"Confirmed cause","सुधार की कार्रवाई":"Corrective action","Verified करने पर समान आइटम का बाद का WO, वित्तीय जाँच का संदर्भ और वास्तविक शुद्ध बचत भरें। बढ़ा खर्च ऋणात्मक डालें।":"Verification requires a later WO for the same item, an Accounts reference and net savings. Enter higher costs as negative.","सुधार के बाद का WO (पूरा नंबर)":"Follow-up WO (full number)","बचत सत्यापन की तारीख":"Verification date","Accounts द्वारा जाँची गई शुद्ध बचत":"Net savings checked by Accounts","और जाँचकर्ता":"and reviewer","सिर्फ इस आइटम के नीचे दिए गए WO से बने बिक्री योग्य बॉक्स और उन्हीं का कुल खर्च ₹ में भरें। जो खर्च लागू नहीं है उसमें 0 भरें। एक खर्च दो बार न जोड़ें।":"Enter saleable output and total costs for the listed WOs only. Use zero where inapplicable. Count each expense once.","सूची":"list","इस आइटम की अलग दर":"Override for this item","विस्तृत खर्च":"Detailed expenses","बिक्री और अन्य खर्च":"Selling and other costs","वैकल्पिक":"optional","न्यूनतम प्लान":"Smallest plan","न्यूनतम":"Minimum","स्वीकृत":"Approved","बॉक्स":"boxes","का निर्णय":"decision","जाँच बाकी":"Pending review","डेटा लोड हो रहा है":"Loading data","इस तारीख की कोई एंट्री नहीं मिली।":"No records on this date.","जॉब मिले।":"jobs found.","मिलान के बिना खर्च नहीं निकाला जा सकता।":"must reconcile before costing.","अधिक पेपर वाले जॉब":"Jobs above BOM","अनुमान":"Estimate","कम खपत घटाकर शुद्ध अंतर":"Net paper variance","गणना में शामिल":"Counted jobs","उत्पादन के दोनों शिफ्ट":"Both shifts","भारित औसत दर":"Weighted rate","जॉब और SQL के कुल में अंतर है। रुपये का अनुमान रोका गया है।":"Totals differ from SQL. Cost estimates withheld.","पहले WO":"Review WO","देखें":" first","अधिक।":"extra.","अतिरिक्त":"Extra","संकेत":"Indicator","कारण":"Cause","जिम्मेदारी":"Responsibility","कार्रवाई":"Actions","स्थिति":"Status","जाँच से पहले कारण और विभाग सुझाव हैं। अनुमान में स्क्रैप की बिक्री नहीं घटाई गई है।":"Causes and departments are suggestions until verified. Scrap recovery is excluded.","जाँचे गए किसी जॉब में BOM से अधिक पेपर दर्ज नहीं हुआ।":"No counted job exceeded BOM.","जॉब का मिलान बाकी है। इनके खर्च का अनुमान शामिल नहीं है।":"jobs pending reconciliation. Their cost is excluded.","कौन से जॉब और किसकी जिम्मेदारी":"Pending jobs and teams","बचत और खर्च":"Savings and costs","लक्ष्य तक संभावित बचत":"target · potential savings","लक्ष्य से ऊपर":"above target","गणना उपलब्ध नहीं":"Unavailable","दर्ज शुद्ध बचत":"Recorded net savings","सत्यापन बाकी":"Awaiting verification","सत्यापन माह":"verification month","महीने का अंतर":"Monthly variance","कारणों का जोड़ और कुल अतिरिक्त पेपर":"Unexplained difference","से अलग हैं। विभाग की जिम्मेदारी तय करने से पहले मिलान करें।":"· reconcile before assigning responsibility.","जॉब की रील या दर का मिलान बाकी है। संभावित बचत अधूरी होने पर नहीं दिखाई जाती।":"jobs need reel or rate reconciliation. Potential savings withheld.","लोड हुई रीलें":"Loaded reels","पहला उपयोग":"First use","दर लागू":"Rate effective","खाली":"missing","दर बाकी":"Missing rate","अतिरिक्त kg का अनुमान हर WO की भारित औसत दर से है। यह वास्तविक खरीद चालान नहीं है।":"Extra kg valued at each WO’s weighted rate. Estimated, before scrap recovery.","पहला":"Original","बाद का":"Follow-up","सत्यापन":"Verification","संदर्भ":"Reference","शुद्ध":"Net","जिम्मेदार":"Assigned to","रील बुकिंग और बैलेंस मिलाएँ।":"reel bookings and balances to check.","मिलान के लिए जॉब कार्ड":"Jobs to reconcile","इस महीने सबसे ज्यादा अतिरिक्त पेपर":"Largest monthly overruns","अगला कदम":"Next step","बदली":"changed","खर्च दोबारा जाँचें":"review costs again","बिक्री दर बाकी":"Missing selling price","मूल्य समीक्षा":"Review price","से छोटा प्लान":"below minimum","निगरानी":"Monitor","Customer और item की लागत":"Customer and item costs","प्रति बॉक्स":"per box","Factory cost = पेपर + Mfg ₹/box। FG Qty से पहले Boardline Qty पर अनुमान है। महीने की बदलती दरों का औसत उत्पादन मात्रा से लिया जाता है। Full cost में freight और sales/admin भी शामिल हैं। केवल मिलान वाले WO का अनुमान है। ↓ लक्ष्य से कम मार्जिन है। सुझाया भाव = कुल लागत ÷ (1 − लक्ष्य मार्जिन)।":"Factory cost includes paper and conversion. Boardline quantity is provisional until finished quantity is saved. Date rates are weighted by output. Full cost includes freight and sales/admin. Matched WOs only. ↓ Below target. Target price = full cost ÷ (1 − target margin).","बिक्री":"Sale","लक्ष्य भाव":"Target price","मालिक के निर्णय":"Owner decisions","टीम":"Team","जाँच और निर्णय":"Review and decision","ग्राहक और आइटम की लागत में पेपर, conversion, freight और overhead मिलाएँ।":"Reconcile paper, conversion, freight and overhead for each customer and item.","Item BOM के GSM, ply और kg/box को approved specification से मिलाएँ।":"Check GSM, ply and kg per box against approved BOM.","कम मार्जिन वाले आइटम का लक्ष्य भाव देखें। मंजूरी के बाद ही selling price बदलें।":"Review low-margin prices. Obtain approval before repricing.","छोटे ऑर्डर में setup खर्च देखकर MOQ तय करें। प्लान मात्रा को ग्राहक के PO से मिलाएँ।":"Set MOQ using setup costs. Compare planned quantity with the PO.","Box size, UPS और deckle पर trim kg की तुलना करें। मंजूर गुणवत्ता बनाए रखते हुए trial करें।":"Compare trim by box size, UPS and deckle. Trial within approved specifications.","दर, costing और action इस ब्राउज़र में सेव होते हैं। Verified बचत Accounts की दर्ज रकम है। इसे संभावित बचत में नहीं जोड़ा गया है।":"Rates, costing and actions stay in this browser. Recorded savings are separate from potential savings.","इस महीने कोई जॉब गणना योग्य नहीं है।":"No eligible jobs this month.","रील का बचा वजन और BOM मिलाएँ":"Verify reel balance and BOM","और खराब बोर्ड का वजन मिलाएँ":"and check rejected board weight","उपलब्ध GSM और मंजूरी जाँचें":"check available GSM and approval","वाली रील की वापसी जाँचें":"check reel returns","का स्क्रैप तौलें":"weigh scrap","मिलान बाकी":"pending","मिलान":"reconciliation","जाँचें":"check","जाँच":"Check","जॉब":"jobs","भरें":"enter","कुल":"total","और":"and","या":"or","व अन्य":"and other","व":"and","।":"."};
delete en['व'];en[' व ']=' and ';Object.assign(en,{'पहले उस महीने का डेटा लोड करें जिसमें जॉब उपलब्ध हैं।':'Load a month with jobs first.','जिम्मेदारी और कार्रवाई भरें।':'Enter an owner and action.','तारीख और ₹/box भरें':'Enter an effective date and cost per box','प्रति बॉक्स लागू करें':'per box?','से ₹':'onward ₹','इस WO की बचत पहले से शामिल है।':'Savings for this WO are already included.','बाद का WO उसी ग्राहक और आइटम का होना चाहिए। डेटा पूरा लोड होने दें और पूरा WO नंबर जाँचें।':'Use a later WO for the same customer and item. Verify the full WO number after loading.','जाँच का कारण, अलग WO, सत्यापन तारीख, शुद्ध रकम और Accounts reference भरें।':'Enter the cause, a different WO, verification date, net amount and Accounts reference.'});const phrases=Object.keys(en).sort((a,b)=>b.length-a.length);
 function translate(s){
 if(lng.value!=='en')return hi[s]||s;
 if(!/[\u0900-\u097f]/.test(s))return s;
 for(const k of phrases)if(s.includes(k))s=s.split(k).join(en[k]);
 return s
 }
 const alert=s=>window.alert(translate(s)),confirm=s=>window.confirm(translate(s));
 function localize(){
 if(!box.dataset)return;
 const skip=new Set(),notes=Object.values(ledger.items).map(r=>r.design).filter(Boolean);
 for(const d of Object.values(cache))for(const j of d.jobs||[]){skip.add(j.customer);skip.add(j.item);skip.add(j.model);skip.add(j.customer+' · '+(j.model||j.item||'Item unavailable'))}
 for(const r of [...Object.values(ledger.actions),...Object.values(ledger.items)])for(const k of ['cause','action','person','proof','design'])if(r[k])skip.add(r[k]);
 const walk=document.createTreeWalker(box,NodeFilter.SHOW_TEXT);let n;
 while(n=walk.nextNode()){
 if(n.parentElement.closest('style, [data-lang], [data-choice], [data-history]'))continue;
 if(!originals.has(n))originals.set(n,n.data);
 const raw=originals.get(n),v=raw.trim();if(!v||skip.has(v)||notes.some(note=>v.includes(note)))continue;
 const val=raw.replace(v,()=>translate(v));if(n.data!==val)n.data=val
 }
 }
 lng.onchange=()=>{try{localStorage.setItem(langKey,lng.value)}catch{}localize();render()};
 let today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(new Date()),months=[],cache={},errors={};
 for(let y=2026;y<=+today.slice(0,4);y++)for(let i=1;i<=12;i++){let m=y+'-'+String(i).padStart(2,'0');if(m>='2026-04'&&m<=today.slice(0,7))months.unshift(m)}
 const label=m=>new Date(m+'-01T12:00:00').toLocaleString('en-IN',{month:'short',year:'numeric'});
 sel.innerHTML=months.map(m=>'<option value="'+m+'">'+label(m)+'</option>').join('');date.max=date.value=today;
 let rates={},busy=false;
 const valid=o=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.entries(o).every(([k,v])=>{const [d,b,s]=k.split('|');return /^\d{4}-\d\d-\d\d$/.test(d)&&d>='2026-04-01'&&d<=today&&new Date(d).toISOString().slice(0,10)===d&&s&&k===d+'|'+gradeName(b,s)&&Number.isFinite(v)&&v>0});
 try{let o=JSON.parse(localStorage.getItem(key)||'{}');if(valid(o))rates=o}catch{}
 const f=(v,n=1)=>v==null?'—':Number(v).toLocaleString('en-IN',{maximumFractionDigits:n}),t=v=>f(v/1000,3),pc=v=>v==null?'—':f(v)+'%',rs=v=>'₹'+f(v,0);
 const table=(heads,rows,tone=()=>'' )=>'<section><table><thead><tr>'+heads.split('|').map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.map((row,i)=>'<tr class="'+tone(i)+'">'+row.map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table></section>';
 function save(o){try{if(!valid(o))throw Error();localStorage.setItem(key,JSON.stringify(o));rates=o;render();return true}catch{alert('Check dates, positive rates and browser storage.')}}
const reels=new Map(),jobErrors=new Map();
 let lastMonths={},fetching=false,version=0;
 const policy=$('[data-policy]');
 try{policy.value=localStorage.getItem('paper.grade.policy')==='strict'?'strict':'auto'}catch{}
 policy.onchange=()=>{try{localStorage.setItem('paper.grade.policy',policy.value)}catch{}render()};
 function pricing(){
 const dates=Object.create(null);
 for(const k of Object.keys(rates).sort().reverse()){const [d,b,s]=k.split('|');(dates[b+'|'+s]??=[]).push(d)}
 return {dates,rates,reels,strict:policy.value==='strict'}
 }
 let salesFolder=null,salesData={},seq=0;
 async function rememberFolder(handle){
 return new Promise((resolve,reject)=>{
 const request=indexedDB.open('starish-local-invoice-v1',1);
 request.onupgradeneeded=()=>request.result.createObjectStore('link');
 request.onerror=()=>reject(request.error);
 request.onsuccess=()=>{const db=request.result,tx=db.transaction('link',handle?'readwrite':'readonly'),s=tx.objectStore('link'),q=handle?s.put(handle,'rates'):s.get('rates');
 tx.oncomplete=()=>{db.close();resolve(q.result)};tx.onabort=()=>reject(tx.error)}
 })
 }
 async function loadSales(manual=false){
 const token=++seq,notice=$('[data-salestate]');
 try{
 if(manual){
 if(!window.showDirectoryPicker)throw Error('Use Edge or Chrome');
 const dir=await window.showDirectoryPicker({mode:'read',id:'starish-owner-rates'});
 if(dir.name!=='Owner Rates')throw Error('Choose only the Owner Rates folder');
 salesFolder=dir;await rememberFolder(dir).catch(()=>{});
 }
 if(!salesFolder)salesFolder=await rememberFolder();
 if(!salesFolder||token!==seq)return;
 if(await salesFolder.queryPermission({mode:'read'})!=='granted')throw Error('Reconnect Owner Rates');
 const file=await (await salesFolder.getFileHandle('invoice-rates.json')).getFile();
 const data=JSON.parse(await file.text());if(token!==seq)return;
 if(!data||Array.isArray(data)||typeof data!=='object')throw Error('Invalid rate file');
 salesData=data;notice.textContent='Invoice file · '+new Date(file.lastModified).toLocaleString('en-IN');render()
 }catch(e){if(e.name==='AbortError'||seq!==token)return;salesData={};notice.textContent=e.name==='NotFoundError'?'Waiting for invoice sync':e.message;render()}
 }
 $('[data-saleconnect]').onclick=()=>loadSales(true);
const oqc=new Map(),autoAttempt=new Set();
 let stopped=false;
 const useMonth=()=>['cost','month'].includes(box.dataset.page);
 async function autoCost(){
 if(!box.isConnected||!box.open||busy||stopped||!useMonth())return;
 const m=sel.value;if(!lastMonths[m]?.ok.length)return;
 if(!oqc.has(m)){
 oqc.set(m,null);
 try{
 const key=localStorage.getItem('pv3repkey');
 if(key){
 const data=await rpc1('pv3_report_data',{p_key:key,p_from:m+'-01',p_to:[today,new Date(Date.UTC(+m.slice(0,4),+m.slice(5),31)).toISOString().slice(0,10)].sort()[0]});
 if(box.isConnected&&Array.isArray(data?.jobs)){oqc.set(m,ownerOqc(data));render()}
 }
 }catch{}
 }
 if(sel.value!==m||stopped||fetching||!useMonth()||autoAttempt.has(m))return;
 autoAttempt.add(m);await readGrades(true)
 }
async function readGrades(full=false){
 if(fetching)return;
 const x=lastMonths[sel.value];if(!x)return;
 const queue=[...new Set(x.ok.filter(j=>j.wo&&(full||j.d===review.value)&&!reels.has(j.wo)&&(full||!jobErrors.has(j.wo))).map(j=>j.wo))];
 if(!queue.length)return;
 const gen=version,month=sel.value;fetching=true;$('[data-reels]').disabled=true;
 let n=0,fail=0;
 try{for(const wo of queue){
 if(!box.isConnected||!box.open||gen!==version||month!==sel.value||fail>=2){if(gen!==version||month!==sel.value||!box.open)autoAttempt.delete(month);break;}
 $('[data-reelstatus]').textContent='ERP reels · '+(++n)+' / '+queue.length;
 try{
 const res=await rpc1('rc_job_reels',{p_wo:wo});
 if(gen!==version)break;
 if(!Array.isArray(res?.reels)||!res.reels.length){jobErrors.set(wo,'No ERP reels');continue}
 reels.set(wo,res.reels.map(({bf,shade,kg,reelNo,reel})=>({bf,shade,kg,reelNo:reelNo??reel})));jobErrors.delete(wo);fail=0;
 }catch(e){jobErrors.set(wo,'ERP unavailable');fail++}
 if(fail>=2)for(const pending of queue.slice(n))jobErrors.set(pending,'Retry month');if(n===1||n===queue.length||n%8===0)render()
 }}finally{fetching=false;$('[data-reelstatus]').textContent=fail>=2?'ERP busy · retry later':'';render()}
 }
 $('[data-reels]').onclick=()=>{stopped=false;autoAttempt.delete(sel.value);oqc.delete(sel.value);jobErrors.clear();void autoCost()};
 $('[data-cancel-reels]').onclick=()=>{version++;stopped=true;$('[data-reelstatus]').textContent='Paused'};
 const area=$('[data-rows]'),feedback=$('[data-feedback]');
 let rowDate='',dirty=false;
 const msg=(hi,en)=>lng.value==='en'?en:hi;
 function appendGrade(b='',s='',v='',focus=false){
 const row=document.createElement('div');row.className='rateGrid';
 row.innerHTML='<input aria-label="BF" data-bf inputmode="decimal" placeholder="18"><input aria-label="Shade" data-shade list="paperShades26" maxlength="70" placeholder="Natural"><input aria-label="Rate ₹/kg" data-price type="number" min=".01" step=".01" placeholder="₹/kg"><button type="button" aria-label="Remove row">×</button>';
 const [bf,shade,price]=row.querySelectorAll('input');
 bf.value=b;shade.value=s;price.value=v;
 row.original=b?gradeName(b,s):'';
 row.oninput=()=>{dirty=true;feedback.textContent=''};
 row.querySelector('button').onclick=()=>{if(row.original&&!confirm(msg('सेव करने पर यह दर हटेगी। आगे बढ़ें?','Remove this rate when saving?')))return;row.remove();dirty=true;feedback.textContent='';if(!area.children.length)appendGrade()};
 area.append(row);if(focus)bf.focus()
 }
 function loadRows(){
 rowDate=date.value;dirty=false;feedback.textContent='';area.replaceChildren();
 for(const [k,v] of Object.entries(rates)){const [d,b,s]=k.split('|');if(d===rowDate)appendGrade(b,s,v)}
 if(!area.children.length)appendGrade()
 }
 date.onchange=()=>{if(!date.value||!date.checkValidity()){date.value=rowDate;return}if(dirty&&!confirm(msg('बिना सेव किए तारीख बदलें?','Discard unsaved edits and change date?'))){date.value=rowDate;return}loadRows()};
 $('[data-add]').onclick=()=>appendGrade('','','',true);
 $('[data-save]').onclick=()=>{
 if(!date.checkValidity()||!date.value||date.value!==rowDate)return alert(msg('तारीख जाँचें','Check the effective date'));
 const next={...rates},seen=new Set(),prefix=rowDate+'|';
 for(const k of Object.keys(next))if(k.startsWith(prefix))delete next[k];
 for(const row of area.children){
 const [bf,shade,price]=row.querySelectorAll('input');
 if(!row.original&&!bf.value.trim()&&!shade.value.trim()&&!price.value&&!price.validity.badInput)continue;
 const g=gradeName(bf.value,shade.value);
 if(!g||!price.value||!price.checkValidity()){bf.focus();return alert(msg('हर लाइन में BF, Shade और सही दर भरें।','Enter BF, shade and a positive rate on every row.'))}
 if(seen.has(g)){bf.focus();return alert(msg('एक ही BF और Shade दो बार है।','Duplicate BF and shade.'))}
 seen.add(g);next[prefix+g]=+price.value
 }
 if(!seen.size&&!Object.keys(rates).some(k=>k.startsWith(prefix)))return alert(msg('कम से कम एक दर भरें।','Enter a rate first.'));
 if(save(next)){loadRows();feedback.textContent=msg('सेव हो गया','Saved')}
 };
const costKey='starish.owner.conversion.v1',start=$('[data-start]'),amount=$('[data-amount]');
 let changes={};try{const o=JSON.parse(localStorage.getItem(costKey));if(o)for(const [d,v] of Object.entries(o))if(/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(v)&&v>=0)changes[d]=v}catch{}
 const effective=day=>changes[Object.keys(changes).sort().reverse().find(d=>d<=day)]??8;
 start.max=start.value=today;amount.value=effective(today);start.onchange=()=>amount.value=effective(start.value);
 function saveChanges(next){try{localStorage.setItem(costKey,JSON.stringify(next))}catch{return alert('Storage unavailable')}changes=next;amount.value=effective(start.value);render()}
 $('[data-setcost]').onclick=()=>{if(!start.value||!start.checkValidity()||amount.value===''||!amount.checkValidity())return alert('तारीख और ₹/box भरें');if(confirm(dmy(start.value)+' से ₹'+amount.value+' प्रति बॉक्स लागू करें?'))saveChanges({...changes,[start.value]:+amount.value})};
 const review=$('[data-review]'),modal=$('[data-edit]'),choice=$('[data-choice]'),form=modal.querySelector('form');
 const yesterday=()=>new Date(Date.parse(today)-86400000).toISOString().slice(0,10);
 review.value=yesterday();review.max=today;date.value=review.value;loadRows();
 const ledgerKey='starish.owner.review.v2';
 let ledger={actions:{},items:{}},options=[],mode='',available=[],products=[];
 try{const v=JSON.parse(localStorage.getItem(ledgerKey));if(v?.actions&&v?.items)ledger=v}catch{}
 const jobKey=j=>JSON.stringify([j.d,j.wo]),itemKey=j=>JSON.stringify([j.d.slice(0,7),j.customer,j.item,j.model]),item=j=>j.model||j.item||'Item unavailable';
 const actionFor=j=>ledger.actions[jobKey(j)];
 const goDay=()=>{if(!review.value||!review.checkValidity())return;if(!dirty){date.value=review.value;loadRows()}sel.value=review.value.slice(0,7);render()};
 review.onchange=goDay;$('[data-yesterday]').onclick=()=>{review.value=yesterday();goDay()};
 const fields=()=>{
 const row=options[+choice.value],isJob=mode==='actions',stored=ledger[mode][row.id],prior=isJob?null:ownerPrior(row.id,ledger.items),v={...stored};
 if(!isJob){
 if(!stored||stored.scope!==row.scope){v.finished=row.fg||'';for(const k of ['freight','admin',...factoryFields.map(a=>a[0])])delete v[k]}
 if(!stored&&prior){for(const k of ['sell','goal','moq'])v[k]=prior.v[k]}
 if(row.invoice)v.sell=row.invoice.rate.toFixed(2)
 }
 const input=(n,label,type='text',required=true,other='')=>'<label>'+label+'<input name="'+n+'" type="'+type+'" '+(required?'required ':'')+other+' value="'+esc(v[n]??'')+'"></label>';
 const price=(n,label,more='min="0"')=>input(n,label,'number',true,'step="0.01" '+more);
 $('[data-fields]').innerHTML=isJob?'<p>'+esc(row.tip)+'</p>'+input('person','जिम्मेदार व्यक्ति या विभाग')+input('due','काम पूरा करने की तारीख','date')+input('cause','जाँच में मिला कारण', 'text',false)+input('action','सुधार की कार्रवाई')+'<label>Status<select name="stage">'+['Open','In progress','Closed','Verified'].map(k=>'<option value="'+k+'" '+(v.stage===k?'selected':'')+'>'+k+'</option>').join('')+'</select></label><small>Verified करने पर समान आइटम का बाद का WO, वित्तीय जाँच का संदर्भ और वास्तविक शुद्ध बचत भरें। बढ़ा खर्च ऋणात्मक डालें।</small>'+input('after','सुधार के बाद का WO (पूरा नंबर)','text',false)+input('done','बचत सत्यापन की तारीख','date',false,'max="'+today+'" min="'+row.job.d+'"')+input('net','Accounts द्वारा जाँची गई शुद्ध बचत ₹','number',false,'step="0.01"')+input('proof','Accounts reference और जाँचकर्ता','text',false):
 (row.invoice?'<p class="note">Invoice · ₹'+f(row.invoice.rate,2)+' / pc · '+f(row.invoice.qty)+' pcs</p>':'')+(prior&&!stored&&!row.invoice?'<p class="warn">'+(lng.value==='en'?'Previous selling price · confirm before saving ':'पिछली बिक्री दर · सेव करने से पहले जाँचें ')+label(prior.m)+'</p>':'')+'<p class="note">'+(row.fg?'OQC · '+f(row.fg)+' | ':'')+row.n+' WO · Boardline '+f(row.qty)+' · Paper '+(row.missing?'BF / Shade या WO मिलान बाकी':rs(row.paper))+'</p><small>सिर्फ इस आइटम के नीचे दिए गए WO से बने बिक्री योग्य बॉक्स और उन्हीं का कुल खर्च ₹ में भरें। जो खर्च लागू नहीं है उसमें 0 भरें। एक खर्च दो बार न जोड़ें।</small>'+'<details><summary>WO सूची · '+row.n+'</summary>'+table('WO|Boardline Qty|Paper kg',row.refs.map(v=>v.split(':')))+'</details>'+input('finished','Finished good boxes · Qty','number',true,'min="1" step="1"')+'<label>Manufacturing cost<select name="basis">'+[['standard','Date-wise rate · ₹'+f(row.standard,2)+'/box'],['custom','इस आइटम की अलग दर'],['detail','विस्तृत खर्च']].map(([k,t])=>'<option value="'+k+'" '+((v.basis||(v.finished?'detail':'standard'))===k?'selected':'')+'>'+t+'</option>').join('')+'</select></label><div data-custom>'+price('custom','Item rate ₹/box')+'</div><div data-detail>'+factoryFields.map(([n,t])=>price(n,t+' ₹')).join('')+'</div>'+'<h3>बिक्री और अन्य खर्च</h3>'+price('freight','Dispatch / freight कुल ₹')+price('admin','Sales व administration कुल ₹')+input('sell','Net selling price ₹/box (वैकल्पिक)','number',false,'min="0.01" step="0.01"')+price('goal','न्यूनतम margin %','min="0" max="99.99"')+input('moq','स्वीकृत MOQ (बॉक्स)','number',false,'min="1" step="1"')+input('design','BOM, box design और deckle review का निर्णय','text',false)
 if(!isJob&&form.elements){
 form.elements.namedItem('sell').readOnly=!!row.invoice;const basis=form.elements.namedItem('basis');
 const toggle=()=>{for(const k of ['custom','detail']){const group=$('[data-'+k+']');group.hidden=basis.value!==k;group.querySelectorAll('input').forEach(i=>i.disabled=group.hidden)}};
 basis.onchange=toggle;toggle();localize()
 }
 };
 function edit(kind){
 mode=kind;options=kind==='actions'?available:products;
 if(!options.length)return alert('पहले उस महीने का डेटा लोड करें जिसमें जॉब उपलब्ध हैं।');
 $('[data-title]').textContent=kind==='actions'?'Owner Action Report':'Manufacturing Cost · '+label(sel.value);
 choice.innerHTML=options.map((r,i)=>'<option value="'+i+'">'+esc(r.title)+'</option>').join('');fields();localize();modal.showModal()
 }
 choice.onchange=()=>{fields();localize()};$('[data-cancel]').onclick=()=>modal.close();$('[data-action]').onclick=()=>edit('actions');$('[data-product]').onclick=()=>edit('items');
 form.onsubmit=e=>{
 e.preventDefault();const row=options[+choice.value],v=Object.fromEntries(new FormData(form));
 for(const n of Object.keys(v))v[n]=v[n].trim();
 if(mode==='actions'){
 if(!v.person||!v.action)return alert('जिम्मेदारी और कार्रवाई भरें।');
 if(v.stage==='Verified'){
 if(!v.after||!v.done||v.net===''||!v.cause||!v.proof||v.after===row.job.wo)return alert('जाँच का कारण, अलग WO, सत्यापन तारीख, शुद्ध रकम और Accounts reference भरें।');
 const after=Object.values(cache).flatMap(d=>d.jobs||[]).find(j=>j.wo===v.after&&j.customer===row.job.customer&&item(j)===item(row.job)&&j.d>row.job.d&&j.d<=v.done&&CNTS.includes(j.status));
 if(!after)return alert('बाद का WO उसी ग्राहक और आइटम का होना चाहिए। डेटा पूरा लोड होने दें और पूरा WO नंबर जाँचें।');
 if(Object.entries(ledger.actions).some(([id,r])=>id!==row.id&&r.stage==='Verified'&&r.after===v.after))return alert('इस WO की बचत पहले से शामिल है।');
 v.net=Number(v.net)
 }
 v.wo=row.job.wo;v.date=row.job.d;v.customer=row.job.customer;
 }else{
 for(const n of ['finished','freight','admin','goal',...factoryFields.map(r=>r[0]),'custom'])if(v[n]!=null)v[n]=Number(v[n]);
 if(row.invoice)v.sell=ledger.items[row.id]?.sell??'';else if(v.sell!=='')v.sell=Number(v.sell);v.scope=row.scope
 }
 const next={...ledger,[mode]:{...ledger[mode],[row.id]:v}};
 try{localStorage.setItem(ledgerKey,JSON.stringify(next))}catch{return alert('Browser storage unavailable')};ledger=next;modal.close();render()
 };
function rateSummary(list,monthly){
 if(!list.length)return '';
 const say=(en,hi)=>lng.value==='en'?en:hi;
 const statuses={unknown:say('BF / Shade missing','BF / Shade खाली'),missing:say('Missing rate','दर बाकी'),later:say('No historical rate','पुरानी दर नहीं'),latest:say('Latest · estimate','नवीनतम · अनुमान'),carry:say('Carried forward','पिछली लागू दर'),same:say('Same day','उसी दिन की दर')};
 const totals=new Map(),issues=[],mismatch=[];
 let valued=0,cost=0,estimated=0,unpriced=0,pending=0,complete=0;
 for(const j of list){
 const q=j.pricing;
 if(!q.parts){pending+=+j.act_kg;if(q.unmatched||jobErrors.has(j.wo))mismatch.push([j.wo,jobErrors.get(j.wo)||q.error])}
 if(q.unit)complete++;
 for(const p of q.parts||q.unmatched||[]){
 if(!p.grade)issues.push([j.wo,dmy(j.d),p.reel,p.bf||'—',p.shade||'—',f(p.kg,2),j.customer]);
 if(!q.parts)continue;
 if(p.unit){valued+=p.kg;cost+=p.kg*p.unit;if(p.source==='latest')estimated+=p.kg}else unpriced+=p.kg;
 const k=JSON.stringify([p.grade,p.source,p.key]),v=totals.get(k)||{...p,kg:0,from:j.d};v.kg+=p.kg;if(j.d<v.from)v.from=j.d;totals.set(k,v)
 }}
 const grades=[...totals.values()].sort((a,b)=>Number(!!a.unit)-Number(!!b.unit)||a.grade.localeCompare(b.grade)||a.from.localeCompare(b.from));
 const color=i=>!grades[i].unit?'gradeBad':grades[i].source==='latest'?'gradeEst':'';
 let h='<div class="rateNote"><b>'+say('Paper cost','पेपर की लागत')+(unpriced||pending?say(' · partial',' · आंशिक'):'')+' · '+(valued?'₹'+f(cost,2):'—')+'</b> · '+f(valued,2)+' kg '+say('priced','की दर मिली')+' · '+f(unpriced,2)+' kg '+say('without rate or grade','की दर या ग्रेड बाकी')+' · '+f(pending,2)+' kg '+say('awaiting reel match','रील मिलान बाकी')+'<br>'+complete+' / '+list.length+say(' fully priced WOs',' जॉब की पूरी दर मिली');
 if(estimated)h+='<br><b>'+say('Latest rate estimate','नवीनतम दर से अनुमान')+' · '+f(estimated,2)+' kg</b> · '+say('No rate was available on or before production.','उत्पादन की तारीख तक दर उपलब्ध नहीं थी।');
 h+='</div>';
 if(issues.length)h+='<div class="gradeScroll"><h3>'+statuses.unknown+' · '+issues.length+'</h3>'+table('Job Card|Date|Reel No.|BF|Shade|kg|Customer',issues,()=> 'gradeBad')+'</div>';
 if(grades.length){
 const visible=monthly?grades:grades.filter(g=>!g.unit||g.source==='latest');
 if(visible.length)h+='<div class="gradeScroll"><h3>BF / Shade · '+say('Rates used','लागू दरें')+'</h3>'+table('Grade|First use|Rate effective|kg|₹/kg|Paper cost|Status',visible.map(v=>[v.grade.replace('|',' BF / ')||statuses.unknown,dmy(v.from),v.key?dmy(v.key):'—',f(v.kg,2),v.unit?f(v.unit,2):'—',v.unit?'₹'+f(v.kg*v.unit,2):'—',statuses[v.source]]),i=>color(grades.indexOf(visible[i])))+'</div>'
 }
 if(mismatch.length)h+=table('WO|ERP',mismatch);
 return h
}
function potential(x){
 if(!x?.plan||x.mismatch||x.shiftOnly)return '—';
 const valid=x.ok.filter(j=>j.pricing.unit);
 if(!valid.length)return '—';
 return rs(Math.max(0,x.target))+(x.missing?msg(' · आंशिक',' · partial'):'')+(valid.some(j=>j.pricing.fallback)?msg(' · अनुमान',' · est.'):'')
}
function executive(xs,m){
 const day=review.value,month=xs[m],daily=xs[day.slice(0,7)],brief=$('[data-brief]'),dec=$('[data-decisions]');
 const rateFor=j=>j.pricing?.unit;
 const sum=(a,fn)=>a.reduce((s,j)=>s+fn(j),0),gap=j=>num(j.act_kg)-num(j.exp_kg);
 const jobs=daily?.jobs.filter(j=>j.d===day)||[],good=daily?.ok.filter(j=>j.d===day)||[],pos=good.filter(j=>gap(j)>0).sort((a,b)=>gap(b)-gap(a));
 const extra=sum(pos,gap),net=sum(good,gap),verified=Object.values(ledger.actions).filter(a=>a.stage==='Verified'&&a.done.slice(0,7)===m);
 const tile=(a,b,c)=>'<div>'+esc(a)+'<strong>'+esc(b)+'</strong><small>'+esc(c)+'</small></div>';
 const dayMoney=list=>{
 if(!good.length||daily.mismatch)return '—';
 const priced=list.filter(rateFor);if(list.length&&!priced.length)return '—';
 return rs(sum(priced,j=>gap(j)*rateFor(j)))+(priced.length<list.length?msg(' · आंशिक',' · partial'):'')+(priced.some(j=>j.pricing.fallback)?msg(' · अनुमान',' · est.'):'')
 };
 const r=good.length&&good.every(rateFor)&&sum(good,j=>+j.act_kg)>0?sum(good,j=>j.pricing.cost)/sum(good,j=>+j.act_kg):null;
 const actionRow=j=>{const [why,dept,task]=ownerSignal(j),a=actionFor(j);return [j.wo+' · '+(j.shift||'—'),j.customer+' · '+item(j),f(gap(j))+' kg',dayMoney([j]),a?.cause||why,a?.person||dept,a?.action||task,a?.stage||'जाँच बाकी']};
 let h='<h2>'+(day===yesterday()?'कल की रिपोर्ट':'दिन की रिपोर्ट')+' · '+esc(dmy(day))+'</h2>';
 if(!daily||!good.length)h+='<p class="warn">'+esc(!daily?(errors[day.slice(0,7)]||'डेटा लोड हो रहा है'):!jobs.length?'इस तारीख की कोई एंट्री नहीं मिली।':jobs.length+' जॉब मिले। BOM और ERP मिलान के बिना खर्च नहीं निकाला जा सकता।')+'</p>';
 else{
 h+='<div class="tiles">'+tile('अधिक पेपर वाले जॉब · अनुमान',dayMoney(pos),f(extra)+' kg · '+pos.length+' WO')+tile('कम खपत घटाकर शुद्ध अंतर',dayMoney(good),f(net)+' kg vs BOM')+tile('गणना में शामिल',good.length+' / '+jobs.length,'उत्पादन के दोनों शिफ्ट')+tile('भारित औसत दर',r?'₹'+f(r,2)+'/kg':'जाँच बाकी','BF × Shade')+'</div>';
 h+=rateSummary(good,false);
 if(daily.mismatch)h+='<p class="warn">जॉब और SQL के कुल में अंतर है। रुपये का अनुमान रोका गया है।</p>';
 if(pos.length){const j=pos[0],sig=ownerSignal(j),act=actionFor(j);
 h+='<p class="note"><b>पहले WO '+esc(j.wo)+' देखें</b> · '+esc(j.customer)+' · '+f(gap(j))+' kg अधिक। '+esc(act?.cause||sig[0])+'। <b>'+esc(act?.person||sig[1])+'</b> — '+esc(act?.action||sig[2])+'</p>'+table('Job / Shift|Customer / Item|अतिरिक्त|अनुमान ₹|संकेत / कारण|जिम्मेदारी|कार्रवाई|स्थिति',pos.map(actionRow))+'<small>जाँच से पहले कारण और विभाग सुझाव हैं। अनुमान में स्क्रैप की बिक्री नहीं घटाई गई है।</small>'}
 else h+='<p>जाँचे गए किसी जॉब में BOM से अधिक पेपर दर्ज नहीं हुआ।</p>';
 }
 const gaps=jobs.filter(j=>!CNTS.includes(j.status)&&j.status!=='MERGED');
 if(gaps.length)h+='<p class="warn">'+gaps.length+' जॉब का मिलान बाकी है। इनके खर्च का अनुमान शामिल नहीं है।</p><details><summary>कौन से जॉब और किसकी जिम्मेदारी?</summary>'+table('WO|Customer|Reason|Team',gaps.map(j=>[j.wo,j.customer,j.status,j.status==='NO BOM'?'Planning':'Store / ERP']))+'</details>';
 brief.innerHTML=h;h='<h2>'+label(m)+' · बचत और खर्च</h2><div class="tiles">'+tile('3% लक्ष्य तक संभावित बचत',potential(month),month?.plan?msg('सभी गिने गए WO · ','All counted WOs · ')+f(Math.max(0,month.extra-.03*month.plan))+' kg लक्ष्य से ऊपर':'गणना उपलब्ध नहीं')+tile('दर्ज शुद्ध बचत',verified.length?rs(sum(verified,a=>a.net)):'सत्यापन बाकी',verified.length+' Accounts references · सत्यापन माह')+tile('महीने का अंतर',month?.plan?pc(month.pct):'—',month?.plan?t(month.extra)+' t · '+month.count+' / '+month.total+' जॉब':'BOM / ERP जाँचें')+'</div>';
 if(month?.plan&&Math.abs(month.split)>1)h+='<p class="warn">कारणों का जोड़ और कुल अतिरिक्त पेपर '+f(Math.abs(month.split))+' kg से अलग हैं। विभाग की जिम्मेदारी तय करने से पहले मिलान करें।</p>';
 if(month?.ok.length){
 h+=rateSummary(month.ok,true);
 h+='<small>'+msg('पेपर लागत में हर दर वाली रील शामिल है। 3% लक्ष्य की रकम सिर्फ पूरी दर वाले WO से निकली है।','Paper cost includes each priced reel. The 3% estimate uses only WOs with all rates available.')+'</small>';
 }
 if(verified.length)h+=table('पहला WO|बाद का WO|सत्यापन|संदर्भ|शुद्ध ₹',verified.map(a=>[a.wo,a.after,dmy(a.done),a.proof,rs(a.net)]));
 $('[data-monthly]').innerHTML=h;$('[data-products]').innerHTML='<p>इस महीने कोई जॉब गणना योग्य नहीं है।</p>';
 available=[];products=[];dec.innerHTML='';if(!month){$('[data-costinfo]').textContent='';return}
 const sorted=month.jobs.filter(j=>j.wo&&j.status!=='MERGED').slice().sort((a,b)=>Number(b.d===day)-Number(a.d===day)||gap(b)-gap(a));
 available=sorted.map(j=>({id:jobKey(j),job:j,title:j.wo+' · '+j.d+' · '+j.customer+' · '+item(j),tip:CNTS.includes(j.status)?ownerSignal(j).join(' · '):j.status}));
 const groups=new Map();
 for(const j of month.ok){
 const k=itemKey(j),p=groups.get(k)||{id:k,title:j.customer+' · '+item(j),qty:0,paper:0,missing:0,extra:0,min:Infinity,max:0,job:j,n:0,units:[],refs:[],jobs:[]};
 const rate=rateFor(j);if(!rate||!(+j.prod>0)||month.mismatch||j.merged?.length||j.sh_to?.length||j.sh_from?.length)p.missing++;
 p.jobs.push(j);p.units.push([j.d,num(j.prod)]);p.refs.push([j.wo,j.prod,j.act_kg].join(':'));p.qty+=num(j.prod);p.paper+=j.pricing?.cost||0;p.extra+=gap(j);p.n++;if(+j.plan>0)p.min=Math.min(p.min,+j.plan);p.max=Math.max(p.max,100*gap(j)/j.exp_kg);groups.set(k,p)
 }
 products=[...groups.values()].sort((a,b)=>b.extra-a.extra);
 let out='<h2>Owner Action Report · '+label(m)+'</h2>';
 const open=Object.values(ledger.actions).filter(a=>a.date.startsWith(m)||!['Verified','Closed'].includes(a.stage));
 if(open.length)out+=table('WO|जिम्मेदार|कारण|कार्रवाई|Due date|Status',open.map(a=>[a.wo,a.person,a.cause||'जाँच बाकी',a.action,dmy(a.due),a.stage+(a.due<today&&!['Verified','Closed'].includes(a.stage)?' · Overdue':'')]));
 const missing=month.jobs.filter(j=>j.status==='NO BOM'),pending=month.jobs.filter(j=>['NO ERP PAPER','CHECK DATA'].includes(j.status));
 out+='<p class="note">Planning · '+missing.length+' BOM जाँचें। Store / ERP · '+pending.length+' रील बुकिंग और बैलेंस मिलाएँ।</p>';
 if(missing.length||pending.length)out+='<details><summary>मिलान के लिए जॉब कार्ड · '+(missing.length+pending.length)+'</summary>'+table('WO|Date|Customer|Item|Issue|Team',[...missing,...pending].map(j=>[j.wo,dmy(j.d),j.customer,item(j),j.status,j.status==='NO BOM'?'Planning':'Store / ERP']))+'</details>';
 if(month.top.length)out+='<h3>इस महीने सबसे ज्यादा अतिरिक्त पेपर</h3>'+table('WO|Customer|Extra kg|अनुमान ₹|जाँच का कारण|जिम्मेदारी|अगला कदम',month.top.map(j=>{const a=actionFor(j),s=ownerSignal(j);return [j.wo,j.customer,f(gap(j)),rateFor(j)&&!month.mismatch?rs(rateFor(j)*gap(j))+(j.pricing.fallback?' · est.':''):'—',a?.cause||s[0],a?.person||s[1],a?.action||s[2]]}));
 const saleMap=groupedSaleRates(salesData,m);const grid=products.map(p=>{
 p.fg=ownerFinished(p.jobs,oqc.get(m));p.standard=conversionRate(p,changes);p.scope=JSON.stringify(p.refs.sort());
 p.invoice=matchedInvoice(saleMap,p.job);const saved=ledger.items[p.id],c=p.invoice&&saved?{...saved,sell:p.invoice.rate}:saved,v=ownerMargin(p,c),unit=n=>n==null?'—':'₹'+f(n,2),tasks=[];
 if(p.jobs.some(j=>j.pricing.fallback))tasks.push(msg('नवीनतम दर से अनुमान','Latest rate estimate')); if(p.invoice)tasks.push('Invoice · '+f(p.invoice.qty)+' pcs / '+p.invoice.days+' days');else if(c?.sell)tasks.push('Manual sale');else tasks.push('Invoice match pending');if(!c)tasks.push(p.fg?'OQC matched · confirm costs':'Boardline estimate · FG pending');else if(c.scope!==p.scope)tasks.push('WO / Qty बदली · खर्च दोबारा जाँचें');else if(!c.sell)tasks.push('बिक्री दर बाकी');if(p.missing)tasks.push('Rate / quantity / merged run जाँचें');
 if(v.low)tasks.push('Sales · मूल्य समीक्षा');if(p.max>3)tasks.push('BOM, design और deckle जाँचें');
 if(c?.moq&&p.min<+c.moq)tasks.push('MOQ से छोटा प्लान');if(c?.design)tasks.push(c.design);
 const sale=p.invoice?.rate||c?.sell||null;
 const spread=cost=>{const r=ownerSpread(sale,cost);return r?'₹'+f(r.amount,2)+' ('+f(r.percent,2)+'%)':'—'};
 return [p.title,p.n,c?.scope===p.scope?f(c.finished)+' FG':p.fg?f(p.fg)+' OQC':f(p.qty)+' BL',f(p.extra),unit(v.paper),unit(v.estimated||(!c||c.scope!==p.scope)?p.standard:c?.basis==='custom'?c.custom:c?.basis==='standard'?p.standard:v.factory!=null?v.factory-v.paper:null),unit(v.factory),unit(v.cost),unit(sale),spread(v.factory),spread(v.cost)+(v.low?' ↓':''),unit(v.price),(isFinite(p.min)?f(p.min):'—')+' / '+(c?.moq||'—'),tasks.join(' · ')||'निगरानी']
 });
 const done=month.ok.filter(j=>reels.has(j.wo)).length,priceMissing=month.ok.filter(j=>j.pricing?.parts&&!j.pricing.unit).length;
 $('[data-costinfo]').textContent=(lng.value==='en'?'Auto · reels ':'ऑटो · रील ')+done+' / '+month.ok.length+' WO · '+priceMissing+(lng.value==='en'?' missing grade rates · BL = Boardline estimate · OQC = matched output':' जॉब की दर बाकी · BL = बोर्डलाइन अनुमान · OQC = मिलान वाली मात्रा');
 if(grid.length)$('[data-products]').innerHTML='<h3>Customer और item की लागत · ₹ प्रति बॉक्स</h3><p>'+msg('फैक्टरी मार्जिन में भाड़ा और बिक्री/प्रशासन खर्च शामिल नहीं हैं। प्रतिशत बिक्री दर पर है।','Estimated factory margin excludes freight and sales/admin costs. Both percentages use the sale price.')+'</p><small>Factory cost = पेपर + Mfg ₹/box। FG Qty से पहले Boardline Qty पर अनुमान है। महीने की बदलती दरों का औसत उत्पादन मात्रा से लिया जाता है। Full cost में freight और sales/admin भी शामिल हैं। केवल मिलान वाले WO का अनुमान है। ↓ लक्ष्य से कम मार्जिन है। सुझाया भाव = कुल लागत ÷ (1 − लक्ष्य मार्जिन)।</small>'+table('Customer / Item|Jobs|Qty|Extra kg|Paper|Mfg ₹/box|Factory cost|Full cost|बिक्री|'+msg('अनुमानित फैक्टरी मार्जिन','Est. factory margin')+'|'+msg('पूरी लागत पर मार्जिन','Full cost margin')+'|लक्ष्य भाव|न्यूनतम प्लान / MOQ|Owner action',grid);
 out+='<h3>मालिक के निर्णय</h3>'+table('टीम|जाँच और निर्णय',[['Costing / Accounts','ग्राहक और आइटम की लागत में पेपर, conversion, freight और overhead मिलाएँ।'],['Planning','Item BOM के GSM, ply और kg/box को approved specification से मिलाएँ।'],['Sales','कम मार्जिन वाले आइटम का लक्ष्य भाव देखें। मंजूरी के बाद ही selling price बदलें।'],['Sales + Planning','छोटे ऑर्डर में setup खर्च देखकर MOQ तय करें। प्लान मात्रा को ग्राहक के PO से मिलाएँ।'],['Design + Boardline','Box size, UPS और deckle पर trim kg की तुलना करें। मंजूर गुणवत्ता बनाए रखते हुए trial करें।']])+'<p><small>दर, costing और action इस ब्राउज़र में सेव होते हैं। Verified बचत Accounts की दर्ज रकम है। इसे संभावित बचत में नहीं जोड़ा गया है।</small></p>';dec.innerHTML=out
}
 function render(){
 const areas=['[data-brief]','[data-monthly]','[data-trend]','[data-decisions]','[data-products]','[data-body]'];
 const saved=areas.map(s=>{const root=$(s);return {
 open:Array.from(root.querySelectorAll('details'),d=>d.open),
 scroll:Array.from(root.querySelectorAll('section'),e=>[e.scrollLeft,e.scrollTop])
 }});
 try{renderOwner()}finally{
 localize();
 areas.forEach((s,i)=>{const root=$(s),prior=saved[i];
 root.querySelectorAll('details').forEach((d,k)=>{if(prior.open[k])d.open=true});
 root.querySelectorAll('section').forEach((e,k)=>{const xy=prior.scroll[k];if(xy){e.scrollLeft=xy[0];e.scrollTop=xy[1]}});
 });
 }
 }
 function renderOwner(){
 start.max=today;$('[data-active]').textContent='आज ₹'+f(effective(today),2);
 $('[data-log]').innerHTML=Object.keys(changes).sort().reverse().map(d=>'<button data-remove-cost="'+d+'">'+dmy(d)+' · ₹'+changes[d]+' ×</button>').join(' ');
 box.querySelectorAll('[data-remove-cost]').forEach(b=>b.onclick=()=>{if(confirm('Remove this rate?')){const next={...changes};delete next[b.dataset.removeCost];saveChanges(next)}});
 const keys=Object.keys(rates).sort().reverse();
 $('[data-history]').innerHTML=keys.map(k=>'<button data-key="'+esc(k)+'">'+esc(k.replace('|',' · ').replace('|',' BF / '))+' · ₹'+rates[k]+'</button>').join(' ')||'No rates saved. Add the earliest known effective date first.';
 box.querySelectorAll('[data-key]').forEach(b=>b.onclick=()=>{date.value=b.dataset.key.slice(0,10);date.onchange()});
 review.max=today;const m=sel.value||months[0],body=$('[data-body]'),xs={};
 for(let k of months)if(cache[k])try{const d=cache[k];if(d.duplicate)throw Error('Repeated WO across date groups · verify totals');if(d.gaps?.length)throw Error('Incomplete · SQL timeout '+d.gaps.join(', '));xs[k]=ownerCalc(d,k,today,pricing())}catch(e){errors[k]=e.message}
 lastMonths=xs;executive(xs,m);
 $('[data-reels]').disabled=busy||fetching||!xs[m];if(!fetching&&box.open&&xs[m]&&!busy&&!stopped){if(useMonth())void autoCost();else if(box.dataset.page==='day')readGrades()}
 const money=potential;
 $('[data-trend]').innerHTML='<h3>Monthly comparison '+(busy?'· updating…':'')+'</h3>'+table('Month|Counted / total|BOM t|ERP t|Extra t|Extra %|Potential saving ₹ · 3%',months.map(k=>{let x=xs[k];return [label(k),!x?errors[k]?errors[k].slice(0,80):busy?'Pending':'Refresh SQL':!x.total&&!x.plan?'No records':x.count+' / '+x.total+(x.shiftOnly?' · shifts':x.excluded?' · partial':''),...(x?.plan?[t(x.plan),t(x.used),t(x.extra),pc(x.pct),money(x)]:['—','—','—','—','—'])]}));
 const x=xs[m],d=cache[m];if(!x||!x.total&&!x.plan){body.textContent=errors[m]||(!x?'Loading…':'No production records returned. Verify ERP history and SQL upload.');return}
 const s=x.s,prev=xs[months[months.indexOf(m)+1]],rows=map=>Array.from(map.values()).sort((a,b)=>b.w-a.w).map(r=>[r.name,r.n,t(r.p),f(r.w),pc(100*r.w/r.p)]);
 const card=(a,b)=>'<div>'+a+'<strong>'+esc(b)+'</strong></div>';
 let h='<h3>'+label(m)+' · records '+esc(x.first)+' to '+esc(x.last)+'</h3><div class="tiles">'+card('Extra paper',x.plan?t(x.extra)+' t':'—')+card('Extra / BOM',pc(x.pct))+card('Gross variance',x.missing||x.mismatch||!x.plan?'—':rs(x.cost))+card('Above 3% · estimate',money(x))+'</div>';
 if(d.chunked)h+='<p>Combined date groups · confirm any production runs spanning multiple groups.</p>';if(x.excluded)h+='<p class="warn">'+x.excluded+' rows outside this month or with incomplete dates / weights. Costs withheld.</p>';
 if(x.shiftOnly){body.innerHTML=h+'<p class="warn">Shift totals only · job data incomplete. Costs withheld.</p>'+table('Shift|Jobs|BOM t|Extra kg|Extra %',rows(x.shifts));return}
 if(x.missing)h+='<p class="warn">Incomplete pricing for '+x.missing+' WOs. Check the grade and reel details above.</p>';
 if(x.mismatch)h+='<p class="warn">SQL summary differs from job totals. Verify before costing.</p>';
 if(x.pct!=null&&prev?.pct!=null)h+='<p>Change vs prior month · '+f(x.pct-prev.pct,2)+' percentage points</p>';
 h+='<p>Counted '+x.count+' / '+x.total+(x.shiftOnly?' · shifts':x.excluded?' · partial':'')+' · Merged '+num(s.merged)+' · Check booking '+num(s.check)+' · Missing BOM '+num(s.nobom)+' · No ERP paper '+num(s.noerp)+'</p>';
 if(!x.plan){body.innerHTML=h+'No eligible jobs. Check BOM and ERP bookings.';return}
 h+=table('Process kg|Rejection kg|GSM change kg|Unexplained kg',[[f(s.proc_kg),f(s.rej_kg),f(s.gsm_kg),f(x.split)]]);
 if(Math.abs(x.split)>1)h+='<p class="warn">Reconcile the split with ERP balances before assigning losses.</p>';
 h+='<h3>Priority actions</h3><ol>';
 if(num(s.check)+num(s.noerp)+num(s.nobom))h+='<li>Store &amp; Planning · verify missing BOM, reel returns and consumption bookings.</li>';
 if(x.top.length)h+='<li>Boardline · review WO '+esc(x.top[0].wo)+' first. Match trim, setup and rejected board with physical scrap.</li>';
 h+='<li>Quality · check rejection causes. Planning · validate GSM substitutions against approved specifications.</li></ol>';
 h+='<h3>Shifts</h3>'+table('Shift|Jobs|BOM t|Extra kg|Extra %',rows(x.shifts))+'<h3>Customers · highest extra kg</h3>'+table('Customer|Jobs|BOM t|Extra kg|Extra %',rows(x.customers).filter(r=>!r[3].startsWith('-')).slice(0,8));
 h+='<h3>Jobs to investigate</h3>'+table('WO|Date|Customer|Extra kg|Reject kg|GSM kg|Process kg',x.top.map(j=>[j.wo,j.d,j.customer,f(j.act_kg-j.exp_kg),f(j.rej_kg),f(j.gsm_kg),f(j.proc_kg)]));
 if(x.excluded){body.innerHTML=h;return}
 h+='<h3>GSM substitutions</h3>'+table('GSM|Jobs|Extra kg|GSM kg|Process %',(d.gsm||[]).map(r=>[GT[r.tag]||r.tag,f(r.wos),f(r.act_kg-r.exp_kg),f(r.gsm_kg),pc(r.proc_pct)]));
 h+='<h3>Paper mills · compare similar grades</h3>'+table('Supplier|Plies|Used t|Process %|Review',(d.mills||[]).slice().sort((a,b)=>b.proc_pct-a.proc_pct).map(r=>[r.supplier,r.plies,t(r.kg),pc(r.proc_pct),r.plies<10?'Small sample':'Compare GSM / BF']));body.innerHTML=h+'<small>ERP actual minus BOM for counted jobs. Gross estimates use effective daily rates, excluding scrap recovery. Mill allocations do not establish cause.</small>';
 }
 async function refresh(auto=false){if(busy)return;if(box.dataset.page==='cost')void loadSales();if(ownerMonth.pauseUntil>Date.now()){$('[data-progress]').textContent='SQL busy · please retry after one minute';return}const now=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(new Date());if(now!==today){const follow=review.value===yesterday();date.max=today=now;if(!dirty){date.value=today;loadRows()}if(follow)review.value=yesterday();if(!months.includes(now.slice(0,7))){months.unshift(now.slice(0,7));sel.add(new Option(label(months[0]),months[0]),0);sel.selectedIndex=0}}busy=true;const first=sel.value;version++;if(!auto){stopped=false;reels.clear();autoAttempt.clear();oqc.clear()}else{autoAttempt.delete(first);oqc.delete(first)}jobErrors.clear();render();
 try{for(const m of [first,...months.filter(k=>k!==first&&(!auto||k===months[0]||!cache[k]))]){
 if(!box.isConnected||!box.open||ownerMonth.pauseUntil>Date.now())break;
 const end=new Date(Date.UTC(+m.slice(0,4),+m.slice(5),0)).toISOString().slice(0,10);
 delete errors[m];try{let d=await ownerMonth(m,end>today?today:end,()=>box.open&&box.isConnected,v=>{$('[data-progress]').textContent='Reading SQL · '+v});cache[m]=d}catch(e){delete cache[m];errors[m]=e.message||'SQL unavailable'}render()
 }}finally{busy=false;$('[data-progress]').textContent='';render()}}
 sel.onchange=()=>{version++;stopped=false;autoAttempt.clear();review.value=sel.value===yesterday().slice(0,7)?yesterday():cache[sel.value]?.jobs?.map(j=>j.d).filter(Boolean).sort().pop()||sel.value+'-01';if(!dirty){date.value=review.value;loadRows()}render()};box.ontoggle=e=>{if(e.target===box&&box.open)refresh()};$('[data-refresh]').onclick=()=>refresh();$('[data-print]').onclick=()=>window.print();
 localize();const timer=setInterval(()=>{if(!box.isConnected)clearInterval(timer);else if(box.open&&!modal.open&&!box.contains(document.activeElement)&&!dirty&&!document.hidden&&!busy&&!fetching)refresh(true)},900000);
}
