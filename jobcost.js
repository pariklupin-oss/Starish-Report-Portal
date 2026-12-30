/* Job Costing (30-12-2026, v3 PDF export): job-wise estimated P&L.
   Revenue = final qty × sales invoice rate (BOM rate until invoice rates are synced).
   Paper = actual reel consumption of the job (ERP) × weekly paper rate by shade + BF.
   Conversion = paper kg × ₹/kg (setting, default 8). Supabase: job_costing(), cost_setup_get(), cost_setup_save() (Manager PIN). */
const URL_='https://axgyeppfrcmhwrpxztvv.supabase.co/rest/v1/rpc/',KEY_='sb_publishable_fVX7S1YB3Zank8FTUmlpXg_v0nkwLCT';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>Number(v)||0,inr=v=>'₹'+Math.round(num(v)).toLocaleString('en-IN'),fmt=v=>Math.round(num(v)).toLocaleString('en-IN');
const pct=v=>(v==null||!isFinite(v))?'—':(v>0?'':'')+v.toFixed(1)+'%';
async function rpc(fn,body){const r=await fetch(URL_+fn,{method:'POST',headers:{apikey:KEY_,Authorization:'Bearer '+KEY_,'Content-Type':'application/json'},body:JSON.stringify(body||{})});const t=await r.text();let j=null;try{j=t?JSON.parse(t):null}catch{}if(!r.ok)throw Error((j&&(j.message||j.hint))||('Server error '+r.status));return j;}
const iso=d=>{const z=new Date(d.getTime()-d.getTimezoneOffset()*6e4);return z.toISOString().slice(0,10);};
const dmy=s=>s?String(s).slice(0,10).split('-').reverse().join('-'):'';
const S={root:null,user:'',tab:'jobs',from:iso(new Date(Date.now()-7*864e5)),to:iso(new Date()),jobs:null,setup:null,busy:false,err:'',q:'',only:'all',msg:''};

function calc(j){const conv=num(S.setup?.conv??8);const rev=j.rate!=null?num(j.qty)*num(j.rate):null;const paper=j.paper_cost!=null&&num(j.kg_norate)===0?num(j.paper_cost):null;
 const cv=num(j.kg)*conv,cost=paper!=null?paper+cv:null,m=rev!=null&&cost!=null?rev-cost:null;
 const waste=num(j.kg_std)>0&&j.kg!=null?(num(j.kg)/num(j.kg_std)-1)*100:null;
 const flag=j.kg==null?'No reel data yet':num(j.kg_norate)>0?'Paper rate missing: '+(j.norate||''):(waste!=null&&Math.abs(waste)>30)?'Check paper data (shared reels?)':j.rate==null?'Selling rate missing':'';
 const bad=waste!=null&&Math.abs(waste)>30;
 return {...j,bad,rev,paper,cv,cost,m,mp:m!=null&&rev?m/rev*100:null,mb:m!=null&&num(j.qty)?m/num(j.qty):null,waste,flag};}

function rows(){const q=S.q.trim().toLowerCase();return (S.jobs||[]).map(calc).filter(r=>(!q||[r.wo,r.jc,r.item,r.customer,r.model].join(' ').toLowerCase().includes(q))&&(S.only==='all'||(S.only==='loss'&&r.m!=null&&r.m<0)||(S.only==='flag'&&r.flag)));}
function totals(rs){const ok=rs.filter(r=>r.m!=null&&!r.bad);const t={n:rs.length,ok:ok.length,rev:0,paper:0,cv:0,m:0,kg:0,std:0};ok.forEach(r=>{t.rev+=r.rev;t.paper+=r.paper;t.cv+=r.cv;t.m+=r.m;});rs.forEach(r=>{if(r.kg!=null&&num(r.kg_std)>0&&Math.abs(r.waste)<=30){t.kg+=num(r.kg);t.std+=num(r.kg_std);}});return t;}

