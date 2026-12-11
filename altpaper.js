/* Alternate Paper report (11-12-2026): where a job used a different paper than its BOM (ERP reel consumption vs bom_paper),
   which alternates were used for each BOM paper, and for jobs short of BOM paper now, which of those alternates are in stock.
   Access: Job Status code with planfg = true (Mukesh, Owner, Rajesh). */
const URL_='https://axgyeppfrcmhwrpxztvv.supabase.co/rest/v1/rpc/',KEY_='sb_publishable_fVX7S1YB3Zank8FTUmlpXg_v0nkwLCT';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>Number(v)||0,fmt=v=>Math.round(num(v)).toLocaleString('en-IN');
const dmy=s=>s?String(s).slice(0,10).split('-').reverse().join('-'):'';
const iso=d=>new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10);
const spec=(g,b,s)=>`${fmt(g)} / ${esc(b)} / ${esc(s)}`;
const specT=(g,b,s)=>`${Math.round(num(g))} / ${b} / ${s}`;
async function rpc(fn,body){const r=await fetch(URL_+fn,{method:'POST',headers:{apikey:KEY_,Authorization:'Bearer '+KEY_,'Content-Type':'application/json'},body:JSON.stringify(body)});const t=await r.text();let j=null;try{j=t?JSON.parse(t):null}catch{}if(!r.ok)throw Error((j&&(j.message||j.hint))||('Server error '+r.status));return j;}

const S={root:null,code:'',back:null,data:null,busy:false,err:'',from:'',to:'',tab:'short',q:'',cat:'all'};
const DIR={HIGHER:['Higher GSM/BF','dir-up'],LOWER:['Lower GSM/BF — quality risk','dir-down'],SHADE:['Shade changed','dir-shade']};
const dirTag=d=>{const x=DIR[d]||[d,''];return `<span class="ap-dir ${x[1]}">${esc(x[0])}</span>`;};
const catTag=c=>c==='DIFFERENT'?'<b class="ap-red">Different paper</b>':c==='ALLOWED'?'<span class="ap-amb">Allowed (GSM ±20)</span>':esc(c);
const match=(o,q)=>!q||JSON.stringify(o).toLowerCase().includes(q);

