/* Wood Stock Statement (24-12-2026): boiler wood day-wise Opening / Received / Consumption / Closing.
   Received  = Wood Receipt entries (Gross - Tare, kanta).  Consumption = Boiler report "Fuel Consumption (kg)" (Day + Night).
   Stock points (physical count / estimate) are kept in Supabase wood_stock_anchor; days before the first point are worked back from it. */
const URL_='https://axgyeppfrcmhwrpxztvv.supabase.co/rest/v1/rpc/',KEY_='sb_publishable_fVX7S1YB3Zank8FTUmlpXg_v0nkwLCT';
const START='2026-09-01'; // earliest selectable day: Boiler reports in the portal start here
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>{const t=String(v??'').replace(/,/g,'').trim();if(!t)return null;const n=Number(t);return Number.isFinite(n)?n:null;};
const kg=v=>Math.round(Number(v)||0).toLocaleString('en-IN');
const dmy=s=>s?String(s).slice(0,10).split('-').reverse().join('-'):'';
const iso=d=>new Date(d.getTime()-d.getTimezoneOffset()*6e4).toISOString().slice(0,10);
const addDay=(s,n)=>{const d=new Date(s+'T00:00:00');d.setDate(d.getDate()+n);return iso(d);};
const DAYS=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
async function rpc(fn,body){const r=await fetch(URL_+fn,{method:'POST',headers:{apikey:KEY_,Authorization:'Bearer '+KEY_,'Content-Type':'application/json'},body:JSON.stringify(body||{})});const t=await r.text();let j=null;try{j=t?JSON.parse(t):null}catch{}if(!r.ok)throw Error((j&&(j.message||j.hint))||('Server error '+r.status));return j;}

const S={root:null,api:null,canSet:false,from:'',to:'',firstRec:'',busy:false,err:'',days:[],anchors:[],pendingTare:0,noFuel:[]};
const live=r=>r&&r.date&&!r.portalDeleted&&r.active!==false&&!/deleted|removed/i.test(String(r.status||r.reviewStatus||''));

function build(boiler,wood,anchors,end){
 const rec={},trips={},cons={};S.pendingTare=0;
 for(const r of wood.filter(live)){const f=r.fields||{},g=num(f['Gross Weight (kg)']),t=num(f['Tare Weight (kg)']);
  if(g===null||!t||t>=g){S.pendingTare++;continue;}rec[r.date]=(rec[r.date]||0)+(g-t);trips[r.date]=(trips[r.date]||0)+1;}
 const seen={};for(const r of boiler.filter(live)){const f=r.fields||{};let v=num(f['Fuel Consumption (kg)']);
  if(v===null){const d=num(f['Day Fuel (kg)']),n=num(f['Night Fuel (kg)']);if(d!==null||n!==null)v=(d||0)+(n||0);}
  if(v===null)continue;
  // one Boiler daily report per date: keep the latest saved one
  const at=String(r.at||r.updatedAt||r.createdAt||'');if(!seen[r.date]||at>=seen[r.date].at)seen[r.date]={at,v};}
 for(const d in seen)cons[d]=seen[d].v;
 const days=[];for(let d=START;d<=end;d=addDay(d,1))days.push({d,rec:rec[d]||0,trips:trips[d]||0,cons:cons[d],hasFuel:cons[d]!==undefined});
 const A={};anchors.forEach(a=>A[String(a.day).slice(0,10)]=a);
 const first=days.findIndex(x=>A[x.d]);
 if(first<0){days.forEach(x=>{x.open=null;x.close=null;});return days;}
 // forward from the first stock point (a later stock point resets the chain and shows the difference)
 let o=null;for(let i=first;i<days.length;i++){const x=days[i],a=A[x.d];
  if(a){const set=Number(a.opening_kg);x.adj=o===null?null:set-o;x.anchor=a;o=set;}
  x.open=o;x.close=o+x.rec-(x.cons||0);o=x.close;}
 // backward before the first stock point
 for(let i=first-1;i>=0;i--){const x=days[i];x.close=days[i+1].open;x.open=x.close-x.rec+(x.cons||0);}
 return days;}