function kpis(rs){const t=totals(rs),mp=t.rev?t.m/t.rev*100:null,w=t.std?(t.kg/t.std-1)*100:null;
 const k=(v,l,cls='')=>`<div class="jc-k ${cls}"><b>${v}</b><span>${l}</span></div>`;
 return `<div class="jc-kpis">${k(inr(t.rev),'Revenue · '+t.ok+' of '+t.n+' jobs counted')}${k(inr(t.paper),'Paper cost')}${k(inr(t.cv),'Conversion')}${k(inr(t.m),'Margin',t.m<0?'neg':'pos')}${k(pct(mp),'Margin %',mp!=null&&mp<0?'neg':'')}${k(pct(w),'Paper used vs BOM')}</div>`;}

function jobsTable(rs){if(!rs.length)return '<div class="jc-card jc-empty">No jobs in this filter.</div>';
 return `<div class="jc-wrap"><table class="jc-t"><thead><tr><th>Date</th><th>JC / WO</th><th>Customer · Item</th><th class="r">Qty</th><th class="r">Rate</th><th class="r">Revenue</th><th class="r">Paper kg<br><small>actual / BOM</small></th><th class="r">Paper ₹</th><th class="r">Conv ₹</th><th class="r">Margin ₹</th><th class="r">Margin %</th><th class="r">₹ / box</th></tr></thead><tbody>
 ${rs.map(r=>`<tr class="${r.m!=null&&r.m<0?'loss':''}"><td>${esc(dmy(r.date))}</td><td><b>JC ${esc(r.jc)}</b><div class="s">${esc(r.wo)}</div></td>
 <td>${esc(r.customer)}<div class="s">${esc(r.item)} · ${esc(r.model)}</div>${r.flag?`<div class="fl">${esc(r.flag)}</div>`:''}</td>
 <td class="r">${fmt(r.qty)}</td><td class="r">${r.rate!=null?'₹'+num(r.rate).toFixed(2):'—'}<div class="s">${r.rate_src==='invoice'?'invoice':r.rate_src==='bom'?'BOM rate':''}</div></td>
 <td class="r">${r.rev!=null?inr(r.rev):'—'}</td><td class="r">${r.kg!=null?fmt(r.kg):'—'}<div class="s">${fmt(r.kg_std)}${r.waste!=null?' · '+(r.waste>0?'+':'')+r.waste.toFixed(1)+'%':''}</div></td>
 <td class="r">${r.paper!=null?inr(r.paper):'—'}</td><td class="r">${r.kg!=null?inr(r.cv):'—'}</td><td class="r b">${r.m!=null?inr(r.m):'—'}</td><td class="r b">${pct(r.mp)}</td><td class="r">${r.mb!=null?'₹'+r.mb.toFixed(2):'—'}</td></tr>`).join('')}</tbody></table></div>`;}

function groupTable(rs,key,label){const g=new Map();rs.filter(r=>r.m!=null&&!r.bad).forEach(r=>{const k=key(r);const x=g.get(k)||{k,n:0,qty:0,rev:0,cost:0,m:0};x.n++;x.qty+=num(r.qty);x.rev+=r.rev;x.cost+=r.cost;x.m+=r.m;g.set(k,x);});
 const list=[...g.values()].sort((a,b)=>(a.m/a.rev)-(b.m/b.rev));if(!list.length)return '<div class="jc-card jc-empty">No costed jobs yet — enter paper rates first.</div>';
 return `<div class="jc-wrap"><table class="jc-t"><thead><tr><th>${label}</th><th class="r">Jobs</th><th class="r">Qty</th><th class="r">Revenue</th><th class="r">Cost</th><th class="r">Margin ₹</th><th class="r">Margin %</th></tr></thead><tbody>
 ${list.map(x=>`<tr class="${x.m<0?'loss':''}"><td>${esc(x.k)}</td><td class="r">${x.n}</td><td class="r">${fmt(x.qty)}</td><td class="r">${inr(x.rev)}</td><td class="r">${inr(x.cost)}</td><td class="r b">${inr(x.m)}</td><td class="r b">${pct(x.m/x.rev*100)}</td></tr>`).join('')}</tbody></table></div><p class="jc-note">Lowest margin first. Only fully costed jobs are counted.</p>`;}