function html(){const d=S.data;
 const head=`<div class="ap-top">${S.back?'<button type="button" id="apBack" class="ap-btn">← Job Status</button>':''}<h2>Alternate Paper</h2></div>`;
 if(!d)return head+`<div class="ap-card">${S.busy?'Loading…':esc(S.err||'Loading…')}</div>`;
 const sm=d.summary||{},q=S.q.trim().toLowerCase();
 const short=(d.short||[]).filter(r=>match(r,q)),used=(d.used||[]).filter(r=>(S.cat==='all'||r.cat===S.cat)&&match(r,q)),guide=(d.guide||[]).filter(r=>match(r,q));
 const withAlt=(d.short||[]).filter(r=>(r.alts||[]).length).length;
 const stockAt=d.stockAt?new Date(d.stockAt).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}):'—';
 const kpi=`<div class="ap-kpis">
  <div class="ap-k"><small>Job cards (${esc(dmy(d.from))} to ${esc(dmy(d.to))})</small><b>${fmt(sm.wos)}</b><span>${fmt(sm.kg)} kg paper</span></div>
  <div class="ap-k red"><small>Used a different paper</small><b>${fmt(sm.wosDiff)}</b><span>${fmt(sm.kgDiff)} kg</span></div>
  <div class="ap-k amb"><small>Used GSM ±20 (allowed)</small><b>${fmt(sm.wosAllowed)}</b><span>${fmt(sm.kgAllowed)} kg</span></div>
  <div class="ap-k"><small>Short now (next days' plan)</small><b>${fmt((d.short||[]).length)}</b><span>${fmt(withAlt)} have an alternate in stock</span></div></div>`;
 const tabs=`<div class="ap-tabs">${[['short','Short now + alternates',(d.short||[]).length],['used','Alternate used',(d.used||[]).length],['guide','Substitute guide',(d.guide||[]).length]].map(([k,l,n])=>`<button type="button" data-apt="${k}" class="${S.tab===k?'on':''}">${l} <b>${n}</b></button>`).join('')}</div>`;
 const bar=`<div class="ap-bar"><label>Consumption from<input type="date" id="apFrom" value="${esc(S.from)}"></label><label>to<input type="date" id="apTo" value="${esc(S.to)}"></label><button type="button" id="apLoad" class="ap-btn">${S.busy?'…':'⟳ Load'}</button>${S.tab==='used'?`<label>Type<select id="apCat"><option value="all"${S.cat==='all'?' selected':''}>All alternates</option><option value="DIFFERENT"${S.cat==='DIFFERENT'?' selected':''}>Different paper</option><option value="ALLOWED"${S.cat==='ALLOWED'?' selected':''}>Allowed (GSM ±20)</option></select></label>`:''}<button type="button" id="apXls" class="ap-btn">⬇ Excel</button><button type="button" id="apPdf" class="ap-btn">⬇ PDF</button><input id="apQ" class="ap-q" placeholder="Search WO, item, customer, GSM…" value="${esc(S.q)}"></div>`;
 let body='';
 if(S.tab==='short'){
  body=`<p class="ap-note">Jobs planned from 3 days ago to 7 days ahead whose BOM paper is short (from Job Paper Status). For each short ply, the alternates are papers that were used in place of this BOM paper earlier and are in stock now in a reel size from BOM deckle to deckle + 2 cm. Reel stock as of ${esc(stockAt)}.</p>
  <div class="ap-wrap"><table class="ap-t"><thead><tr><th>Plan date</th><th>WO</th><th>Customer / item</th><th>Ply</th><th>BOM paper (GSM / BF / shade)</th><th class="n">Deckle</th><th class="n">Required kg</th><th class="n">BOM stock kg</th><th>Alternates in stock (used before)</th></tr></thead><tbody>
  ${short.map(r=>`<tr class="${(r.alts||[]).length?'':'r-none'}"><td>${esc(dmy(r.pdate))}</td><td><b>${esc(r.wo)}</b><small>${esc(r.jstatus)}</small></td><td>${esc(r.cust)}<small>${esc(r.item)}</small></td><td>${esc(r.ply_name)}${r.top?'<small>top</small>':''}</td><td><b>${spec(r.bgsm,r.bbf,r.bshade)}</b></td><td class="n">${esc(r.deckle)}</td><td class="n">${fmt(r.req)}</td><td class="n ${num(r.have)<num(r.req)?'ap-red':''}">${fmt(r.have)}</td>
   <td>${(r.alts||[]).length?(r.alts||[]).map(a=>`<div class="ap-alt"><b>${spec(a.gsm,a.bf,a.shade)}</b> ${dirTag(a.dir)}<br><span>${fmt(a.okKg)} kg in stock (${fmt(a.okReels)} reels)${num(a.qcKg)?` + ${fmt(a.qcKg)} kg QC Hold`:''} · size ${esc(a.sizes)} · used in ${fmt(a.wos)} job${num(a.wos)===1?'':'s'}, last ${esc(dmy(a.last))}</span></div>`).join(''):'<b class="ap-red">No alternate used before is in stock — purchase needed</b>'}</td></tr>`).join('')||'<tr><td colspan="9" class="ap-empty">No job in the current plan is short of BOM paper.</td></tr>'}
  </tbody></table></div>`;
 }else if(S.tab==='used'){
  body=`<p class="ap-note">Every ply where the reel used (ERP reel consumption) is not the BOM paper. <b>Allowed</b> = same BF and shade, GSM within ±20, not the top ply. <b>Different paper</b> = anything else. Note: only the current BOM is stored, so if an item's BOM was changed, older jobs can show as alternate.</p>
  <div class="ap-wrap"><table class="ap-t"><thead><tr><th>Date</th><th>WO</th><th>Customer / item</th><th>Ply</th><th>BOM paper</th><th>Paper used</th><th class="n">Kg</th><th>Reel size</th><th>Type</th></tr></thead><tbody>
  ${used.map(r=>`<tr class="${r.cat==='DIFFERENT'?'r-diff':''}"><td>${esc(dmy(r.d))}</td><td><b>${esc(r.wo)}</b></td><td>${esc(r.customer)}<small>${esc(r.item)}</small></td><td>${esc(r.ply_name)}</td><td>${spec(r.bgsm,r.bbf,r.bshade)}<small>deckle ${esc(r.deckle_cm)}</small></td><td><b>${spec(r.gsm,r.bf,r.shade)}</b><br>${dirTag(r.dir)}</td><td class="n">${fmt(r.kg)}</td><td>${esc(r.sizes)}<small>${fmt(r.reels)} reel${num(r.reels)===1?'':'s'}</small></td><td>${catTag(r.cat)}</td></tr>`).join('')||'<tr><td colspan="9" class="ap-empty">No alternate paper used in these dates.</td></tr>'}
  </tbody></table></div>`;
 }else{
  body=`<p class="ap-note">For each BOM paper: the papers used in its place in the last ${fmt(d.hist_days)} days, how often, and how much of that paper is in stock now (all sizes; reel size must still suit the job's deckle). Use this when the BOM paper is not available.</p>
  <div class="ap-wrap"><table class="ap-t"><thead><tr><th>BOM paper</th><th class="n">BOM paper stock</th><th>Used in its place</th><th class="n">Jobs</th><th class="n">Kg used</th><th>Last used</th><th class="n">Alternate stock now</th><th>Sizes in stock</th></tr></thead><tbody>
  ${guide.map(r=>`<tr class="${r.dir==='LOWER'?'r-diff':''}"><td><b>${spec(r.bom.gsm,r.bom.bf,r.bom.shade)}</b>${r.bom.top?'<small>top ply</small>':''}</td><td class="n">${fmt(r.bomStock?.okKg)}${num(r.bomStock?.qcKg)?`<small>+${fmt(r.bomStock.qcKg)} QC</small>`:''}</td><td><b>${spec(r.used.gsm,r.used.bf,r.used.shade)}</b><br>${dirTag(r.dir)}</td><td class="n">${fmt(r.wos)}</td><td class="n">${fmt(r.kg)}</td><td>${esc(dmy(r.last))}</td><td class="n"><b>${fmt(r.stock?.okKg)}</b><small>${fmt(r.stock?.okReels)} reels${num(r.stock?.qcKg)?` · +${fmt(r.stock.qcKg)} QC`:''}</small></td><td><small>${esc(r.stock?.sizes||'—')}</small></td></tr>`).join('')||'<tr><td colspan="8" class="ap-empty">No data.</td></tr>'}
  </tbody></table></div>`;
 }
 return head+kpi+tabs+bar+body;}

