/* Consumption alerts (10-12-2026): Boiler, Water Meter and Glue Consumption compared with a standard (limit)
   that the admin sets in the portal. Above standard by 10%+ = orange, by 25%+ = red.
   Standards are kept in Supabase (Production_entry: portal_alert_limits). Saving needs the admin Job Status code. */
const URL_='https://axgyeppfrcmhwrpxztvv.supabase.co/rest/v1/rpc/',KEY_='sb_publishable_fVX7S1YB3Zank8FTUmlpXg_v0nkwLCT';
const CACHE='alerts.limits',CODE='jobstat.code';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=(v,d=0)=>Number(v).toLocaleString('en-IN',{maximumFractionDigits:d});
const lsGet=k=>{try{return localStorage.getItem(k)}catch{return null}},lsSet=(k,v)=>{try{localStorage.setItem(k,v)}catch{}};
async function rpc(fn,body){const r=await fetch(URL_+fn,{method:'POST',headers:{apikey:KEY_,Authorization:'Bearer '+KEY_,'Content-Type':'application/json'},body:JSON.stringify(body||{})});const t=await r.text();let j=null;try{j=t?JSON.parse(t):null}catch{}if(!r.ok)throw Error((j&&(j.message||j.hint))||('Server error '+r.status));return j;}

export const ALERT_TYPES=['Boiler','Water Meter','Glue Consumption'];
const AREAS=['MAIN','PRINTING','BOARDLINE','GLUE','CANTEEN','LABOUR','BOILER'];
// key, report type, label, unit
export const LIMIT_DEFS=[
 ['B_WATER','Boiler','Boiler water','litres/day'],['B_FUEL','Boiler','Boiler fuel (wood)','kg/day'],['B_STEAM','Boiler','Boiler steam','kg/day'],
 ...AREAS.map(a=>['WM_'+a,'Water Meter',a+' area water','litres/day']),
 ['WM_PRINTING_CC','Water Meter','PRINTING water per colour change','litres/change'],['WM_MAIN_TOL','Water Meter','MAIN vs sub-meters difference allowed (±)','litres'],['WM_GLUE_BATCH','Water Meter','GLUE water per glue batch','litres/batch'],['WM_BOARDLINE_SAT','Water Meter','BOARDLINE water on Saturday (weekly cleaning)','litres/day'],
 ['GLUE_KGTON','Glue Consumption','Glue consumption','kg/ton'],['GLUE_STARCH','Glue Consumption','Starch issued','kg/day']];

const A={limits:{},orange:10,red:25,loaded:false,onChange:null,summary:null,isAdmin:()=>false,changeover:()=>undefined};
try{const c=JSON.parse(lsGet(CACHE)||'null');if(c&&c.limits){A.limits=c.limits;A.orange=c.orange||10;A.red=c.red||25;}}catch{}

export async function loadLimits(){try{const d=await rpc('alert_limits_get');const before=JSON.stringify(A.limits);A.limits=d.limits||{};A.orange=d.orange||10;A.red=d.red||25;A.loaded=true;lsSet(CACHE,JSON.stringify({limits:A.limits,orange:A.orange,red:A.red}));if(before!==JSON.stringify(A.limits))A.onChange&&A.onChange();}catch{}}
export function initAlerts(o){Object.assign(A,o);loadLimits();}