function ratesTab(){const st=S.setup;if(!st)return '<div class="jc-card">Loading…</div>';
 const cur=(sh,bf)=>(st.rates||[]).find(x=>x.shade===sh&&x.bf===bf)||null;
 const grades=[...(st.grades||[])];(st.rates||[]).forEach(x=>{if(!grades.some(g=>g.shade===x.shade&&g.bf===x.bf))grades.push({shade:x.shade,bf:x.bf,kg:0});});S.gl=grades;
 const ed=S.edit;
 return `<div class="jc-card"><div class="jc-rh"><h3>Paper rates (₹ per kg)</h3>${ed?'':'<button type="button" class="jc-btn main" id="jcEdit">Edit rate list</button>'}</div>
 <p class="jc-note">Current rate for each paper grade, from the latest purchase bill (landed rate) unless changed here. A job uses the latest rate dated on or before its reel consumption date. Conversion cost: <b>₹${esc(st.conv)} per kg</b>.</p>
 ${ed?`<div class="jc-bar"><label>New rate applies from <input type="date" id="jcEff" value="${esc(iso(new Date()))}"></label><label>Conversion ₹ per kg <input type="number" id="jcConv" step="0.5" min="0" value="${esc(st.conv)}"></label></div>`:''}
 <div class="jc-wrap"><table class="jc-t"><thead><tr><th>Shade</th><th>BF</th><th class="r">Used, 60 days (kg)</th><th class="r">Rate ₹/kg</th><th>Since</th><th>Source</th>${ed?'<th>New rate ₹/kg</th>':''}</tr></thead><tbody>
 ${grades.map((g,i)=>{const c=cur(g.shade,g.bf);return `<tr><td>${esc(g.shade)}</td><td>${esc(g.bf||'—')}</td><td class="r">${fmt(g.kg)}</td><td class="r b">${c?'₹'+num(c.rate).toFixed(2):'<span class="fl">not set</span>'}</td><td>${c?esc(dmy(c.eff)):''}</td><td class="s">${c?esc(c.note||c.by||''):''}</td>${ed?`<td><input class="jc-in" type="number" step="0.01" min="0" data-i="${i}" placeholder="${c?num(c.rate).toFixed(2):''}"></td>`:''}</tr>`;}).join('')}</tbody></table></div>
 ${ed?`<div class="jc-bar"><label>Manager PIN <input type="password" id="jcPin" autocomplete="off" inputmode="numeric"></label><button type="button" class="jc-btn main" id="jcSave">Save changes</button><button type="button" class="jc-btn" id="jcCancel">Cancel</button></div><p class="jc-note">Fill only the grades that changed; empty boxes keep their current rate.</p>`:''}
 <span class="jc-msg">${esc(S.msg)}</span></div>`;}