function tableData(){const d=S.data;if(!d)return null;
 if(S.tab==='short')return {title:'Short now + alternates',head:['Plan date','WO','Job status','Customer','Item','Ply','BOM paper','Deckle','Required kg','BOM stock kg','Alternates in stock'],
  rows:(d.short||[]).map(r=>[dmy(r.pdate),r.wo,r.jstatus,r.cust,r.item,r.ply_name+(r.top?' (top)':''),specT(r.bgsm,r.bbf,r.bshade),r.deckle,fmt(r.req),fmt(r.have),(r.alts||[]).length?(r.alts||[]).map(a=>specT(a.gsm,a.bf,a.shade)+' ['+(DIR[a.dir]||[a.dir])[0]+']: '+fmt(a.okKg)+' kg, '+fmt(a.okReels)+' reels'+(num(a.qcKg)?' +'+fmt(a.qcKg)+' kg QC':'')+', size '+a.sizes).join('; '):'None in stock - purchase needed']),flag:(d.short||[]).map(r=>(r.alts||[]).length?'':'red')};
 if(S.tab==='used'){const rs=(d.used||[]).filter(r=>S.cat==='all'||r.cat===S.cat);return {title:'Alternate paper used',head:['Date','WO','Customer','Item','Ply','BOM paper','Deckle','Paper used','Direction','Kg','Reel size','Type'],
  rows:rs.map(r=>[dmy(r.d),r.wo,r.customer,r.item,r.ply_name,specT(r.bgsm,r.bbf,r.bshade),r.deckle_cm,specT(r.gsm,r.bf,r.shade),(DIR[r.dir]||[r.dir])[0],fmt(r.kg),r.sizes,r.cat==='DIFFERENT'?'Different paper':'Allowed (GSM +/-20)']),flag:rs.map(r=>r.cat==='DIFFERENT'?'red':'')};}
 return {title:'Substitute guide',head:['BOM paper','Top ply','BOM stock kg','Used in its place','Direction','Jobs','Kg used','Last used','Alternate stock kg','Reels','QC Hold kg','Sizes in stock'],
  rows:(d.guide||[]).map(r=>[specT(r.bom.gsm,r.bom.bf,r.bom.shade),r.bom.top?'Yes':'',fmt(r.bomStock?.okKg),specT(r.used.gsm,r.used.bf,r.used.shade),(DIR[r.dir]||[r.dir])[0],fmt(r.wos),fmt(r.kg),dmy(r.last),fmt(r.stock?.okKg),fmt(r.stock?.okReels),fmt(r.stock?.qcKg),r.stock?.sizes||'']),flag:(d.guide||[]).map(r=>r.dir==='LOWER'?'red':'')};}

