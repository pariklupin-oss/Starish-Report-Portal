/* Paper planning (30-12-2026): two reports in one module.
   mode 'trim' = Deckle & Trim  -> Supabase deckle_trim(p_from,p_to)
   mode 'buy'  = Paper Buying Plan -> Supabase paper_buy_plan(p_lead,p_buffer) */
const URL_='https://axgyeppfrcmhwrpxztvv.supabase.co/rest/v1/rpc/',KEY_='sb_publishable_fVX7S1YB3Zank8FTUmlpXg_v0nkwLCT';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>Number(v)||0,fmt=v=>Math.round(num(v)).toLocaleString('en-IN'),inr=v=>'₹'+fmt(v),rs=v=>'Rs '+fmt(v);
const iso=d=>{const z=new Date(d.getTime()-d.getTimezoneOffset()*6e4);return z.toISOString().slice(0,10);};
const dmy=s=>s?String(s).slice(0,10).split('-').reverse().join('-'):'';
async function rpc(fn,body){const r=await fetch(URL_+fn,{method:'POST',headers:{apikey:KEY_,Authorization:'Bearer '+KEY_,'Content-Type':'application/json'},body:JSON.stringify(body||{})});const t=await r.text();let j=null;try{j=t?JSON.parse(t):null}catch{}if(!r.ok)throw Error((j&&(j.message||j.hint))||('Server error '+r.status));return j;}
const loadJs=src=>new Promise((ok,no)=>{const x=document.createElement('script');x.src=src;x.onload=ok;x.onerror=()=>no(Error('Could not load PDF library'));document.head.appendChild(x);});

const S={trim:{tab:'plan',from:iso(new Date(Date.now()-30*864e5)),to:iso(new Date()),d:null,q:''},buy:{tab:'buy',lead:7,buffer:7,d:null,q:''}};
let M='trim',ROOT=null,BUSY=false,ERR='';
const st=()=>S[M];
const ST={ok:'Exact reel in stock',part:'Exact reel short',missing:'No exact reel'};
const qf=(list,keys)=>{const q=st().q.trim().toLowerCase();return q?list.filter(r=>keys.map(k=>r[k]).join(' ').toLowerCase().includes(q)):list;};

/* ---------- table builders: return {head:[...], rows:[[cells]], cls:[...]} so screen, Excel and PDF share one source ---------- */
function trimPlan(d){const L=qf(d.plan||[],['jc','wo','item','customer','model','grade']);
 const sug=r=>{const p=[];if(r.status!=='ok'){if(r.wider)p.push('Use '+r.wider.sz+' cm reel ('+fmt(r.wider.kg)+' kg in stock): extra trim '+r.wider.trim+'%');if(r.alt)p.push('Or run '+r.alt.ups+' ups on '+r.alt.sz+' cm ('+fmt(r.alt.kg)+' kg): trim '+r.alt.trim+'%');if(!p.length)p.push('No suitable reel in stock: buy '+r.deckle+' cm');}return p.join(' | ');};
 return {head:['Plan date','JC','Customer · Item','Ply','Paper grade','Deckle cm','Ups','Need kg','Exact reel kg','Status','Best option'],
  rows:L.map(r=>[dmy(r.date),r.jc,(r.customer||'')+' · '+(r.model||r.item||''),r.ply,r.grade,r.deckle,r.ups,fmt(r.req),fmt(r.exact_kg),ST[r.status]||r.status,sug(r)]),
  cls:L.map(r=>r.status==='ok'?'':r.status==='part'?'warn':'bad'),num:[5,6,7,8]};}
function trimMissing(d){const L=d.missing||[];return {head:['BOM deckle cm','Jobs','Paper run on wider reels (kg)','Extra trim (kg)','Extra trim (₹)','Wider sizes used instead'],
  rows:L.map(m=>[m.deckle,m.jobs,fmt(m.kg_wider),fmt(m.xkg),inr(m.xrs),m.used||'']),cls:L.map(m=>num(m.xrs)>=20000?'bad':''),num:[0,1,2,3,4]};}