function html(){const head=`<div class="jc-top"><h2>Job Costing</h2><span class="jc-sub">Job-wise estimated profit: revenue minus actual paper and conversion cost</span></div>`;
 if(S.err)return head+`<div class="jc-card jc-err">Could not load: ${esc(S.err)} <button type="button" class="jc-btn" id="jcLoad">Try again</button></div>`;
 const tabs=[['jobs','Jobs'],['cust','Customers'],['item','Items'],['rates','Paper rates']].map(([k,l])=>`<button type="button" data-t="${k}" class="${S.tab===k?'on':''}">${l}</button>`).join('');
 let h=head+`<div class="jc-tabs">${tabs}</div>`;
 if(S.tab==='rates')return h+ratesTab();
 h+=`<div class="jc-bar"><label>From <input type="date" id="jcFrom" value="${esc(S.from)}"></label><label>To <input type="date" id="jcTo" value="${esc(S.to)}"></label><button type="button" class="jc-btn" id="jcLoad">${S.busy?'Loading…':'Load'}</button>
 <label>Show <select id="jcOnly"><option value="all"${S.only==='all'?' selected':''}>All jobs</option><option value="loss"${S.only==='loss'?' selected':''}>Loss-making</option><option value="flag"${S.only==='flag'?' selected':''}>Needs data</option></select></label>
 <input id="jcQ" class="jc-q" placeholder="Search JC, WO, customer, item" value="${esc(S.q)}"><button type="button" class="jc-btn" id="jcXls">⬇ Excel</button><button type="button" class="jc-btn" id="jcPdf">⬇ PDF</button></div>`;
 if(!S.jobs)return h+'<div class="jc-card">Loading…</div>';
 const rs=rows();const noRates=!(S.setup?.rates||[]).length;
 if(noRates)h+=`<div class="jc-alert">Paper rates are not entered yet, so no job can be costed. Open <b>Paper rates</b> and enter this week's rate for each grade.</div>`;
 if(!S.setup?.sales_rows)h+=`<div class="jc-note">Selling rate: BOM rate is used until sales invoice rates are linked from the ERP.</div>`;
 h+=kpis(rs);
 h+=S.tab==='jobs'?jobsTable(rs):S.tab==='cust'?groupTable(rs,r=>r.customer||'—','Customer'):groupTable(rs,r=>(r.item||'')+' · '+(r.model||''),'Item');
 h+=`<p class="jc-note">Jobs by corrugation date. Paper = ERP reel consumption of the job. Totals leave out jobs whose paper differs from BOM by more than 30% (shared or not yet synced reels); they stay in the list, marked.</p>`;
 return h;}

function xls(){const rs=rows();const hd=['Date','JC','WO','Customer','Item','Model','Qty','Rate','Rate source','Revenue','Paper kg','BOM paper kg','Paper vs BOM %','Paper cost','Conversion','Margin','Margin %','Margin per box','Note'];
 const t='<tr>'+hd.map(x=>'<th>'+x+'</th>').join('')+'</tr>'+rs.map(r=>'<tr>'+[dmy(r.date),r.jc,r.wo,r.customer,r.item,r.model,num(r.qty),r.rate??'',r.rate_src||'',r.rev!=null?Math.round(r.rev):'',r.kg??'',r.kg_std??'',r.waste!=null?r.waste.toFixed(1):'',r.paper!=null?Math.round(r.paper):'',r.kg!=null?Math.round(r.cv):'',r.m!=null?Math.round(r.m):'',r.mp!=null?r.mp.toFixed(1):'',r.mb!=null?r.mb.toFixed(2):'',r.flag].map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('');
 const blob=new Blob(['\ufeff<html><head><meta charset="utf-8"></head><body><table border="1">'+t+'</table></body></html>'],{type:'application/vnd.ms-excel'});
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='Job_Costing_'+S.from+'_to_'+S.to+'.xls';document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},500);}