function draw(){const el=S.root;if(!el)return;
 if(!S.from&&S.firstRec)S.from=S.firstRec; // open on the first Wood Receipt day
 const L=S.days.filter(x=>x.d>=S.from&&x.d<=S.to),T=L.reduce((a,x)=>({rec:a.rec+x.rec,trips:a.trips+x.trips,cons:a.cons+(x.cons||0)}),{rec:0,trips:0,cons:0});
 const fuelDays=S.days.filter(x=>x.hasFuel).slice(-7),avg=fuelDays.length?fuelDays.reduce((a,x)=>a+x.cons,0)/fuelDays.length:0;
 const lastC=S.days.length?S.days[S.days.length-1].close:null,miss=L.filter(x=>!x.hasFuel&&x.d<iso(new Date())&&new Date(x.d+'T00:00:00').getDay()!==0).length;
 const early=!!S.firstRec&&L.length>0&&L[0].d<S.firstRec;
 const k=(v,l,c)=>`<div class="kpi"${c?` style="border-top-color:${c}"`:''}><b>${v}</b><small>${l}</small></div>`;
 el.innerHTML=`<style>
 .wss .bar{display:flex;flex-wrap:wrap;gap:8px;align-items:end;margin:8px 0}.wss .bar label{display:flex;flex-direction:column;font-size:12px;color:#607d8b}
 .wss .kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin:10px 0}
 .wss .kpi{background:#fff;border:1px solid #e0e6ea;border-top:3px solid #6d4c41;border-radius:12px;padding:10px}.wss .kpi b{display:block;font-size:20px;color:#4e342e}.wss .kpi small{color:#607d8b}
 .wss table{width:100%;border-collapse:collapse;font-size:13px}.wss th,.wss td{padding:6px 8px;border-bottom:1px solid #eceff1;text-align:left}
 .wss th{background:#4e342e;color:#fff;font-size:12px}.wss .n{text-align:right;white-space:nowrap}.wss tr.sun td{background:#fffde7}.wss tr.anc td{background:#e8f5e9}
 .wss tfoot td{font-weight:700;background:#efebe9}.wss .muted{color:#78909c;font-size:12px}.wss .neg{color:#c62828;font-weight:700}.wss .warn{color:#e65100}
 </style><div class="wss"><div class="card"><h2>Wood Stock Statement</h2>
 <p class="muted">Boiler wood (fuel) day-wise. Received = Wood Receipt entries (kanta Gross − Tare). Consumption = Boiler report Total Fuel Consumption (Day + Night). Closing = Opening + Received − Consumption; it becomes next day's Opening. Sundays with no Boiler entry are boiler off. Any other day without a Boiler entry shows Pending and counts as 0 consumption until the Boiler report is added. Green rows are stock points (physical count / estimate); days before the first stock point are worked back from it.</p>
 <div class="bar"><label>From<input type="date" id="wF" value="${S.from}" min="${START}"></label><label>To<input type="date" id="wT" value="${S.to}" min="${START}"></label>
 <button type="button" class="pri" id="wGo">${S.busy?'Loading…':'Show'}</button><button type="button" class="secondary" id="wCsv">Download Excel (CSV)</button><button type="button" class="secondary" id="wPdf">Print / PDF</button>
 ${S.canSet?'<button type="button" class="secondary" id="wSet">Set stock (physical count)</button>':''}</div>
 ${S.err?`<p style="color:#c62828">${esc(S.err)}</p>`:''}
 <div class="kpis">${k(lastC===null?'—':kg(lastC)+' kg','Stock now (closing)')}${k(avg?kg(avg)+' kg':'—','Avg use / day (last 7 entries)')}${k(avg&&lastC!==null?(lastC/avg).toFixed(1)+' days':'—','Stock will last',lastC!==null&&avg&&lastC/avg<3?'#c62828':'')}${k(kg(T.rec)+' kg','Received ('+T.trips+' trips)')}${k(kg(T.cons)+' kg','Consumed')}</div>
 ${S.pendingTare?`<p class="warn">⚠ ${S.pendingTare} Wood Receipt trip(s) have no Tare weight yet — not counted in Received until Tare is added (use Correct in Wood Receipt).</p>`:''}
 ${miss?`<p class="muted">${miss} day(s) have a pending Boiler entry — counted as 0 consumption for now. Add the Boiler report to correct the stock.</p>`:''}
 ${early?`<p class="warn">⚠ No Wood Receipt is entered before ${dmy(S.firstRec)}. For those days Opening / Closing is only consumption added back, so it shows more than the real stock. Enter the older slips in Wood Receipt and it corrects itself.</p>`:''}
 <div class="table-wrap"><table><thead><tr><th>Date</th><th>Day</th><th class="n">Opening (kg)</th><th class="n">Received (kg)</th><th class="n">Trips</th><th class="n">Consumption (kg)</th><th class="n">Closing (kg)</th><th>Note</th></tr></thead><tbody>
 ${L.map(x=>{const wd=new Date(x.d+'T00:00:00').getDay();return `<tr class="${x.anchor?'anc':wd===0?'sun':''}"><td>${dmy(x.d)}</td><td>${DAYS[wd]}</td><td class="n">${x.open===null?'—':kg(x.open)}</td><td class="n">${x.rec?kg(x.rec):'–'}</td><td class="n">${x.trips||''}</td><td class="n">${x.hasFuel?kg(x.cons):'<span class="muted">'+(wd===0?'Boiler off (Sunday)':'Pending')+'</span>'}</td><td class="n ${x.close<0?'neg':''}">${x.close===null?'—':kg(x.close)}</td><td class="muted">${x.anchor?'Stock point: '+kg(x.anchor.opening_kg)+' kg'+(x.anchor.note?' — '+esc(x.anchor.note):'')+(x.adj?` (difference ${x.adj>0?'+':''}${kg(x.adj)} kg)`:''):''}</td></tr>`;}).join('')}
 </tbody><tfoot><tr><td colspan="2">Total (${L.length} days)</td><td class="n">${L.length&&L[0].open!==null?kg(L[0].open):''}</td><td class="n">${kg(T.rec)}</td><td class="n">${T.trips}</td><td class="n">${kg(T.cons)}</td><td class="n">${L.length&&L[L.length-1].close!==null?kg(L[L.length-1].close):''}</td><td></td></tr></tfoot></table></div>
 ${!S.anchors.length&&!S.busy?'<p class="warn">No stock point set yet — Opening/Closing cannot be worked out.</p>':''}
 </div></div>`;
 const $=s=>el.querySelector(s);
 $('#wGo').onclick=()=>{S.from=$('#wF').value||S.firstRec||START;S.to=$('#wT').value||S.to;if(S.from<START)S.from=START;draw();};
 $('#wCsv').onclick=()=>csv(L);$('#wPdf').onclick=()=>pdf(L,T,lastC,avg);
 if($('#wSet'))$('#wSet').onclick=setStock;}