function trimJobs(d){const L=qf(d.jobs||[],['jc','wo','item','cust','model']);return {head:['Corrugation date','JC','Customer · Item','BOM deckle','Ups','Reel sizes used','Paper kg','On wider reel kg','Extra trim kg','Extra trim ₹'],
  rows:L.map(j=>[dmy(j.pd),j.jc,(j.cust||'')+' · '+(j.model||j.item||''),j.bomdk,j.ups??'',j.sizes,fmt(j.kg),fmt(j.kg_wider),fmt(j.xkg),inr(j.xrs)]),cls:L.map(j=>num(j.xkg)>0?'warn':''),num:[3,4,6,7,8,9]};}
const SO={'URGENT - JOB WAITING':0,'NO STOCK':1,'ONLY 1 JOB':2,'BELOW MIN STOCK':3,'OK':4};
function buyRows(d,all){let L=(d.rows||[]).filter(r=>all||num(r.orderKg)>0);L=qf(L,['shade','bf','gsm','size','supplier','status']);
 L=[...L].sort((a,b)=>(SO[a.status]??9)-(SO[b.status]??9)||String(a.orderBy||'9').localeCompare(String(b.orderBy||'9')));
 return {head:['Status','Paper grade','Deckle cm','Stock kg','QC hold kg','Use per day kg','Stock lasts (days)','Planned jobs need kg','Order kg','Order by','Rate ₹/kg','Value ₹','Last bill','Last supplier'],
  rows:L.map(r=>[r.status,(r.shade||'')+' '+(r.bf||'')+' / '+r.gsm,r.size,fmt(r.stockKg),fmt(r.qcKg),fmt(r.dailyKg),r.coverDays??'-',fmt(r.planReq),fmt(r.orderKg),dmy(r.orderBy),r.rate!=null?num(r.rate).toFixed(2):'-',r.value?inr(r.value):'-',dmy(r.lastGrn),r.supplier||'']),
  cls:L.map(r=>r.status==='URGENT - JOB WAITING'||r.status==='NO STOCK'?'bad':r.status==='OK'?'':'warn'),num:[2,3,4,5,6,7,8,10,11]};}
function buyDeckle(d){const L=d.deckle||[];return {head:['Deckle cm to keep in stock','Jobs run on wider reel (60 days)','Paper on wider reel kg','Extra trim kg','Extra trim ₹','Used instead'],
  rows:L.map(m=>[m.deckle,m.jobs,fmt(m.kg_wider),fmt(m.xkg),inr(m.xrs),m.used||'']),cls:L.map(m=>num(m.xrs)>=20000?'bad':''),num:[0,1,2,3,4]};}
function buySlow(d){const L=qf(d.slow||[],['shade','bf','gsm','sz']);return {head:['Paper grade','Deckle cm','Reels','Stock kg','Value ₹','Last bill'],
  rows:L.map(s=>[(s.shade||'')+' '+(s.bf||'')+' / '+s.gsm,s.sz,s.reels,fmt(s.kg),s.value?inr(s.value):'-',dmy(s.grn_date)]),cls:L.map(()=>''),num:[1,2,3,4]};}

const TABS={trim:[['plan','Upcoming plan',trimPlan],['missing','Missing deckle sizes',trimMissing],['jobs','Job history',trimJobs]],
            buy:[['buy','To order',d=>buyRows(d,false)],['all','All grades',d=>buyRows(d,true)],['deckle','Deckle sizes to stock',buyDeckle],['slow','Slow stock (90 days unused)',buySlow]]};
const TITLE={trim:'Deckle & Trim',buy:'Paper Buying Plan'};
const cur=()=>{const t=TABS[M].find(x=>x[0]===st().tab)||TABS[M][0];return {key:t[0],label:t[1],tb:st().d?t[2](st().d):null};};

function kpis(){const d=st().d;if(!d)return '';const k=(v,l,c='')=>`<div class="pp-k ${c}"><b>${v}</b><span>${l}</span></div>`;
 if(M==='trim'){const s=d.sum||{},p=d.plan||[];const miss=p.filter(r=>r.status!=='ok').length;
  return `<div class="pp-kpis">${k(fmt(s.kg)+' kg','Paper run · '+fmt(s.jobs)+' jobs')}${k(fmt(s.kg_wider)+' kg','Run on wider reel · '+fmt(s.jobs_wider)+' jobs','warn')}${k(fmt(s.xkg)+' kg','Extra trim (paper lost)','bad')}${k(inr(s.xrs),'Extra trim value','bad')}${k(miss+' of '+p.length,'Upcoming plies without exact reel',miss?'warn':'ok')}</div>`;}
 const r=d.rows||[],o=r.filter(x=>num(x.orderKg)>0),urg=r.filter(x=>x.status==='URGENT - JOB WAITING'||x.status==='NO STOCK').length;
 const v=o.reduce((a,x)=>a+num(x.value),0),kg=o.reduce((a,x)=>a+num(x.orderKg),0),sv=(d.slow||[]).reduce((a,x)=>a+num(x.value),0);
 return `<div class="pp-kpis">${k(o.length,'Grades to order')}${k(fmt(kg)+' kg','Total order qty')}${k(inr(v),'Order value (latest bill rate)')}${k(urg,'Urgent / no stock',urg?'bad':'ok')}${k(inr(sv),'Slow stock value','warn')}</div>`;}