const loadJs=src=>new Promise((ok,no)=>{const x=document.createElement('script');x.src=src;x.onload=ok;x.onerror=()=>no(Error('Could not load PDF library'));document.head.appendChild(x);});
function grp(rs,key){const g=new Map();rs.filter(r=>r.m!=null&&!r.bad).forEach(r=>{const k=key(r);const x=g.get(k)||{k,n:0,qty:0,rev:0,cost:0,m:0};x.n++;x.qty+=num(r.qty);x.rev+=r.rev;x.cost+=r.cost;x.m+=r.m;g.set(k,x);});return [...g.values()].sort((a,b)=>(a.m/a.rev)-(b.m/b.rev));}
async function pdf(btn){if(!S.jobs)return;if(btn){btn.disabled=true;btn.textContent='…';}
 try{if(!(window.jspdf&&window.jspdf.jsPDF))await loadJs('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js');
  if(!(window.jspdf.jsPDF.API&&window.jspdf.jsPDF.API.autoTable))await loadJs('https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js');
  const doc=new window.jspdf.jsPDF({orientation:'landscape',unit:'pt',format:'a4'}),W=doc.internal.pageSize.getWidth(),H=doc.internal.pageSize.getHeight();
  const rs=rows(),t=totals(rs),mp=t.rev?t.m/t.rev*100:null,w=t.std?(t.kg/t.std-1)*100:null;
  const R=v=>'Rs '+Math.round(num(v)).toLocaleString('en-IN'),P=v=>(v==null||!isFinite(v))?'-':v.toFixed(1)+'%';
  const TL={jobs:'Job-wise',cust:'Customer-wise',item:'Item-wise'}[S.tab]||'Job-wise',SH={all:'All jobs',loss:'Loss-making jobs',flag:'Jobs needing data'}[S.only];
  doc.setFillColor(31,78,120);doc.rect(28,24,W-56,30,'F');doc.setTextColor(255,255,255);doc.setFont('helvetica','bold');doc.setFontSize(14);doc.text('STARISH AUTOPAC - Job Costing ('+TL+')',38,44);
  doc.setTextColor(40,40,40);doc.setFont('helvetica','normal');doc.setFontSize(9);
  doc.text('Corrugation dates: '+dmy(S.from)+' to '+dmy(S.to)+'   |   Showing: '+SH+(S.q?' matching "'+S.q+'"':'')+'   |   Conversion: Rs '+num(S.setup?.conv??8)+' per kg   |   Generated: '+new Date().toLocaleString('en-IN'),28,68);
  const kp=[['Revenue',R(t.rev)],['Paper cost',R(t.paper)],['Conversion',R(t.cv)],['Margin',R(t.m)],['Margin %',P(mp)],['Paper used vs BOM',P(w)],['Jobs counted',t.ok+' of '+t.n]];
  const bw=(W-56)/kp.length;kp.forEach(([l,v],i)=>{const x=28+i*bw;doc.setFillColor(243,229,216);doc.rect(x+2,76,bw-4,34,'F');doc.setFontSize(7.5);doc.setTextColor(90);doc.text(l,x+8,87);doc.setFontSize(11);doc.setFont('helvetica','bold');doc.setTextColor(l==='Margin'||l==='Margin %'?(t.m<0?192:30):30,l.startsWith('Margin')&&t.m>=0?107:40,40);doc.text(v,x+8,103);doc.setFont('helvetica','normal');});
  let head,body,loss;
  if(S.tab==='jobs'){head=[['Date','JC','WO','Customer','Item','Qty','Rate','Revenue','Paper kg (act / BOM)','Paper','Conv','Margin','Margin %','Per box','Note']];
   body=rs.map(r=>[dmy(r.date),r.jc,r.wo,r.customer,(r.item||'')+' '+(r.model||''),fmt(r.qty),r.rate!=null?num(r.rate).toFixed(2)+(r.rate_src==='bom'?' (BOM)':''):'-',r.rev!=null?R(r.rev):'-',r.kg!=null?fmt(r.kg)+' / '+fmt(r.kg_std)+(r.waste!=null?' ('+(r.waste>0?'+':'')+r.waste.toFixed(1)+'%)':''):'-',r.paper!=null?R(r.paper):'-',r.kg!=null?R(r.cv):'-',r.m!=null?R(r.m):'-',P(r.mp),r.mb!=null?r.mb.toFixed(2):'-',r.flag||'']);
   loss=rs.map(r=>r.m!=null&&r.m<0);}
  else{const g=grp(rs,S.tab==='cust'?r=>r.customer||'-':r=>(r.item||'')+' - '+(r.model||''));head=[[S.tab==='cust'?'Customer':'Item','Jobs','Qty','Revenue','Cost','Margin','Margin %']];
   body=g.map(x=>[x.k,x.n,fmt(x.qty),R(x.rev),R(x.cost),R(x.m),P(x.m/x.rev*100)]);loss=g.map(x=>x.m<0);}
  doc.autoTable({head,body,startY:120,margin:{left:28,right:28},styles:{font:'helvetica',fontSize:S.tab==='jobs'?6.8:8,cellPadding:2.6,overflow:'linebreak',valign:'top'},headStyles:{fillColor:[38,50,56],textColor:255,fontStyle:'bold'},
   columnStyles:S.tab==='jobs'?{3:{cellWidth:85},4:{cellWidth:105},5:{halign:'right'},6:{halign:'right'},7:{halign:'right'},8:{halign:'right',cellWidth:70},9:{halign:'right'},10:{halign:'right'},11:{halign:'right',fontStyle:'bold'},12:{halign:'right',fontStyle:'bold'},13:{halign:'right'},14:{cellWidth:75}}:{0:{cellWidth:260},1:{halign:'right'},2:{halign:'right'},3:{halign:'right'},4:{halign:'right'},5:{halign:'right',fontStyle:'bold'},6:{halign:'right',fontStyle:'bold'}},
   didParseCell:c=>{if(c.section==='body'&&loss[c.row.index]){c.cell.styles.fillColor=[253,236,236];c.cell.styles.textColor=[163,22,28];}},
   didDrawPage:()=>{doc.setFontSize(7.5);doc.setTextColor(120);doc.setFont('helvetica','normal');doc.text('Estimated margin = revenue - paper (actual reel consumption x latest bill rate) - conversion. Totals leave out jobs whose paper differs from BOM by more than 30%.',28,H-14);doc.text('Page '+doc.internal.getNumberOfPages(),W-70,H-14);}});
  doc.save('Job_Costing_'+TL.replace('-','_')+(S.only!=='all'?'_'+S.only:'')+'_'+S.from+'_to_'+S.to+'.pdf');}
 catch(e){alert(e.message);}finally{if(btn){btn.disabled=false;btn.textContent='⬇ PDF';}}}