function xls(){const t=tableData();if(!t)return;
 const body='<tr>'+t.head.map(h=>`<th>${esc(h)}</th>`).join('')+'</tr>'+t.rows.map((r,i)=>`<tr${t.flag[i]?' style="color:#c00;font-weight:bold"':''}>${r.map(c=>`<td>${esc(c)}</td>`).join('')}</tr>`).join('');
 const blob=new Blob(['﻿<html><head><meta charset="utf-8"></head><body><table border="1">'+body+'</table></body></html>'],{type:'application/vnd.ms-excel'});
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='Alternate_Paper_'+t.title.replace(/\W+/g,'_')+'_'+S.from+'_to_'+S.to+'.xls';document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},500);}

const loadJs=src=>new Promise((res,rej)=>{if(document.querySelector('script[src="'+src+'"]'))return res();const s=document.createElement('script');s.src=src;s.onload=()=>res();s.onerror=()=>rej(Error('PDF library could not load. Check internet and try again.'));document.head.appendChild(s);});
async function pdf(btn){const t=tableData();if(!t)return;if(btn){btn.disabled=true;btn.textContent='…';}
 try{if(!(window.jspdf&&window.jspdf.jsPDF))await loadJs('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js');
  if(!(window.jspdf.jsPDF.API&&window.jspdf.jsPDF.API.autoTable))await loadJs('https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js');
  const doc=new window.jspdf.jsPDF({orientation:'landscape',unit:'pt',format:'a4'}),W=doc.internal.pageSize.getWidth();
  doc.setFillColor(31,78,120);doc.rect(28,24,W-56,30,'F');doc.setTextColor(255,255,255);doc.setFont('helvetica','bold');doc.setFontSize(14);doc.text('STARISH AUTOPAC - Alternate Paper: '+t.title,38,44);
  doc.setTextColor(40,40,40);doc.setFont('helvetica','normal');doc.setFontSize(9);const sm=S.data.summary||{};
  doc.text('Consumption '+dmy(S.from)+' to '+dmy(S.to)+'  |  Job cards '+fmt(sm.wos)+'  |  Different paper '+fmt(sm.wosDiff)+' jobs, '+fmt(sm.kgDiff)+' kg  |  Allowed GSM +/-20 '+fmt(sm.wosAllowed)+' jobs, '+fmt(sm.kgAllowed)+' kg  |  Generated '+new Date().toLocaleString('en-IN'),28,68);
  doc.autoTable({head:[t.head],body:t.rows.map(r=>r.map(c=>String(c??''))),startY:80,margin:{left:28,right:28},styles:{font:'helvetica',fontSize:7,cellPadding:3,overflow:'linebreak',valign:'top'},headStyles:{fillColor:[38,50,56],textColor:255,fontStyle:'bold'},
   didParseCell:c=>{if(c.section==='body'&&t.flag[c.row.index]==='red'){c.cell.styles.textColor=[192,0,0];c.cell.styles.fontStyle='bold';c.cell.styles.fillColor=[253,236,234];}},
   didDrawPage:()=>{doc.setFontSize(8);doc.setTextColor(120);doc.text('Page '+doc.internal.getNumberOfPages(),W-70,doc.internal.pageSize.getHeight()-14);}});
  doc.save('Alternate_Paper_'+t.title.replace(/\W+/g,'_')+'_'+S.from+'_to_'+S.to+'.pdf');}
 catch(e){alert(e.message);}finally{if(btn){btn.disabled=false;btn.textContent='⬇ PDF';}}}

async function load(){if(S.busy)return;S.busy=true;S.err='';draw();
 try{S.data=S.code?await rpc('alt_paper_data',{p_code:S.code,p_from:S.from,p_to:S.to,p_hist_days:180}):await rpc('alt_paper_report',{p_from:S.from,p_to:S.to,p_hist_days:180});S.from=S.data.from;S.to=S.data.to;}
 catch(e){S.err=e.message;}finally{S.busy=false;draw();}}