function table(tb){if(!tb.rows.length)return '<div class="pp-card pp-empty">Nothing to show here.</div>';
 return `<div class="pp-wrap"><table class="pp-t"><thead><tr>${tb.head.map((h,i)=>`<th class="${tb.num.includes(i)?'r':''}">${esc(h)}</th>`).join('')}</tr></thead><tbody>${tb.rows.map((r,ri)=>`<tr class="${tb.cls[ri]}">${r.map((c,i)=>`<td class="${tb.num.includes(i)?'r':''}">${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;}

function html(){const s=st();let h=`<div class="pp-top"><h2>${TITLE[M]}</h2><span class="pp-sub">${M==='trim'?'Paper lost when a job runs on a wider reel than its BOM deckle, and reel options for the upcoming corrugation plan':'What paper to buy, how much and by when, from stock, daily use and planned jobs'}</span></div>`;
 if(ERR)return h+`<div class="pp-card pp-err">Could not load: ${esc(ERR)} <button type="button" class="pp-btn" id="ppLoad">Try again</button></div>`;
 h+=`<div class="pp-tabs">${TABS[M].map(([k,l])=>`<button type="button" data-t="${k}" class="${s.tab===k?'on':''}">${l}</button>`).join('')}</div>`;
 h+=`<div class="pp-bar">${M==='trim'?`<label>History from <input type="date" id="ppFrom" value="${esc(s.from)}"></label><label>To <input type="date" id="ppTo" value="${esc(s.to)}"></label>`:
   `<label>Supplier lead time (days) <input type="number" min="0" max="60" id="ppLead" value="${esc(s.lead)}"></label><label>Safety stock (days) <input type="number" min="0" max="60" id="ppBuf" value="${esc(s.buffer)}"></label>`}
  <button type="button" class="pp-btn" id="ppLoad">${BUSY?'Loading…':'Load'}</button><input id="ppQ" class="pp-q" placeholder="Search grade, deckle, JC, customer" value="${esc(s.q)}">
  <button type="button" class="pp-btn" id="ppXls">⬇ Excel</button><button type="button" class="pp-btn" id="ppPdf">⬇ PDF</button></div>`;
 if(!s.d)return h+'<div class="pp-card">Loading…</div>';
 h+=kpis();const c=cur();h+=table(c.tb);
 h+=`<p class="pp-note">${M==='trim'?'Extra trim = paper kg × (reel width − BOM deckle) ÷ reel width, valued at the latest bill rate. Upcoming plan = corrugation plan of the last 3 days not yet corrugated; reel stock as of '+esc(new Date(s.d.stock_at).toLocaleString('en-IN'))+'. Ups option assumes 3 cm edge trim.':esc(s.d.rule||'')}</p>`;
 return h;}

function xls(){const c=cur();if(!c.tb)return;const t='<tr>'+c.tb.head.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr>'+c.tb.rows.map(r=>'<tr>'+r.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('');
 const b=new Blob(['\ufeff<html><head><meta charset="utf-8"></head><body><table border="1">'+t+'</table></body></html>'],{type:'application/vnd.ms-excel'});
 const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=(TITLE[M]+' '+c.label).replace(/[^A-Za-z0-9]+/g,'_')+'_'+iso(new Date())+'.xls';document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},500);}

async function pdf(btn){const c=cur();if(!c.tb)return;btn.disabled=true;btn.textContent='…';
 try{if(!(window.jspdf&&window.jspdf.jsPDF))await loadJs('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js');
  if(!(window.jspdf.jsPDF.API&&window.jspdf.jsPDF.API.autoTable))await loadJs('https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js');
  const doc=new window.jspdf.jsPDF({orientation:'landscape',unit:'pt',format:'a4'}),W=doc.internal.pageSize.getWidth(),H=doc.internal.pageSize.getHeight(),s=st(),d=s.d;
  const R=v=>String(v).replace(/₹/g,'Rs ');
  doc.setFillColor(31,78,120);doc.rect(28,24,W-56,30,'F');doc.setTextColor(255,255,255);doc.setFont('helvetica','bold');doc.setFontSize(14);doc.text('STARISH AUTOPAC - '+TITLE[M]+' ('+c.label+')',38,44);
  doc.setTextColor(40,40,40);doc.setFont('helvetica','normal');doc.setFontSize(9);
  let sub=M==='trim'?'History: '+dmy(s.from)+' to '+dmy(s.to):'Lead time: '+s.lead+' days  |  Safety stock: '+s.buffer+' days';
  doc.text(sub+(s.q?'   |   Search: "'+s.q+'"':'')+'   |   Generated: '+new Date().toLocaleString('en-IN'),28,68);
  let kp;if(M==='trim'){const x=d.sum||{},p=d.plan||[];kp=[['Paper run',fmt(x.kg)+' kg'],['Run on wider reel',fmt(x.kg_wider)+' kg'],['Extra trim',fmt(x.xkg)+' kg'],['Extra trim value',rs(x.xrs)],['Upcoming plies without exact reel',p.filter(r=>r.status!=='ok').length+' of '+p.length]];}
  else{const o=(d.rows||[]).filter(x=>num(x.orderKg)>0);kp=[['Grades to order',String(o.length)],['Order qty',fmt(o.reduce((a,x)=>a+num(x.orderKg),0))+' kg'],['Order value',rs(o.reduce((a,x)=>a+num(x.value),0))],['Urgent / no stock',String((d.rows||[]).filter(x=>x.status==='URGENT - JOB WAITING'||x.status==='NO STOCK').length)],['Slow stock value',rs((d.slow||[]).reduce((a,x)=>a+num(x.value),0))]];}
  const bw=(W-56)/kp.length;kp.forEach(([l,v],i)=>{const x=28+i*bw;doc.setFillColor(243,229,216);doc.rect(x+2,76,bw-4,34,'F');doc.setFontSize(7.5);doc.setTextColor(90);doc.text(l,x+8,87);doc.setFontSize(11);doc.setFont('helvetica','bold');doc.setTextColor(30,30,30);doc.text(v,x+8,103);doc.setFont('helvetica','normal');});
  const cs={};c.tb.num.forEach(i=>cs[i]={halign:'right'});const last=c.tb.head.length-1;if(M==='trim'&&c.key==='plan')cs[last]={cellWidth:210};
  doc.autoTable({head:[c.tb.head.map(R)],body:c.tb.rows.map(r=>r.map(R)),startY:120,margin:{left:28,right:28},styles:{font:'helvetica',fontSize:7,cellPadding:2.6,overflow:'linebreak',valign:'top'},headStyles:{fillColor:[38,50,56],textColor:255,fontStyle:'bold'},columnStyles:cs,
   didParseCell:x=>{if(x.section!=='body')return;const k=c.tb.cls[x.row.index];if(k==='bad'){x.cell.styles.fillColor=[253,226,226];x.cell.styles.textColor=[163,22,28];}else if(k==='warn'){x.cell.styles.fillColor=[255,244,229];}},
   didDrawPage:()=>{doc.setFontSize(7.5);doc.setTextColor(120);doc.text(M==='trim'?'Extra trim = paper kg x (reel width - BOM deckle) / reel width, valued at the latest bill rate.':R(d.rule||''),28,H-14,{maxWidth:W-140});doc.text('Page '+doc.internal.getNumberOfPages(),W-70,H-14);}});
  doc.save((TITLE[M]+' '+c.label).replace(/[^A-Za-z0-9]+/g,'_')+'_'+iso(new Date())+'.pdf');}
 catch(e){alert(e.message);}finally{btn.disabled=false;btn.textContent='⬇ PDF';}}

function bind(){const r=ROOT,$=x=>r.querySelector(x),s=st();
 r.querySelectorAll('[data-t]').forEach(b=>b.onclick=()=>{s.tab=b.dataset.t;draw();});
 if($('#ppLoad'))$('#ppLoad').onclick=()=>{if(M==='trim'&&$('#ppFrom')){s.from=$('#ppFrom').value;s.to=$('#ppTo').value;}if(M==='buy'&&$('#ppLead')){s.lead=Math.max(0,Math.round(num($('#ppLead').value)));s.buffer=Math.max(0,Math.round(num($('#ppBuf').value)));}load();};
 if($('#ppQ'))$('#ppQ').oninput=e=>{s.q=e.target.value;clearTimeout(S.t);S.t=setTimeout(()=>{draw();const q=r.querySelector('#ppQ');if(q){q.focus();q.setSelectionRange(q.value.length,q.value.length);}},300);};
 if($('#ppXls'))$('#ppXls').onclick=xls;if($('#ppPdf'))$('#ppPdf').onclick=e=>pdf(e.currentTarget);}
function draw(){if(ROOT){ROOT.innerHTML=html();bind();}}
async function load(){if(BUSY)return;BUSY=true;ERR='';draw();const s=st();
 try{s.d=M==='trim'?await rpc('deckle_trim',{p_from:s.from,p_to:s.to}):await rpc('paper_buy_plan',{p_lead:s.lead,p_buffer:s.buffer});}catch(e){ERR=e.message;}BUSY=false;draw();}

const CSS=`.pp-root{max-width:1500px;color:#1f2d3a}.pp-top{display:flex;flex-wrap:wrap;align-items:baseline;gap:10px;margin:4px 0 8px}.pp-top h2{margin:0}.pp-sub{color:#5d6b74;font-size:13px}
.pp-tabs{display:flex;gap:8px;margin:6px 0 10px;flex-wrap:wrap}.pp-tabs button{border:1px solid #d5dde5;background:#fff;border-radius:8px;padding:7px 14px;font-weight:600;cursor:pointer;color:#1f2d3a}.pp-tabs button.on{background:#1f4e78;color:#fff;border-color:#1f4e78}
.pp-card{background:#fff;border-radius:14px;padding:14px 16px;box-shadow:0 1px 3px rgba(0,0,0,.08);margin:10px 0}.pp-err{border-left:4px solid #d32f2f;color:#8e1b1b}.pp-empty{color:#6b7780}
.pp-bar{display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end;margin:8px 0}.pp-bar label{display:flex;flex-direction:column;font-size:12px;color:#5d6b74;gap:3px}.pp-bar input{padding:7px;border:1px solid #d5dde5;border-radius:8px}.pp-bar input[type=number]{width:120px}.pp-q{flex:1;min-width:200px}
.pp-btn{padding:8px 14px;border:1px solid #c9d3dc;border-radius:8px;background:#fff;cursor:pointer;font-weight:600;color:#1f2d3a}
.pp-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin:10px 0}.pp-k{background:#fff;border-radius:12px;padding:12px 14px;box-shadow:0 1px 3px rgba(0,0,0,.08);border-top:4px solid #1f4e78;display:flex;flex-direction:column}.pp-k b{font-size:20px}.pp-k span{font-size:12.5px;color:#5d6b74}.pp-k.bad{border-top-color:#c62828}.pp-k.bad b{color:#c62828}.pp-k.warn{border-top-color:#e08a00}.pp-k.ok{border-top-color:#1e6b35}
.pp-wrap{overflow-x:auto;background:#fff;border-radius:12px;box-shadow:0 1px 3px rgba(0,0,0,.08)}.pp-t{width:100%;border-collapse:collapse;font-size:13px}.pp-t th{background:#f3e5d8;text-align:left;padding:8px;font-size:12px;white-space:nowrap}.pp-t td{border-top:1px solid #eef1f4;padding:7px 8px;vertical-align:top}.pp-t .r{text-align:right;white-space:nowrap}
.pp-t tr.bad td{background:#fdecec}.pp-t tr.bad td:first-child{color:#b42318;font-weight:700}.pp-t tr.warn td{background:#fff7ea}.pp-note{color:#5d6b74;font-size:12.5px;margin:8px 2px}`;
export function mountPaperPlan(el,opts){if(!el)return;ROOT=el;M=(opts&&opts.mode)==='buy'?'buy':'trim';ERR='';el.classList.add('pp-root');
 if(!document.getElementById('ppCss')){const s=document.createElement('style');s.id='ppCss';s.textContent=CSS;document.head.appendChild(s);}
 draw();if(!st().d)load();}
