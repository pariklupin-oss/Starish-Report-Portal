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
 ['GLUE_KGTON','Glue Consumption','Glue consumption','kg/ton'],['GLUE_STARCH','Glue Consumption','Starch issued','kg/day']];

const A={limits:{},orange:10,red:25,loaded:false,onChange:null,summary:null,isAdmin:()=>false,changeover:()=>undefined};
try{const c=JSON.parse(lsGet(CACHE)||'null');if(c&&c.limits){A.limits=c.limits;A.orange=c.orange||10;A.red=c.red||25;}}catch{}

export async function loadLimits(){try{const d=await rpc('alert_limits_get');const before=JSON.stringify(A.limits);A.limits=d.limits||{};A.orange=d.orange||10;A.red=d.red||25;A.loaded=true;lsSet(CACHE,JSON.stringify({limits:A.limits,orange:A.orange,red:A.red}));if(before!==JSON.stringify(A.limits))A.onChange&&A.onChange();}catch{}}
export function initAlerts(o){Object.assign(A,o);loadLimits();}

const lead=s=>{const m=String(s??'').replace(/,/g,'').match(/-?\d+(?:\.\d+)?/);return m?Number(m[0]):NaN;};
const n=v=>v===''||v===null||v===undefined?NaN:Number(v);
// Per-day (or ratio) actual values for each limit key, from the reports in the selected dates.
function actuals(type,entries){const out={};
 if(type==='Boiler'){const days={};
  for(const r of entries.filter(r=>r.type==='Boiler'&&!r.portalDeleted&&r.active!==false)){const f=r.fields||{},d=days[r.date]=days[r.date]||{w:0,f:0,s:0,wn:0,fn:0,sn:0};
   let w=n(f['Water Consumption (litres)']);if(!Number.isFinite(w))w=n(f['Steam Consumption (kg)']);const fu=n(f['Fuel Consumption (kg)']),st=n(f['Steam Consumption (kg)']);
   if(Number.isFinite(w)){d.w+=w;d.wn++;}if(Number.isFinite(fu)){d.f+=fu;d.fn++;}if(Number.isFinite(st)){d.s+=st;d.sn++;}}
  const avg=(k,c)=>{const v=Object.values(days).filter(d=>d[c]>0);return v.length?{v:v.reduce((a,d)=>a+d[k],0)/v.length,days:v.length}:null;};
  out.B_WATER=avg('w','wn');out.B_FUEL=avg('f','fn');out.B_STEAM=avg('s','sn');}
 else if(type==='Water Meter'&&A.summary){for(const m of A.summary('Water Meter',entries)){const mm=String(m.label).match(/^(\w+) average \(litres\/day\)$/);if(!mm)continue;const v=lead(m.value),dm=String(m.value).match(/\((\d+) valid/);if(Number.isFinite(v))out['WM_'+mm[1]]={v,days:dm?Number(dm[1]):null};}}
 else if(type==='Glue Consumption'&&A.summary){const ms=A.summary('Glue Consumption',entries,A.changeover());const g=ms.find(m=>m.label==='Glue consumption'),s=ms.find(m=>m.label==='Starch issued'),md=ms.find(m=>m.label==='Matched days');
  const kt=lead(g?.value);if(Number.isFinite(kt))out.GLUE_KGTON={v:kt,days:null};
  const total=lead(String(md?.value||'').split('/')[1]),st=lead(s?.value);if(Number.isFinite(st)&&total>0)out.GLUE_STARCH={v:st/total,days:total};}
 return out;}

// List of alerts for one report type: [{key,label,unit,v,std,pct,lvl:'red'|'orange'|'ok'}]
export function alertsFor(type,entries){if(!ALERT_TYPES.includes(type))return [];let act;try{act=actuals(type,entries||[]);}catch{return [];}
 return LIMIT_DEFS.filter(d=>d[1]===type).map(([key,,label,unit])=>{const a=act[key],std=Number(A.limits[key]?.std);if(!a||!(std>0))return null;
  const pct=(a.v-std)/std*100,lvl=pct>=A.red?'red':pct>=A.orange?'orange':'ok';return {key,label,unit,v:a.v,days:a.days,std,pct,lvl};}).filter(Boolean)
  .sort((x,y)=>y.pct-x.pct);}
export const worst=list=>list.some(a=>a.lvl==='red')?'red':list.some(a=>a.lvl==='orange')?'orange':'';
const vtxt=a=>fmt(a.v,a.unit==='kg/ton'?2:0)+' '+a.unit;
// Small lines for a home card (only alerts above the limit).
export function cardAlertLines(type,entries,max=2){const l=alertsFor(type,entries).filter(a=>a.lvl!=='ok');
 return l.slice(0,max).map(a=>`<span class="home-metric al-${a.lvl}"><span>⚠ ${esc(a.label)}</span><strong>${esc(vtxt(a))} (+${fmt(a.pct,0)}%)</strong></span>`).join('')+(l.length>max?`<span class="home-metric al-${worst(l)}"><span>+${l.length-max} more alert${l.length-max>1?'s':''}</span><strong></strong></span>`:'');}
// Full panel for the report page.
export function reportAlertPanel(type,entries){if(!ALERT_TYPES.includes(type))return '';const l=alertsFor(type,entries),defs=LIMIT_DEFS.filter(d=>d[1]===type),set=defs.filter(d=>Number(A.limits[d[0]]?.std)>0).length;
 const btn=A.isAdmin()?'<button type="button" class="al-btn" data-al-edit>⚙ Standard limits</button>':'';
 if(!set)return `<section class="card al-panel"><div class="al-head"><h2>Consumption alerts</h2>${btn}</div><p class="muted">${A.isAdmin()?'Abhi koi standard set nahi hai. "Standard limits" me value daaliye.':'Standard limits abhi set nahi hui hain.'}</p></section>`;
 const w=worst(l);
 return `<section class="card al-panel ${w?'al-'+w+'-panel':''}"><div class="al-head"><h2>Consumption alerts</h2><small>Orange = standard se ${A.orange}%+ zyada · Red = ${A.red}%+ zyada</small>${btn}</div>
 <div class="al-grid">${l.map(a=>`<div class="al-item al-${a.lvl}"><span>${esc(a.label)}</span><b>${esc(vtxt(a))}</b><small>Standard ${esc(fmt(a.std,a.unit==='kg/ton'?2:0))} · ${a.pct>=0?'+':''}${fmt(a.pct,1)}%${a.days&&a.unit.endsWith('/day')?' · avg of '+a.days+' day'+(a.days>1?'s':''):''}</small></div>`).join('')||'<p class="muted">Is period me data nahi hai.</p>'}</div></section>`;}

// Admin editor for standard values.
export function openLimitsEditor(){const old=document.getElementById('alDlg');if(old)old.remove();
 const dlg=document.createElement('div');dlg.id='alDlg';dlg.className='al-dlg';
 const group=t=>`<h3>${esc(t)}</h3>`+LIMIT_DEFS.filter(d=>d[1]===t).map(([key,,label,unit])=>{const L=A.limits[key];return `<label class="al-row"><span>${esc(label)}<small>${L?.by?'Last: '+esc(L.by)+' · '+esc(new Date(L.at).toLocaleDateString('en-IN')):''}</small></span><input type="number" min="0" step="any" data-key="${key}" data-label="${esc(label)}" data-unit="${esc(unit)}" value="${L?.std??''}" placeholder="not set"><em>${esc(unit)}</em></label>`;}).join('');
 dlg.innerHTML=`<div class="al-box"><div class="al-head"><h2>Standard limits</h2><button type="button" class="al-btn" data-al-close>Close</button></div>
 <p class="muted">Har cheez ka normal (standard) value daaliye. Actual value standard se <b>${A.orange}%+</b> zyada = <b class="o">orange</b>, <b>${A.red}%+</b> zyada = <b class="r">red</b>. Khali chhodne par us cheez ka alert band rahega.</p>
 ${ALERT_TYPES.map(group).join('')}
 ${lsGet(CODE)?'':'<label class="al-row"><span>Admin Job Status code</span><input id="alCode" inputmode="numeric" maxlength="6" placeholder="6-digit code"></label>'}
 <div class="al-foot"><span id="alMsg"></span><button type="button" class="al-save" data-al-save>Save</button></div></div>`;
 document.body.appendChild(dlg);
 dlg.querySelector('[data-al-close]').onclick=()=>dlg.remove();dlg.onclick=e=>{if(e.target===dlg)dlg.remove();};
 dlg.querySelector('[data-al-save]').onclick=async e=>{const b=e.target,msg=dlg.querySelector('#alMsg');const code=lsGet(CODE)||dlg.querySelector('#alCode')?.value.trim();
  if(!/^\d{6}$/.test(code||'')){msg.textContent='Admin code daaliye';return;}
  const rows=[...dlg.querySelectorAll('input[data-key]')].map(i=>({key:i.dataset.key,label:i.dataset.label,unit:i.dataset.unit,std:i.value.trim()}));
  if(rows.some(r=>r.std!==''&&!(Number(r.std)>0))){msg.textContent='Value 0 se zyada honi chahiye';return;}
  b.disabled=true;msg.textContent='Saving…';
  try{const r=await rpc('alert_limits_save',{p_code:code,p_rows:rows});msg.textContent='Saved ('+r.changed+' changed)';await loadLimits();setTimeout(()=>dlg.remove(),700);}
  catch(err){msg.textContent=err.message;}finally{b.disabled=false;}};}

export const ALERT_CSS=`.home-rcard.al-card-orange{box-shadow:0 0 0 2px #f08c00 inset}.home-rcard.al-card-red{box-shadow:0 0 0 2px #d32f2f inset}
.home-metric.al-orange span,.home-metric.al-orange strong{color:#c25e00!important;font-weight:800}.home-metric.al-red span,.home-metric.al-red strong{color:#c62828!important;font-weight:800}
.al-panel{margin-bottom:14px}.al-panel.al-red-panel{border:2px solid #d32f2f}.al-panel.al-orange-panel{border:2px solid #f08c00}
.al-head{display:flex;align-items:center;gap:10px;flex-wrap:wrap;justify-content:space-between}.al-head h2{margin:0;font-size:18px}.al-head small{color:#5d6b74;flex:1}
.al-btn{border:1px solid #d5dde5;background:#fff;border-radius:10px;padding:7px 12px;font-weight:600;cursor:pointer}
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