function bind(){const r=S.root,$=s=>r.querySelector(s);
 r.querySelectorAll('[data-t]').forEach(b=>b.onclick=()=>{S.tab=b.dataset.t;S.msg='';draw();});
 if($('#jcLoad'))$('#jcLoad').onclick=()=>{if($('#jcFrom')){S.from=$('#jcFrom').value;S.to=$('#jcTo').value;}load();};
 if($('#jcOnly'))$('#jcOnly').onchange=e=>{S.only=e.target.value;draw();};
 if($('#jcQ'))$('#jcQ').oninput=e=>{S.q=e.target.value;clearTimeout(S.t);S.t=setTimeout(()=>{draw();const q=r.querySelector('#jcQ');if(q){q.focus();q.setSelectionRange(q.value.length,q.value.length);}},300);};
 if($('#jcXls'))$('#jcXls').onclick=xls;
 if($('#jcPdf'))$('#jcPdf').onclick=e=>pdf(e.currentTarget);
 if($('#jcEdit'))$('#jcEdit').onclick=()=>{S.edit=true;S.msg='';draw();};
 if($('#jcCancel'))$('#jcCancel').onclick=()=>{S.edit=false;S.msg='';draw();};
 if($('#jcSave'))$('#jcSave').onclick=async e=>{const g=S.gl||[],rates=[];r.querySelectorAll('.jc-in').forEach(i=>{if(i.value!=='')rates.push({shade:g[+i.dataset.i].shade,bf:g[+i.dataset.i].bf,rate:i.value});});
  e.target.disabled=true;try{const res=await rpc('cost_setup_save',{p_pin:$('#jcPin').value,p_eff:$('#jcEff').value,p_rates:rates,p_conv:num($('#jcConv').value),p_by:S.user||''});
  if(!res||res.ok===false)throw Error(res&&res.err||'Not saved');S.msg='Saved '+res.saved+' rate(s).';S.edit=false;S.setup=await rpc('cost_setup_get',{});await loadJobs();}catch(err){S.msg=err.message;}draw();};}

function draw(){if(!S.root)return;S.root.innerHTML=html();bind();}
async function loadJobs(){S.jobs=await rpc('job_costing',{p_from:S.from,p_to:S.to});}
async function load(){if(S.busy)return;S.busy=true;S.err='';draw();try{const [st,j]=await Promise.all([rpc('cost_setup_get',{}),rpc('job_costing',{p_from:S.from,p_to:S.to})]);S.setup=st;S.jobs=j;}catch(e){S.err=e.message;}S.busy=false;draw();}