const lead=s=>{const m=String(s??'').replace(/,/g,'').match(/-?\d+(?:\.\d+)?/);return m?Number(m[0]):NaN;};
const n=v=>v===''||v===null||v===undefined?NaN:Number(v);
// 26-12-2026: Boardline is washed every Saturday, so Saturday has its own standard.
const isSat=d=>/^\d{4}-\d{2}-\d{2}$/.test(d||'')&&new Date(d+'T00:00:00Z').getUTCDay()===6;
// Standard for the average of the selected dates: weekday and Saturday standards mixed by the running days (closed days, 50 L or less, not counted).
function boardlineStd(entries){const wk=Number(A.limits.WM_BOARDLINE?.std),sat=Number(A.limits.WM_BOARDLINE_SAT?.std);if(!(wk>0&&sat>0))return null;const use={};
 for(const r of entries){if(r.type!=='Water Meter'||r.portalDeleted||r.active===false)continue;const m=String(r.fields?.['Meter Name']||'').toUpperCase(),s=m==='BOARDLINE'?1:m==='PRINTING'?-1:0;if(!s)continue;const v=(n(r.fields['Closing Reading'])-n(r.fields['Opening Reading']))*10*s,d=use[r.date]=use[r.date]||{v:0,b:0,p:0};d.v+=v;d[s>0?'b':'p']++;}
 const days=Object.keys(use).filter(d=>use[d].b&&use[d].p&&use[d].v>50),s=days.filter(isSat).length,w=days.length-s;if(!s)return null;
 return {exp:(s*sat+w*wk)/days.length,note:w?w+' day'+(w===1?'':'s')+' x '+fmt(wk)+' + '+s+' Saturday'+(s===1?'':'s')+' x '+fmt(sat):'Saturday cleaning'};}