async function setStock(){const day=prompt('Stock point date (YYYY-MM-DD) — the stock in the yard at the START of this day:',iso(new Date()));if(!day)return;
 if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||day<START){alert('Date must be YYYY-MM-DD, from '+dmy(START)+'.');return;}
 const v=prompt('Wood stock in the yard at the start of '+dmy(day)+' (kg).\nLeave empty to remove the stock point of this date.','');if(v===null)return;
 const note=v.trim()?(prompt('How was it found? (e.g. physical count, 7 tractor loads estimate)','')||''):'';
 try{await rpc('wood_anchor_set',{p_day:day,p_kg:v.trim()?Number(v.replace(/,/g,'')):null,p_note:note,p_by:''});await load();}catch(e){alert('Could not save: '+e.message);}}

function csv(L){const q=v=>'"'+String(v??'').replace(/"/g,'""')+'"';const R=[['Date','Day','Opening (kg)','Received (kg)','Trips','Consumption (kg)','Closing (kg)','Note'].map(q).join(',')];
 L.forEach(x=>R.push([dmy(x.d),DAYS[new Date(x.d+'T00:00:00').getDay()],x.open===null?'':Math.round(x.open),Math.round(x.rec),x.trips,x.hasFuel?Math.round(x.cons):new Date(x.d+'T00:00:00').getDay()===0?'Off (Sun)':'Pending',x.close===null?'':Math.round(x.close),x.anchor?'Stock point '+x.anchor.opening_kg+' kg '+(x.anchor.note||''):''].map(q).join(',')));
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+R.join('\n')],{type:'text/csv'}));a.download=`wood_stock_${S.from}_${S.to}.csv`;a.click();}