function draw(){const r=S.root;if(!r||!r.isConnected)return;r.innerHTML=html();const $=s=>r.querySelector(s);
 if($('#apBack'))$('#apBack').onclick=()=>S.back&&S.back();
 if($('#apLoad'))$('#apLoad').onclick=()=>{S.from=$('#apFrom').value;S.to=$('#apTo').value;load();};
 if($('#apXls'))$('#apXls').onclick=xls;if($('#apPdf'))$('#apPdf').onclick=e=>pdf(e.currentTarget);
 if($('#apCat'))$('#apCat').onchange=e=>{S.cat=e.target.value;draw();};
 if($('#apQ'))$('#apQ').oninput=e=>{S.q=e.target.value;const pos=e.target.selectionStart;draw();const s=r.querySelector('#apQ');if(s){s.focus();s.setSelectionRange(pos,pos);}};
 r.querySelectorAll('[data-apt]').forEach(b=>b.onclick=()=>{S.tab=b.dataset.apt;draw();});}

const CSS=`.ap-root{--pr:#c0262d;max-width:1500px}
.ap-top{display:flex;align-items:center;gap:12px;margin-bottom:12px}.ap-top h2{margin:0;font-size:20px}
.ap-root .ap-btn,.ap-root .ap-tabs button{border:1px solid #d5dde5;background:#fff;color:#1f2d3a;border-radius:10px;padding:8px 12px;font-weight:600;cursor:pointer}
.ap-root .ap-tabs button.on{background:#1f4e78;color:#fff;border-color:#1f4e78}.ap-tabs{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}
.ap-card{background:#fff;border-radius:14px;padding:18px;box-shadow:0 1px 3px rgba(0,0,0,.08)}
.ap-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px}.ap-k{background:#fff;border-radius:12px;padding:12px 14px;box-shadow:0 1px 3px rgba(0,0,0,.08);border-top:4px solid #1f4e78}
.ap-k small{display:block;color:#5d6b74;font-size:12px}.ap-k b{display:block;font-size:24px;margin:2px 0}.ap-k span{color:#5d6b74;font-size:12.5px}
.ap-k.red{border-top-color:#d32f2f}.ap-k.red b{color:#c62828}.ap-k.amb{border-top-color:#f08c00}.ap-k.amb b{color:#c25e00}
.ap-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:flex-end;margin-bottom:10px}.ap-bar label{display:flex;flex-direction:column;font-size:12px;color:#5d6b74;font-weight:600}
.ap-bar input,.ap-bar select{padding:7px 8px;border:1px solid #d5dde5;border-radius:8px}.ap-q{flex:1;min-width:200px}
.ap-note{color:#5d6b74;font-size:12.5px;margin:4px 2px 10px}
.ap-wrap{overflow-x:auto;background:#fff;border-radius:12px;box-shadow:0 1px 3px rgba(0,0,0,.08)}
.ap-t{width:100%;border-collapse:collapse;font-size:13px}.ap-t th{background:#263238;color:#fff;text-align:left;padding:9px 8px;white-space:nowrap}
.ap-t td{padding:8px;border-bottom:1px solid #edf0f2;vertical-align:top}.ap-t td small{display:block;color:#6b7780;font-size:11.5px}
.ap-t .n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}.ap-t tr.r-diff td{background:#fff5f5}.ap-t tr.r-none td{background:#fdecea}
.ap-red{color:var(--pr)!important;font-weight:800}.ap-amb{color:#c25e00;font-weight:700}.ap-empty{text-align:center;color:#6b7780;padding:20px}
.ap-alt{padding:4px 0;border-bottom:1px dashed #e3e8ec}.ap-alt:last-child{border-bottom:0}.ap-alt span{color:#43515a;font-size:12px}
.ap-dir{display:inline-block;font-size:11px;font-weight:700;border-radius:8px;padding:1px 7px;margin-top:2px}.dir-up{background:#e7f6ee;color:#15803d}.dir-down{background:#fdecea;color:#c62828}.dir-shade{background:#fff3e0;color:#c25e00}
@media(max-width:700px){.ap-top h2{font-size:17px}.ap-bar label{flex:1}.ap-q{flex-basis:100%}}`;

export function mountAltPaper(el,code,back){if(!el)return;const same=S.code===code;if(!same)S.data=null;S.root=el;S.code=code;S.back=back;el.classList.add('ap-root');
 if(!document.getElementById('apCss')){const s=document.createElement('style');s.id='apCss';s.textContent=CSS;document.head.appendChild(s);}
 if(!S.to){const t=new Date();S.to=iso(t);S.from=iso(new Date(t.getTime()-30*864e5));}
 draw();if(!S.data)load();}