const CSS=`.jc-root{max-width:1500px;color:#1f2d3a}.jc-top{display:flex;flex-wrap:wrap;align-items:baseline;gap:10px;margin:4px 0 8px}.jc-top h2{margin:0}.jc-sub{color:#5d6b74;font-size:13px}
.jc-tabs{display:flex;gap:8px;margin:6px 0 10px;flex-wrap:wrap}.jc-tabs button{border:1px solid #d5dde5;background:#fff;border-radius:8px;padding:7px 14px;font-weight:600;cursor:pointer;color:#1f2d3a}.jc-tabs button.on{background:#1f4e78;color:#fff;border-color:#1f4e78}
.jc-card{background:#fff;border-radius:14px;padding:14px 16px;box-shadow:0 1px 3px rgba(0,0,0,.08);margin:10px 0}.jc-card h3{margin:0 0 4px;color:#1f4e78}.jc-err{border-left:4px solid #d32f2f;color:#8e1b1b}.jc-empty{color:#6b7780}
.jc-bar{display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end;margin:8px 0}.jc-bar label{display:flex;flex-direction:column;font-size:12px;color:#5d6b74;gap:3px}.jc-bar input,.jc-bar select{padding:7px;border:1px solid #d5dde5;border-radius:8px}.jc-q{flex:1;min-width:200px;padding:8px;border:1px solid #d5dde5;border-radius:8px}
.jc-btn{padding:8px 14px;border:1px solid #c9d3dc;border-radius:8px;background:#fff;cursor:pointer;font-weight:600;color:#1f2d3a}.jc-btn.main{background:#b5490f;color:#fff;border-color:#b5490f}.jc-msg{font-size:13px;color:#1e6b35;align-self:center}
.jc-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin:10px 0}.jc-k{background:#fff;border-radius:12px;padding:12px 14px;box-shadow:0 1px 3px rgba(0,0,0,.08);border-top:4px solid #1f4e78;display:flex;flex-direction:column}.jc-k b{font-size:21px}.jc-k span{font-size:12.5px;color:#5d6b74}.jc-k.pos{border-top-color:#1e6b35}.jc-k.neg{border-top-color:#c62828}.jc-k.neg b{color:#c62828}
.jc-wrap{overflow-x:auto;background:#fff;border-radius:12px;box-shadow:0 1px 3px rgba(0,0,0,.08)}.jc-t{width:100%;border-collapse:collapse;font-size:13px}.jc-t th{background:#f3e5d8;text-align:left;padding:8px;font-size:12px;white-space:nowrap;vertical-align:bottom}.jc-t td{border-top:1px solid #eef1f4;padding:7px 8px;vertical-align:top}
.jc-t .r{text-align:right;white-space:nowrap}.jc-t .b{font-weight:700}.jc-t .s{color:#6b7780;font-size:11.5px}.jc-t tr.loss td{background:#fdecec}.jc-t tr.loss .b{color:#b42318}.fl{color:#b45309;font-size:11.5px;font-weight:600}.jc-in{width:110px;padding:6px;border:1px solid #d5dde5;border-radius:6px}
.jc-alert{background:#fff4e5;border-left:4px solid #e08a00;padding:10px 14px;border-radius:8px;margin:8px 0;font-size:13.5px}.jc-note{color:#5d6b74;font-size:12.5px;margin:8px 2px}.jc-rh{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap}.jc-t td.s{color:#6b7780;font-size:11.5px}`;
export function mountJobCost(el,opts){if(!el)return;S.root=el;S.user=(opts&&opts.user)||'';el.classList.add('jc-root');
 if(!document.getElementById('jcCss')){const st=document.createElement('style');st.id='jcCss';st.textContent=CSS;document.head.appendChild(st);}
 draw();load();}
