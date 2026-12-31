/* Printing Water Analysis (27-12-2026): PRINTING meter water against printing colour changes, day wise and month wise.
   Water   = Water Meter entries of the PRINTING meter, on the day the water was used (see water-day.js).
   Changes = "Colour Changes" of all Printing Production shift reports of that day.
   Standard = colour changes x "PRINTING water per colour change" from Standard limits. Nothing is saved from here. */
import {waterByUseDay} from './water-day.js?v=1';
const URL_='https://axgyeppfrcmhwrpxztvv.supabase.co/rest/v1/rpc/',KEY_='sb_publishable_fVX7S1YB3Zank8FTUmlpXg_v0nkwLCT';
const START='2026-08-01';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>{const t=String(v??'').replace(/,/g,'').trim();if(!t)return null;const n=Number(t);return Number.isFinite(n)?n:null;};
const f0=v=>v===null||v===undefined||!Number.isFinite(v)?'–':Math.round(v).toLocaleString('en-IN');
const sg=v=>v===null?'–':(v>0?'+':'')+f0(v);
const dmy=s=>s?s.split('-').reverse().join('-'):'';
const today=()=>new Date(Date.now()+5.5*3600e3).toISOString().slice(0,10);
const addDay=(s,n)=>{const d=new Date(s+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
const wday=s=>new Date(s+'T00:00:00Z').getUTCDay();
const DAYS=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'],MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const mName=m=>MON[Number(m.slice(5))-1]+' '+m.slice(0,4);
const live=r=>r&&r.date&&!r.portalDeleted&&r.active!==false&&!/deleted|removed/i.test(String(r.status||''));
const S={root:null,api:null,view:'day',from:'',to:'',busy:false,loaded:false,err:'',days:[],per:60,orange:10,red:25};
const level=p=>p===null?'':p>=S.red?'red':p>=S.orange?'orange':'ok';

// One line per calendar day. ok=true only when water and colour changes are both usable, so totals compare like with like.
export function buildDays(water,printing,per,end){
 const W={},seen=new Set();
 for(const r of waterByUseDay(water.filter(live),[],START,end)){if(String(r.fields?.['Meter Name']||'').trim().toUpperCase()!=='PRINTING')continue;
  const a=num(r.fields['Opening Reading']),b=num(r.fields['Closing Reading']);const w=W[r.date]=W[r.date]||{v:0,bad:false};
  if(a===null||b===null||b<a){w.bad=true;continue;}
  const k=r.date+'|'+a+'|'+b;if(seen.has(k))continue;seen.add(k);w.v+=(b-a)*10;} // same reading saved twice counts once
 const P={};
 for(const r of printing.filter(live)){const f=r.fields||{},p=P[r.date]=P[r.date]||{cc:0,n:0,jobs:0,miss:[],odd:[]},name=String(f['Machine / Process']||'').replace(/ MACHINE$/i,'')+' '+(r.shift||'');
  const c=num(f['Colour Changes']),j=num(f['Number of Jobs']),q=num(f['Actual Quantity']);p.n++;p.jobs+=j||0;
  if(c===null)p.miss.push(name);else p.cc+=c;
  // Doubtful shift entry: quantity far too small for the jobs (15 jobs, quantity 2), or 8+ jobs with no colour change at all.
  if((j>=2&&q!==null&&q<j*10)||(j>=8&&c===0))p.odd.push(name);}
 const out=[];
 for(let d=START;d<=end;d=addDay(d,1)){const w=W[d],p=P[d],x={d,water:w&&!w.bad?w.v:null,cc:p?p.cc:null,jobs:p?p.jobs:null,std:null,diff:null,pct:null,per:null,ok:false,note:'',closed:false};
  if(!p&&(!w||(!w.bad&&w.v<=50))&&(w||wday(d)===0)){x.closed=true;x.note='Closed';}
  else if(w&&w.bad)x.note='Check meter reading';
  else if(!w)x.note=d>=addDay(end,-1)?'Water reading pending':'Water reading missing';
  else if(!p)x.note='Printing report missing';
  else if(p.odd.length)x.note='Check entry: '+p.odd.join(', ');
  else if(p.miss.length)x.note='Colour change blank: '+p.miss.join(', ');
  else if(!p.cc)x.note='No colour change entered';
  if(p&&p.cc>0&&per>0)x.std=p.cc*per;
  if(!x.note&&x.std){x.ok=true;x.diff=x.water-x.std;x.pct=x.diff/x.std*100;x.per=x.water/x.cc;}
  out.push(x);}
 return out;}
export function totals(list){const ok=list.filter(x=>x.ok),run=list.filter(x=>x.water!==null&&x.water>50),s=k=>ok.reduce((a,x)=>a+x[k],0),t={days:ok.length,cc:s('cc'),std:s('std'),water:s('water'),run:run.length,all:run.reduce((a,x)=>a+x.water,0),high:ok.filter(x=>x.pct>=S.orange).length,left:list.filter(x=>!x.ok&&!x.closed).length};
 t.diff=t.days?t.water-t.std:null;t.pct=t.std?t.diff/t.std*100:null;t.per=t.cc?t.water/t.cc:null;t.avg=t.run?t.all/t.run:null;return t;}
export function months(days){const g={};for(const x of days)(g[x.d.slice(0,7)]=g[x.d.slice(0,7)]||[]).push(x);return Object.keys(g).sort().map(m=>({m,...totals(g[m])}));}

function chart(rows){if(!rows.length)return '';const H=210,top=14,bot=34,left=48,step=Math.max(26,Math.min(90,760/rows.length)),w=left+rows.length*step+10,max=Math.max(...rows.map(r=>Math.max(r.std||0,r.water||0)),1);
 const mag=10**Math.floor(Math.log10(max/4)),unit=[1,2,2.5,5,10].map(k=>k*mag).find(k=>k*4>=max),y=v=>top+(H-top-bot)*(1-v/(unit*4)),b=Math.min(22,step*.36);
 let s='';for(let i=0;i<=4;i++)s+=`<line x1="${left}" x2="${w}" y1="${y(i*unit)}" y2="${y(i*unit)}" stroke="#e6ecef"/><text x="${left-6}" y="${y(i*unit)+4}" text-anchor="end">${f0(i*unit)}</text>`;
 rows.forEach((r,i)=>{const cx=left+i*step+step/2,col=r.lvl==='red'?'#c62828':r.lvl==='orange'?'#ef8e00':r.out?'#a9cbe0':'#1976a8',bar=(v,x,c)=>v?`<rect x="${x}" y="${y(v)}" width="${b}" height="${y(0)-y(v)}" rx="2" fill="${c}"/>`:'';
  s+=`<g><title>${esc(r.tip)}</title><rect x="${cx-step/2}" y="${top}" width="${step}" height="${H-top-bot}" fill="transparent"/>${bar(r.std,cx-b-1,'#b8c4cc')}${bar(r.water,cx+1,col)}</g><text x="${cx}" y="${H-14}" text-anchor="middle">${esc(r.lab)}</text>`;});
 return `<div class="pw-ch"><svg viewBox="0 0 ${w} ${H}" width="${w}" height="${H}" role="img" aria-label="Standard and actual printing water">${s}</svg></div><div class="pw-lg"><i style="background:#b8c4cc"></i>Standard <i style="background:#1976a8"></i>Actual <i style="background:#ef8e00"></i>${S.orange}%+ above <i style="background:#c62828"></i>${S.red}%+ above${S.view==='day'?' <i style="background:#a9cbe0"></i>Left out of totals':''}</div>`;}

const DH=['Date','Day','Colour changes','Standard (L)','Actual (L)','Difference (L)','Difference %','L per change','Note'],MH=['Month','Days compared','Colour changes','Standard (L)','Actual (L)','Difference (L)','Difference %','L per change','Avg / day (L)','High days','Left out'];
const pc=v=>v===null?'–':(v>0?'+':'')+v.toFixed(0)+'%';
const dayCells=x=>[dmy(x.d),DAYS[wday(x.d)],x.cc===null?'–':x.cc,f0(x.std),f0(x.water),sg(x.diff),pc(x.pct),f0(x.per),x.note];
const monCells=x=>[mName(x.m),x.days,x.cc,f0(x.std),f0(x.water),sg(x.diff),pc(x.pct),f0(x.per),f0(x.avg),x.high,x.left];
function model(){const L=S.days.filter(x=>x.d>=S.from&&x.d<=S.to),T=totals(L);
 if(S.view==='month'){const M=months(L);return {L,T,head:MH,rows:M.map(x=>({c:monCells(x),lvl:level(x.pct),m:x.m})),foot:['Total',...monCells({m:'2026-01',...T}).slice(1)],ch:M.filter(x=>x.days).map(x=>({lab:mName(x.m),std:x.std,water:x.water,lvl:level(x.pct),tip:`${mName(x.m)}: ${x.cc} colour changes, standard ${f0(x.std)} L, actual ${f0(x.water)} L (${x.days} days)`}))};}
 return {L,T,head:DH,rows:L.map(x=>({c:dayCells(x),lvl:level(x.pct),closed:x.closed,out:!x.ok&&!x.closed})),foot:['Total','('+T.days+' days)',T.cc,f0(T.std),f0(T.water),sg(T.diff),pc(T.pct),f0(T.per),T.left?T.left+' day'+(T.left===1?'':'s')+' left out':''],
  ch:L.filter(x=>x.water>50||x.std).map(x=>({lab:x.d.slice(8)+(L.length>31?'/'+x.d.slice(5,7):''),std:x.std,water:x.water,out:!x.ok,lvl:level(x.pct),tip:`${dmy(x.d)}: ${x.cc??'no'} colour changes, standard ${f0(x.std)} L, actual ${f0(x.water)} L${x.note?' · '+x.note:''}`}))};}
const isNum=(i)=>S.view==='month'?i>0:i>1&&i<8;

function draw(){const el=S.root;if(!el)return;const {T,head,rows,foot,ch}=model(),mons=[...new Set(S.days.map(x=>x.d.slice(0,7)))].reverse();
 const k=(v,l,c)=>`<div class="pw-k ${c||''}"><b>${v}</b><small>${l}</small></div>`,lv=level(T.pct);
 el.innerHTML=`<style>.pw .bar{display:flex;flex-wrap:wrap;gap:8px;align-items:end;margin:10px 0}.pw .bar label{display:flex;flex-direction:column;font-size:12px;color:#5d6b74}
 .pw .seg{display:inline-flex;border:1px solid #1f5e80;border-radius:10px;overflow:hidden}.pw .seg button{border:0;border-radius:0;background:#fff;color:#1f5e80;padding:9px 16px;font-weight:700;cursor:pointer;margin:0;box-shadow:none}.pw .seg button.on{background:#1f5e80;color:#fff}
 .pw-ks{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin:10px 0}.pw-k{background:#fff;border:1px solid #e0e6ea;border-radius:12px;padding:10px}.pw-k b{display:block;font-size:20px;color:#1f3a4d}.pw-k small{color:#5d6b74}
 .pw-k.ok b{color:#1b7a3d}.pw-k.orange b{color:#b85c00}.pw-k.red b{color:#c62828}.pw-ch{overflow-x:auto;margin-top:8px}.pw-ch text{font-size:11px;fill:#5d6b74}.pw-lg{font-size:12px;color:#5d6b74;margin:4px 0 12px}.pw-lg i{display:inline-block;width:11px;height:11px;border-radius:3px;margin:0 4px 0 10px;vertical-align:-1px}
 .pw table{width:100%;border-collapse:collapse;font-size:13px}.pw th,.pw td{padding:7px 8px;border-bottom:1px solid #eceff1;text-align:left}.pw th{background:#1f3a4d;color:#fff;font-size:12px}.pw .n,.pw td:first-child{white-space:nowrap}.pw .n{text-align:right}
 .pw tr.closed td{color:#8a96a0;background:#fafafa}.pw tr.out td{background:#fff9e6}.pw td.red{color:#c62828;font-weight:700}.pw td.orange{color:#b85c00;font-weight:700}.pw td.ok{color:#1b7a3d}.pw tfoot td{font-weight:700;background:#e8eef2}.pw .muted{color:#5d6b74;font-size:12.5px}.pw a{color:#1f5e80;font-weight:700;cursor:pointer;text-decoration:underline}</style>
 <div class="pw"><div class="card"><h2>Printing Water Analysis</h2>
 <p class="muted">Printing water compared with colour changes. Standard = colour changes × ${f0(S.per)} L. Water is shown on the day it was used (next morning's reading). Days with a missing or doubtful entry are marked yellow and left out of the totals.</p>
 <div class="bar"><span class="seg"><button type="button" data-v="day" class="${S.view==='day'?'on':''}">Day wise</button><button type="button" data-v="month" class="${S.view==='month'?'on':''}">Month wise</button></span>
 <label>Month<select id="pwM"><option value="">Choose</option>${mons.map(m=>`<option value="${m}" ${S.from===m+'-01'&&S.to.slice(0,7)===m?'selected':''}>${mName(m)}</option>`).join('')}</select></label>
 <label>From<input type="date" id="pwF" value="${S.from}" min="${START}" max="${today()}"></label><label>To<input type="date" id="pwT" value="${S.to}" min="${START}" max="${today()}"></label>
 <button type="button" id="pwGo">Show</button><button type="button" class="secondary" id="pwC">Download Excel (CSV)</button><button type="button" class="secondary" id="pwP">Print / PDF</button></div>
 ${S.err?`<p style="color:#c62828">${esc(S.err)}</p>`:''}
 ${!S.loaded?`<p class="muted">${S.busy?'Loading records…':'No data loaded.'}</p>`:`<div class="pw-ks">${k(f0(T.water)+' L','Actual water ('+T.days+' days compared)')}${k(f0(T.std)+' L','Standard for '+T.cc+' colour changes')}${k(sg(T.diff)+' L','Difference '+(T.pct===null?'':pc(T.pct)),lv)}${k(f0(T.per)+' L','Water per colour change',level(T.per===null?null:(T.per-S.per)/S.per*100))}${k(f0(T.avg)+' L','Average per running day')}${k(T.high,'Days above standard ('+S.orange+'%+)')}</div>
 ${chart(ch)}<div class="table-wrap"><table><thead><tr>${head.map((h,i)=>`<th class="${isNum(i)?'n':''}">${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr class="${r.closed?'closed':r.out?'out':''}">${r.c.map((c,i)=>`<td class="${isNum(i)?'n':''} ${i===5||i===6?r.lvl:''}">${r.m&&!i?`<a data-m="${r.m}" title="Open day wise">${esc(c)}</a>`:esc(c)}</td>`).join('')}</tr>`).join('')||`<tr><td colspan="${head.length}">No days in this range.</td></tr>`}</tbody><tfoot><tr>${foot.map((c,i)=>`<td class="${isNum(i)?'n':''}">${esc(c)}</td>`).join('')}</tr></tfoot></table></div>`}</div></div>`;
 const $=q=>el.querySelector(q),setMonth=m=>{const e=addDay(addDay(m+'-28',4).slice(0,7)+'-01',-1),t=today();S.from=m+'-01';S.to=e>t?t:e;S.view='day';draw();};
 el.querySelectorAll('[data-v]').forEach(b=>b.onclick=()=>{S.view=b.dataset.v;if(S.view==='month'&&S.from.slice(0,7)===S.to.slice(0,7)){S.from=START;S.to=today();}draw();});
 el.querySelectorAll('[data-m]').forEach(a=>a.onclick=()=>setMonth(a.dataset.m));
 $('#pwM').onchange=e=>{if(e.target.value)setMonth(e.target.value);};
 $('#pwGo').onclick=()=>{let a=$('#pwF').value||START,b=$('#pwT').value||today();if(a>b)[a,b]=[b,a];S.from=a<START?START:a;S.to=b;draw();};
 $('#pwC').onclick=()=>csv(head,rows,foot);$('#pwP').onclick=()=>print(head,rows,foot,T);}

function csv(head,rows,foot){const q=v=>{const s=String(v??'').replace('–',''),n=s.replace(/,/g,'').replace(/^\+/,'');return '"'+(/^-?\d+$/.test(n)?n:s).replace(/"/g,'""')+'"';};
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+[head,...rows.map(r=>r.c),foot].map(r=>r.map(q).join(',')).join('\n')],{type:'text/csv'}));a.download=`printing_water_${S.view}_${S.from}_${S.to}.csv`;a.click();}
function print(head,rows,foot,T){const tr=(c,t)=>'<tr>'+c.map((v,i)=>`<${t} class="${isNum(i)?'n':''}">${esc(v)}</${t}>`).join('')+'</tr>';
 const h=`<!doctype html><html><head><meta charset="utf-8"><title>Printing Water Analysis ${dmy(S.from)} to ${dmy(S.to)}</title><style>@page{size:A4 ${S.view==='month'?'landscape':'portrait'};margin:12mm}body{font-family:Arial;font-size:11px}h1{font-size:16px;margin:2px 0}table{width:100%;border-collapse:collapse;margin-top:8px}th,td{border:1px solid #999;padding:4px 6px;text-align:left}th{background:#1f3a4d;color:#fff}.n{text-align:right}tr.red td{background:#fdecea}tr.orange td{background:#fff3e0}tfoot td{font-weight:700;background:#e8eef2}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}</style></head><body><b>STARISH AUTOPAC PVT LTD</b><h1>Printing Water Analysis (${S.view==='month'?'Month':'Day'} wise)</h1><div>${dmy(S.from)} to ${dmy(S.to)} · Actual ${f0(T.water)} L against standard ${f0(T.std)} L (${T.cc} colour changes × ${f0(S.per)} L) · ${f0(T.per)} L per colour change</div>
 <table><thead>${tr(head,'th')}</thead><tbody>${rows.map(r=>tr(r.c,'td').replace('<tr>',`<tr class="${r.lvl}">`)).join('')}</tbody><tfoot>${tr(foot,'td')}</tfoot></table><p style="font-size:9px;color:#555">Water is shown on the day it was used (next morning's meter reading). Days with a missing or doubtful entry are left out of the totals.</p></body></html>`;
 const w=window.open('','_blank');if(w){w.document.write(h);w.document.close();setTimeout(()=>{w.focus();w.print();},400);}}

async function load(){S.busy=true;S.err='';draw();
 try{const end=today(),q=type=>S.api('exportReports',{from:START,to:end,type,shift:'All',review:'All statuses',includeHistory:false});
  const lim=fetch(URL_+'alert_limits_get',{method:'POST',headers:{apikey:KEY_,Authorization:'Bearer '+KEY_,'Content-Type':'application/json'},body:'{}'}).then(r=>r.ok?r.json():null).catch(()=>null);
  // From 28-12-2026 the automatic printing report fills days that have no supervisor printing report.
  const auto=import('./printlive.js?v=3').then(m=>m.autoColourRows('2026-12-28',end)).catch(()=>[]);
  const [w,p,l,au]=await Promise.all([q('Water Meter'),q('Printing Production'),lim,auto]);
  const have=new Set(((p&&p.reports)||[]).filter(live).map(r=>r.date));if(p)p.reports=[...(p.reports||[]),...au.filter(r=>!have.has(r.date))];
  if(l){S.per=Number(l.limits?.WM_PRINTING_CC?.std)||60;S.orange=l.orange||10;S.red=l.red||25;}
  S.days=buildDays((w&&w.reports)||[],(p&&p.reports)||[],S.per,end);S.loaded=true;}
 catch(e){S.err='Could not load: '+e.message;}
 S.busy=false;draw();}
export function mountPrintingWater(el,opt){S.root=el;S.api=opt.api;const t=today();if(!S.to){S.to=t;S.from=t.slice(8)<'06'?addDay(t.slice(0,7)+'-01',-1).slice(0,7)+'-01':t.slice(0,7)+'-01';}draw();load();}