function pdf(L,T,lastC,avg){if(!L.length){alert('Nothing to print.');return;}
 const K=(v,l,c)=>`<div class="k"><b${c?' style="color:'+c+'"':''}>${v}</b><span>${l}</span></div>`,last=lastC!==null&&lastC!==undefined&&avg?lastC/avg:null;
 const kp=`<div class="ks">${K(lastC===null||lastC===undefined?'\u2014':kg(lastC)+' kg','Stock now (closing)')}${K(avg?kg(avg)+' kg':'\u2014','Avg use / day (last 7 entries)')}${K(last!==null?last.toFixed(1)+' days':'\u2014','Stock will last',last!==null&&last<3?'#c62828':'')}${K(kg(T.rec)+' kg','Received ('+T.trips+' trips)')}${K(kg(T.cons)+' kg','Consumed')}</div>`;
 const rows=L.map(x=>{const wd=new Date(x.d+'T00:00:00').getDay();return `<tr${wd===0?' class="sun"':''}${x.anchor?' class="anc"':''}><td>${dmy(x.d)}</td><td>${DAYS[wd]}</td><td class="n">${x.open===null?'':kg(x.open)}</td><td class="n">${x.rec?kg(x.rec):'–'}</td><td class="n">${x.trips||''}</td><td class="n">${x.hasFuel?kg(x.cons):(wd===0?'Off (Sun)':'Pending')}</td><td class="n">${x.close===null?'':kg(x.close)}</td></tr>`;}).join('');
 const h=`<!doctype html><html><head><meta charset="utf-8"><title>Wood Stock Statement ${dmy(S.from)} to ${dmy(S.to)}</title><style>@page{size:A4;margin:12mm}body{font-family:Arial;font-size:11px}h1{font-size:16px;margin:2px 0}table{width:100%;border-collapse:collapse;margin-top:8px}th,td{border:1px solid #888;padding:4px 6px}th{background:#4e342e;color:#fff}.n{text-align:right}tr.sun td{background:#fffde7}tr.anc td{background:#e8f5e9}tfoot td{font-weight:700;background:#efebe9}.ks{display:flex;gap:6px;margin:8px 0 2px}.k{flex:1;border:1px solid #bbb;border-top:3px solid #6d4c41;border-radius:6px;padding:6px 8px}.k b{display:block;font-size:14px;color:#4e342e}.k span{font-size:9.5px;color:#555}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}</style></head><body>
 <b>STARISH AUTOPAC PVT LTD</b><h1>Boiler Wood Stock Statement</h1><div>${dmy(S.from)} to ${dmy(S.to)} · Received ${kg(T.rec)} kg (${T.trips} trips) · Consumed ${kg(T.cons)} kg</div>
 ${kp}<table><thead><tr><th>Date</th><th>Day</th><th>Opening (kg)</th><th>Received (kg)</th><th>Trips</th><th>Consumption (kg)</th><th>Closing (kg)</th></tr></thead><tbody>${rows}</tbody>
 <tfoot><tr><td colspan="2">Total</td><td class="n">${L[0].open===null?'':kg(L[0].open)}</td><td class="n">${kg(T.rec)}</td><td class="n">${T.trips}</td><td class="n">${kg(T.cons)}</td><td class="n">${L[L.length-1].close===null?'':kg(L[L.length-1].close)}</td></tr></tfoot></table>
 <p style="font-size:9px;color:#555">Received = Wood Receipt (kanta net). Consumption = Boiler report fuel (Day + Night). Green = stock point (physical count / estimate).</p></body></html>`;
 const w=window.open('','_blank');if(w){w.document.write(h);w.document.close();setTimeout(()=>{w.focus();w.print();},400);}}

async function load(){S.busy=true;S.err='';draw();
 try{const end=iso(new Date()),q=type=>S.api('exportReports',{from:START,to:end,type,shift:'All',review:'All statuses',includeHistory:false});
  const [b,w,a]=await Promise.all([q('Boiler'),q('Wood Receipt'),rpc('wood_anchor_list',{})]);
  S.anchors=a||[];S.firstRec=((w&&w.reports)||[]).filter(live).map(r=>r.date).filter(d=>d>=START&&d<=end).sort()[0]||'';
  S.days=build((b&&b.reports)||[],(w&&w.reports)||[],S.anchors,end);}
 catch(e){S.err='Could not load: '+e.message;}
 S.busy=false;draw();}

export function mountWoodStock(el,opt){S.root=el;S.api=opt.api;S.canSet=!!opt.canSet;if(!S.to)S.to=iso(new Date());draw();load();}
export const _test={build,S};