// Per-day (or ratio) actual values for each limit key, from the reports in the selected dates.
function actuals(type,entries){const out={};
 if(type==='Boiler'){const days={};
  for(const r of entries.filter(r=>r.type==='Boiler'&&!r.portalDeleted&&r.active!==false)){const f=r.fields||{},d=days[r.date]=days[r.date]||{w:0,f:0,s:0,wn:0,fn:0,sn:0};
   let w=n(f['Water Consumption (litres)']);if(!Number.isFinite(w))w=n(f['Steam Consumption (kg)']);const fu=n(f['Fuel Consumption (kg)']),st=n(f['Steam Consumption (kg)']);
   if(Number.isFinite(w)){d.w+=w;d.wn++;}if(Number.isFinite(fu)){d.f+=fu;d.fn++;}if(Number.isFinite(st)){d.s+=st;d.sn++;}}
  const avg=(k,c)=>{const v=Object.values(days).filter(d=>d[c]>0);return v.length?{v:v.reduce((a,d)=>a+d[k],0)/v.length,days:v.length}:null;};
  out.B_WATER=avg('w','wn');out.B_FUEL=avg('f','fn');out.B_STEAM=avg('s','sn');}
 else if(type==='Water Meter'&&A.summary){for(const m of A.summary('Water Meter',entries)){const mm=String(m.label).match(/^(\w+) average \(litres\/day\)$/);if(!mm)continue;const v=lead(m.value),dm=String(m.value).match(/\((\d+) valid/);if(Number.isFinite(v))out['WM_'+mm[1]]={v,days:dm?Number(dm[1]):null};}
  // Usage-based standard: PRINTING = colour changes x litres per change; GLUE = glue batches x litres per batch.
  const perCC=Number(A.limits.WM_PRINTING_CC?.std),perB=Number(A.limits.WM_GLUE_BATCH?.std);
  if(out.WM_PRINTING&&perCC>0){const pr=entries.filter(r=>r.type==='Printing Production'&&r.active!==false&&!r.portalDeleted);const cc=pr.reduce((t,r)=>t+(Number.isFinite(n(r.fields?.['Colour Changes']))?n(r.fields['Colour Changes']):0),0),dd=new Set(pr.map(r=>r.date)).size;
   if(cc>0&&dd>0){out.WM_PRINTING.exp=cc*perCC/dd;out.WM_PRINTING.note=fmt(cc)+' colour change'+(cc===1?'':'s')+' x '+fmt(perCC)+' L'+(dd>1?' / '+dd+' days':'');}}
  if(out.WM_BOARDLINE){const b=boardlineStd(entries);if(b)Object.assign(out.WM_BOARDLINE,b);}
  if(out.WM_GLUE&&perB>0){try{const ms=A.summary('Glue Consumption',entries,A.changeover());const b=lead(ms.find(m=>m.label==='Batches')?.value),td=lead(String(ms.find(m=>m.label==='Matched days')?.value||'').split('/')[1]);
   if(b>0&&td>0){out.WM_GLUE.exp=b*perB/td;out.WM_GLUE.note=fmt(b,2)+' batch'+(b===1?'':'es')+' x '+fmt(perB)+' L'+(td>1?' / '+td+' days':'');}}catch{}}}
 else if(type==='Glue Consumption'&&A.summary){const ms=A.summary('Glue Consumption',entries,A.changeover());const g=ms.find(m=>m.label==='Glue consumption'),s=ms.find(m=>m.label==='Starch issued'),md=ms.find(m=>m.label==='Matched days');
  const kt=lead(g?.value);if(Number.isFinite(kt))out.GLUE_KGTON={v:kt,days:null};
  const total=lead(String(md?.value||'').split('/')[1]),st=lead(s?.value);if(Number.isFinite(st)&&total>0)out.GLUE_STARCH={v:st/total,days:total};}
 return out;}

// List of alerts for one report type: [{key,label,unit,v,std,pct,lvl:'red'|'orange'|'ok'}]
export function alertsFor(type,entries){if(!ALERT_TYPES.includes(type))return [];let act;try{act=actuals(type,entries||[]);}catch{return [];}
 return LIMIT_DEFS.filter(d=>d[1]===type).map(([key,,label,unit])=>{const a=act[key];if(!a)return null;const std=a.exp>0?a.exp:Number(A.limits[key]?.std);if(!(std>0))return null;
  const pct=(a.v-std)/std*100,lvl=pct>=A.red?'red':pct>=A.orange?'orange':'ok';return {key,label,unit,v:a.v,days:a.days,std,pct,lvl,note:a.exp>0?a.note:''};}).filter(Boolean)
  .sort((x,y)=>y.pct-x.pct);}
export const worst=list=>list.some(a=>a.lvl==='red')?'red':list.some(a=>a.lvl==='orange')?'orange':'';
const vtxt=a=>fmt(a.v,a.unit==='kg/ton'?2:0)+' '+a.unit;
// Small lines for a home card (only alerts above the limit).
export function cardAlertLines(type,entries,max=2){const l=alertsFor(type,entries).filter(a=>a.lvl!=='ok');
 return l.slice(0,max).map(a=>`<span class="home-metric al-${a.lvl}"><span>⚠ ${esc(a.label)}</span><strong>${esc(vtxt(a))} (+${fmt(a.pct,0)}%)</strong></span>`).join('')+(l.length>max?`<span class="home-metric al-${worst(l)}"><span>+${l.length-max} more alert${l.length-max>1?'s':''}</span><strong></strong></span>`:'');}
// Full panel for the report page.
export function reportAlertPanel(type,entries){if(!ALERT_TYPES.includes(type))return '';const l=alertsFor(type,entries),defs=LIMIT_DEFS.filter(d=>d[1]===type),set=defs.filter(d=>Number(A.limits[d[0]]?.std)>0).length;
 const btn=A.isAdmin()?'<button type="button" class="al-btn" data-al-edit>⚙ Standard limits</button>':'';
 if(!set)return `<section class="card al-panel"><div class="al-head"><h2>Consumption alerts</h2>${btn}</div><p class="muted">${A.isAdmin()?'No standard is set yet. Enter values in "Standard limits".':'Standard limits have not been set yet.'}</p></section>`;
 const w=worst(l);
 return `<section class="card al-panel ${w?'al-'+w+'-panel':''}"><div class="al-head"><h2>Consumption alerts</h2><small>Orange = ${A.orange}%+ above standard · Red = ${A.red}%+ above standard</small>${btn}</div>
 <div class="al-grid">${l.map(a=>`<div class="al-item al-${a.lvl}"><span>${esc(a.label)}</span><b>${esc(vtxt(a))}</b><small>Standard ${esc(fmt(a.std,a.unit==='kg/ton'?2:0))}${a.note?' ('+esc(a.note)+')':''} · ${a.pct>=0?'+':''}${fmt(a.pct,1)}%${a.days&&a.unit.endsWith('/day')?' · avg of '+a.days+' day'+(a.days>1?'s':''):''}</small></div>`).join('')||'<p class="muted">No data in this period.</p>'}</div></section>`;}

// Colour the Water Meter area table (one row per date): each area cell vs that day's standard.
export function waterCellLevel(area,date,value,entries){const key='WM_'+area;if(!Number.isFinite(value))return null;let std=Number(A.limits[key]?.std),note='';
 const day=(entries||[]).filter(r=>r.date===date&&r.active!==false&&!r.portalDeleted);
 const perCC=Number(A.limits.WM_PRINTING_CC?.std),perB=Number(A.limits.WM_GLUE_BATCH?.std);
 if(area==='PRINTING'&&perCC>0){const cc=day.filter(r=>r.type==='Printing Production').reduce((t,r)=>t+(Number.isFinite(n(r.fields?.['Colour Changes']))?n(r.fields['Colour Changes']):0),0);if(cc>0){std=cc*perCC;note=fmt(cc)+' colour change'+(cc===1?'':'s')+' x '+fmt(perCC)+' L';}}
 if(area==='BOARDLINE'&&isSat(date)&&Number(A.limits.WM_BOARDLINE_SAT?.std)>0){std=Number(A.limits.WM_BOARDLINE_SAT.std);note='Saturday cleaning';}
 if(area==='GLUE'&&perB>0&&A.summary){try{const ms=A.summary('Glue Consumption',day,A.changeover());const b=lead(ms.find(m=>m.label==='Batches')?.value);if(b>0){std=b*perB;note=fmt(b,2)+' batch'+(b===1?'':'es')+' x '+fmt(perB)+' L';}}catch{}}
 if(!(std>0))return null;const pct=(value-std)/std*100;return {lvl:pct>=A.red?'red':pct>=A.orange?'orange':'ok',pct,std,note};}
export function decorateWaterTable(root,entries){if(!root)return;
 root.querySelectorAll('table').forEach(t=>{const hs=[...t.querySelectorAll('thead th')].map(h=>h.textContent.trim().toUpperCase());const di=hs.indexOf('DATE');if(di<0)return;
  const cols=hs.map((h,i)=>AREAS.includes(h)?[i,h]:null).filter(Boolean);if(!cols.length)return;
  t.querySelectorAll('tbody tr').forEach(tr=>{const td=tr.children;let d=(td[di]?.textContent||'').trim();const m=d.match(/^(\d{2})-(\d{2})-(\d{4})$/);if(m)d=m[3]+'-'+m[2]+'-'+m[1];if(!/^\d{4}-\d{2}-\d{2}$/.test(d))return;
   for(const [i,area] of cols){const c=td[i];if(!c)continue;c.classList.remove('al-cell-orange','al-cell-red');const v=lead(c.textContent);const r=waterCellLevel(area,d,v,entries);
    if(r&&r.lvl!=='ok'){c.classList.add('al-cell-'+r.lvl);c.title='Standard '+fmt(r.std)+(r.note?' ('+r.note+')':'')+' · +'+fmt(r.pct,1)+'%';}}
   const vals={};for(const [i,area] of cols)vals[area]=lead(td[i]?.textContent);const bal=mainBalance(vals),mi=cols.find(x=>x[1]==='MAIN');
   if(bal&&mi&&td[mi[0]]){const c=td[mi[0]];c.classList.remove('al-cell-orange');c.classList.add('al-cell-red');c.title=bal.text;}});});}
// MAIN meter should equal GLUE meter (glue + boardline + printing areas) + BOILER + LABOUR + CANTEEN, within the allowed difference.
function mainBalance(v){const tol=Number(A.limits.WM_MAIN_TOL?.std);if(!(tol>0))return null;const need=['MAIN','GLUE','BOARDLINE','PRINTING','BOILER','LABOUR','CANTEEN'];if(!need.every(k=>Number.isFinite(v[k])))return null;
 const glue=v.GLUE+v.BOARDLINE+v.PRINTING,sum=glue+v.BOILER+v.LABOUR+v.CANTEEN,diff=v.MAIN-sum;if(Math.abs(diff)<=tol)return null;
 return {diff,sum,text:'MAIN '+fmt(v.MAIN)+' vs GLUE meter '+fmt(glue)+' + BOILER '+fmt(v.BOILER)+' + LABOUR '+fmt(v.LABOUR)+' + CANTEEN '+fmt(v.CANTEEN)+' = '+fmt(sum)+' · difference '+(diff>0?'+':'')+fmt(diff)+' L (allowed ±'+fmt(tol)+')'};}

// Glue and Boiler tables: one row per date, compared with the fixed standards.
const lvlOf=(v,std)=>{if(!Number.isFinite(v)||!(std>0))return null;const pct=(v-std)/std*100;return {lvl:pct>=A.red?'red':pct>=A.orange?'orange':'ok',pct,std,note:''};};
const paint=(c,r)=>{c.classList.remove('al-cell-orange','al-cell-red');if(r&&r.lvl!=='ok'){c.classList.add('al-cell-'+r.lvl);c.title='Standard '+fmt(r.std,r.std<100?2:0)+(r.note?' ('+r.note+')':'')+' \u00b7 +'+fmt(r.pct,1)+'%';}};
const rowDate=s=>{let d=String(s||'').trim();const m=d.match(/^(\d{2})-(\d{2})-(\d{4})$/);if(m)d=m[3]+'-'+m[2]+'-'+m[1];return /^\d{4}-\d{2}-\d{2}$/.test(d)?d:'';};
export function decorateReportTables(root,type,entries){if(!root)return;
 if(type==='Water Meter')return decorateWaterTable(root,entries);
 root.querySelectorAll('table').forEach(t=>{const hs=[...t.querySelectorAll('thead th')].map(h=>h.textContent.trim().toUpperCase());const di=hs.indexOf('DATE');if(di<0)return;
  if(type==='Glue Consumption'){const cols=[[hs.indexOf('STARCH (KG)'),'GLUE_STARCH'],[hs.indexOf('GLUE (KG/TON)'),'GLUE_KGTON']].filter(x=>x[0]>=0);if(!cols.length)return;
   t.querySelectorAll('tbody tr').forEach(tr=>{if(!rowDate(tr.children[di]?.textContent))return;for(const [i,key] of cols){const c=tr.children[i];if(c)paint(c,lvlOf(lead(c.textContent),Number(A.limits[key]?.std)));}});}
  else if(type==='Boiler'){const pi=hs.indexOf('PARAMETER'),ai=hs.indexOf('ACTUAL');if(pi<0||ai<0)return;const map={'TOTAL WATER CONSUMPTION':'B_WATER','TOTAL FUEL CONSUMPTION':'B_FUEL','TOTAL STEAM CONSUMPTION':'B_STEAM'};
   t.querySelectorAll('tbody tr').forEach(tr=>{if(!rowDate(tr.children[di]?.textContent))return;const key=map[(tr.children[pi]?.textContent||'').trim().toUpperCase()];const c=tr.children[ai];if(key&&c)paint(c,lvlOf(lead(c.textContent),Number(A.limits[key]?.std)));});}});}

// For PDF export: (rowValues, columnName) -> 'red' | 'orange' | null
export function pdfCellLevel(type,entries){if(!ALERT_TYPES.includes(type))return null;const map={'TOTAL WATER CONSUMPTION':'B_WATER','TOTAL FUEL CONSUMPTION':'B_FUEL','TOTAL STEAM CONSUMPTION':'B_STEAM'};
 return (row,col)=>{try{const C=String(col||'').trim().toUpperCase();const d=rowDate(row.Date??row.DATE??row.date);if(!d)return null;let r=null;
  if(type==='Water Meter'&&C==='MAIN'){const v={};for(const k of Object.keys(row)){const K=String(k).trim().toUpperCase();if(AREAS.includes(K))v[K]=lead(row[k]);}if(mainBalance(v))return 'red';}
  if(type==='Water Meter'&&AREAS.includes(C))r=waterCellLevel(C,d,lead(row[col]),entries);
  else if(type==='Glue Consumption'){const key=C==='STARCH (KG)'?'GLUE_STARCH':C==='GLUE (KG/TON)'?'GLUE_KGTON':'';if(key)r=lvlOf(lead(row[col]),Number(A.limits[key]?.std));}
  else if(type==='Boiler'&&C==='ACTUAL'){const key=map[String(row.Parameter??'').trim().toUpperCase()];if(key)r=lvlOf(lead(row[col]),Number(A.limits[key]?.std));}
  return r&&r.lvl!=='ok'?r.lvl:null;}catch{return null;}};}

// Admin editor for standard values.
export async function openLimitsEditor(){const old=document.getElementById('alDlg');if(old)old.remove();try{await loadLimits();}catch{}
 const dlg=document.createElement('div');dlg.id='alDlg';dlg.className='al-dlg';
 const group=t=>`<h3>${esc(t)}</h3>`+LIMIT_DEFS.filter(d=>d[1]===t).map(([key,,label,unit])=>{const L=A.limits[key];return `<label class="al-row"><span>${esc(label)}<small>${L?.by?'Last: '+esc(L.by)+' · '+esc(new Date(L.at).toLocaleDateString('en-IN')):''}</small></span><input type="number" min="0" step="any" data-orig="${L?.std??''}" data-key="${key}" data-label="${esc(label)}" data-unit="${esc(unit)}" value="${L?.std??''}" placeholder="not set"><em>${esc(unit)}</em></label>`;}).join('');
 dlg.innerHTML=`<div class="al-box"><div class="al-head"><h2>Standard limits</h2><button type="button" class="al-btn" data-al-close>Close</button></div>
 <p class="muted">Enter the normal (standard) value for each item. Actual <b>${A.orange}%+</b> above standard = <b class="o">orange</b>, <b>${A.red}%+</b> above = <b class="r">red</b>. Leave a box empty to switch that alert off. If "water per colour change" / "water per glue batch" is set, PRINTING and GLUE water are checked against that day's colour changes / glue batches instead of the fixed value.</p>
 ${ALERT_TYPES.map(group).join('')}
 ${lsGet(CODE)?'':'<label class="al-row"><span>Admin Job Status code</span><input id="alCode" inputmode="numeric" maxlength="6" placeholder="6-digit code"></label>'}
 <div class="al-foot"><span id="alMsg"></span><button type="button" class="al-save" data-al-save>Save</button></div></div>`;
 document.body.appendChild(dlg);
 dlg.querySelector('[data-al-close]').onclick=()=>dlg.remove();dlg.onclick=e=>{if(e.target===dlg)dlg.remove();};
 dlg.querySelector('[data-al-save]').onclick=async e=>{const b=e.target,msg=dlg.querySelector('#alMsg');const code=lsGet(CODE)||dlg.querySelector('#alCode')?.value.trim();
  if(!/^\d{6}$/.test(code||'')){msg.textContent='Enter the admin code';return;}
  const rows=[...dlg.querySelectorAll('input[data-key]')].filter(i=>i.value.trim()!==String(i.dataset.orig??'')).map(i=>({key:i.dataset.key,label:i.dataset.label,unit:i.dataset.unit,std:i.value.trim()}));
  if(!rows.length){msg.textContent='Nothing changed';return;}
  if(rows.some(r=>r.std!==''&&!(Number(r.std)>0))){msg.textContent='Value must be greater than 0';return;}
  b.disabled=true;msg.textContent='Saving…';
  try{const r=await rpc('alert_limits_save',{p_code:code,p_rows:rows});msg.textContent='Saved ('+r.changed+' changed)';await loadLimits();setTimeout(()=>dlg.remove(),700);}
  catch(err){msg.textContent=err.message;}finally{b.disabled=false;}};}

export const ALERT_CSS=`.home-rcard.al-card-orange{box-shadow:0 0 0 2px #f08c00 inset}.home-rcard.al-card-red{box-shadow:0 0 0 2px #d32f2f inset}
.home-metric.al-orange span,.home-metric.al-orange strong{color:#c25e00!important;font-weight:800}.home-metric.al-red span,.home-metric.al-red strong{color:#c62828!important;font-weight:800}
td.al-cell-orange{background:#fff3e0!important;color:#c25e00!important;font-weight:800!important;box-shadow:inset 0 0 0 1px #f08c00}td.al-cell-red{background:#fdecea!important;color:#c62828!important;font-weight:800!important;box-shadow:inset 0 0 0 1px #d32f2f}
.al-panel{margin-bottom:14px}.al-panel.al-red-panel{border:2px solid #d32f2f}.al-panel.al-orange-panel{border:2px solid #f08c00}
.al-head{display:flex;align-items:center;gap:10px;flex-wrap:wrap;justify-content:space-between}.al-head h2{margin:0;font-size:18px}.al-head small{color:#5d6b74;flex:1}
.al-btn{border:1px solid #d5dde5;background:#fff;color:#1f2d3a;border-radius:10px;padding:7px 12px;font-weight:600;cursor:pointer}
.al-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:10px;margin-top:12px}
.al-item{border-radius:12px;padding:10px 12px;background:#eef8f1;border:1px solid #b7e1c6}.al-item span{display:block;font-size:12.5px;color:#43515a}.al-item b{display:block;font-size:19px;margin:2px 0}.al-item small{color:#5d6b74}
.al-item.al-orange{background:#fff3e0;border-color:#f08c00}.al-item.al-orange b,.al-item.al-orange small{color:#c25e00;font-weight:800}
.al-item.al-red{background:#fdecea;border-color:#d32f2f}.al-item.al-red b,.al-item.al-red small{color:#c62828;font-weight:800}
.al-dlg{position:fixed;inset:0;background:rgba(15,23,32,.45);z-index:9999;display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:24px 12px}
.al-box{background:#fff;border-radius:16px;max-width:620px;width:100%;padding:18px 20px;box-shadow:0 10px 40px rgba(0,0,0,.25)}
.al-box h3{margin:16px 0 6px;font-size:15px;color:#1f4e78}.al-box .o{color:#c25e00}.al-box .r{color:#c62828}
.al-row{display:grid;grid-template-columns:1fr 130px 70px;gap:8px;align-items:center;padding:6px 0;border-bottom:1px solid #eef1f3}.al-row small{display:block;color:#8a96a0;font-size:11px}
.al-row input{padding:7px 8px;border:1px solid #d5dde5;border-radius:8px;width:100%;box-sizing:border-box}.al-row em{font-style:normal;color:#5d6b74;font-size:12px}
.al-foot{display:flex;justify-content:flex-end;align-items:center;gap:12px;margin-top:14px}.al-save{background:#b84a0e;color:#fff;border:0;border-radius:10px;padding:9px 20px;font-weight:700;cursor:pointer}
@media(max-width:600px){.al-row{grid-template-columns:1fr 100px}.al-row em{display:none}}`;
