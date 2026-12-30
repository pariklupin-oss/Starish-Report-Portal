import {batches,invoiceLines,mount as previous} from './dispatch-review.js?v=3'
function progressOf(entries){
 const stages=new Map(),seen=new Set(),num=x=>Number(String(x||0).replace(/,/g,''))||0
 for(const rec of entries){
  if(rec.row_id&&seen.has(rec.row_id))continue
  if(rec.row_id)seen.add(rec.row_id)
  const d=rec.data,p=String(d['Process Name']||d['Machine Name']||'').trim()
  if(!p||/strap|bundl|oqc|quality|outwar/i.test(p))continue
  const seq=num(d['Route Sequence'])||(/boardline|corrugat/i.test(p)?1:/print/i.test(p)?2:3)
  const key=seq+'|'+p.toUpperCase(),s=stages.get(key)||{seq,p,out:0,input:0,target:0,done:true,partial:false,saved:false,waiting:false}
  const out=num(d['Production Qty'])
  const saved=out>0||num(d['Rej Qty'])>0
  s.saved ||= saved
  s.waiting ||= !saved
  s.partial ||= /^partial$/i.test(d['ERP Status']||'')
  s.out+=out;s.input+=num(d['Input Qty'])||out+num(d['Rej Qty'])
  s.target=Math.max(s.target,num(d['Plan Qty']))
  s.done=s.done&&/^(closed|completed|finished)$/i.test(d['Process Status']||d['ERP Status']||'')
  stages.set(key,s)
 }
 let prev,parts=[],produced=0,pendingStage=""
 for(const s of [...stages.values()].sort((a,b)=>a.seq-b.seq)){
  const balance=s.done?0:Math.max(0,prev?prev.out-s.input:s.target-s.out)
  if(s.saved)produced=s.out
  if(!s.done&&!pendingStage&&(balance>0||s.partial||s.waiting||!s.saved))pendingStage=s.p
  const state=!s.saved?'Entry pending':s.partial||s.waiting?'Partial / check balance':'Entry saved'
  parts.push(s.p+' — '+state+' · Qty '+s.out.toLocaleString('en-IN')+(balance?' · Estimated balance '+balance.toLocaleString('en-IN'):'') )
  prev=s
 }
 
 return {progress:parts.join(' → ')||'Stage data unavailable',produced:parts.length?produced:null,pendingStage}
}
function productionPlans(records,day,fg,asOf=day,allCards=false){
 if(!Array.isArray(records)||!records.some(r=>r?.data?.['WO No']))throw Error('Production App unavailable')
 const clean=v=>String(v??'').trim(),upper=v=>clean(v).toUpperCase()
 const dateOf=v=>{
  let m=clean(v).match(/^(\d{1,4})[-/.](\d{1,2})[-/.](\d{1,4})/)
  if(!m)return ''
  let [a,b,c]=m.slice(1);if(a.length<4)[a,c]=[c,a]
  const iso=[a.length===2?'20'+a:a,b.padStart(2,'0'),c.padStart(2,'0')].join('-')
  return Number.isFinite(Date.parse(iso))&&new Date(iso).toISOString().slice(0,10)===iso?iso:''
 }
 const start=allCards?'1900-01-01':new Date(Date.parse(asOf)-29*86400000).toISOString().slice(0,10)
 const byWO=new Map(),groups=new Map()
 for(const j of fg.jobs||[]){
  const w=upper(j.wo);if(!w)continue
  if(!byWO.has(w))byWO.set(w,[])
  byWO.get(w).push(j)
 }
 const lots=new Map()
 for(const rec of records){
  const d=rec?.data||{},wo=upper(d['WO No']),jc=clean(d['JC No']),code=upper(d['Item Code']),model=clean(d['Model Name'])
  if(!wo&&!jc)continue
  const key=JSON.stringify([wo,jc,code,code?null:model.toUpperCase()])
  const board=/BOARDLINE|CORRUGAT/i.test(d['Process Name']||d['Machine Name']||'')
  if(!lots.has(key))lots.set(key,[]);lots.get(key).push(rec)
  const date=dateOf(d['Plan Date'])||dateOf(d.Date)
  const rank=(board?8:0)+(date?4:0)+(d['Plan Qty']?2:0)+(d.Customer?1:0)
  let j=groups.get(key)
  if(!j||rank>j.rank)groups.set(key,{wo,jc,code,model,rank,date,customer:clean(d.Customer),plan:Number(clean(d['Plan Qty']).replace(/,/g,'')),actual:dateOf(d['Production Date'])||j?.actual})
  else if(!j.actual&&board)j.actual=dateOf(d['Production Date'])
 }
 const used=new Set(),jobs=[]
 for(const [lot,j] of groups){
  const refs=(byWO.get(j.wo)||[]).filter(x=>!j.code||!x.code||upper(x.code)===j.code)
  const ref=refs.find(x=>upper(x.model)===upper(j.model))||(refs.length===1?refs[0]:null)
  const planned=j.date||dateOf(ref?.date),date=planned||j.actual
  if(date&&(date<start||date>day))continue
  if(!date&&!ref&&!allCards){
   const m=j.wo.match(/^(\d\d)\d\d\/(\d\d)\//)
   if(!m)continue
   const month=String(2000+Number(m[1])+(Number(m[2])<4?1:0))+'-'+m[2]
   if(month<start.slice(0,7)||month>day.slice(0,7))continue
  }
  if(ref)used.add(ref)
  jobs.push({...progressOf(lots.get(lot)),wo:j.wo,jc:j.jc||ref?.jc,customer:ref?.customer||j.customer,model:j.model||ref?.model,code:j.code||ref?.code,plan:j.plan||ref?.plan,date,fg_now:ref?.fg_now,origin:planned?'App':date?'App · production date':'App · date missing'})
 }
 return {...fg,jobs:[...jobs,...(fg.jobs||[]).filter(x=>!used.has(x))],appCount:jobs.length}
}
export function suggestions(d){
 const map=new Map(),seen=new Set()
 for(const [list,old] of [[d.jobs||[],false],[d.old||[],true]])for(const x of list){
  const customer=String(x.customer||'').trim(),code=String(x.code||'').trim().toUpperCase(),name=String(x.model||x.name||'').trim()
  const qty=Number(old?x.stock:x.fg_now),wo=String(x.wo||'').trim(),jc=String(x.jc||'').trim(),date=String(x.date||'').slice(0,10)
  if(old&&!customer&&!code)continue
  if(!customer&&!code&&!name&&!wo&&!jc)continue
  const ck=customer.toLowerCase().replace(/\([^)]*\)/g,'').replace(/\b(private|pvt|limited|ltd|india)\b/g,'').replace(/[^a-z0-9]/g,'').toUpperCase()
  const id=JSON.stringify([ck,code&&!/^(NIL|NA|N\/A|-)$/.test(code)?code:[code,name,wo||jc]])
  let r=map.get(id)
  if(!r){r=[customer||'Check customer',name,code||'No code',0,0,id,[],false];map.set(id,r)}
  if(!r[1])r[1]=name
  if(!old){
   const key=JSON.stringify([id,wo,jc,date,name,x.plan])
   if(!seen.has(key)){
    seen.add(key)
    r[6].push({produced:x.produced,pendingStage:x.pendingStage,progress:x.progress,date,jc,wo,qty:Number(x.plan)||0,name,origin:x.origin||"Plan vs FG"})
   }
   if(x.fg_now!=null&&x.fg_now!==''&&Number.isFinite(qty)){r[3]=Math.max(0,qty);r[7]=true}
  }else{
   if(customer)r[0]=customer
   // Latest job card of this item from Production V3 SQL (only the latest, never older ones)
   const ljc=String(x.jc||'').trim()
   if(ljc&&!r[6].some(p=>String(p.jc||'').trim()===ljc))r[6].push({date:String(x.jc_date||'').slice(0,10),jc:ljc,wo:String(x.jc_wo||''),qty:Number(x.jc_plan)||0,name,origin:'Latest job card'})
   if(!r[7]&&x.stock!=null&&String(x.stock).trim()&&Number.isFinite(qty)){r[3]=qty;r[7]=true}
  }
 }
 return [...map.values()].sort((a,b)=>a[0].localeCompare(b[0])||a[2].localeCompare(b[2]))
}
function planLabel(x){
 return (x[6]||[]).map(p=>[p.origin,p.date,p.jc?'JC '+p.jc:'',p.wo,'Plan '+(p.qty||'—'),p.name!==x[1]?p.name:''].filter(Boolean).join(' · ')).join(' | ')
}
export function match(x,c,i){
 const norm=v=>String(v).toLowerCase().replace(/[\s.]*[×*x]\s*/g,'x').replace(/\s+/g,'')
 const q=norm(i),customer=norm(x[0]),search=norm(c)
 return (customer.includes(search)||customer===search.replace(/packages$/,''))&&
  (norm(x[2]+' '+x[1]+' '+planLabel(x)).includes(q)||(x[6]||[]).some(p=>norm(p.wo).includes(q)||p.jc===q)||String(x[5])===i)
}
export function mount(host,owner,fetchRows,back,fetchDay,fetchProduction,readJobs,sql,manager=true){
 const simple=host.hasAttribute('data-loading-plan')
 // Vehicle history per item code (from dsp_items.used) for vehicle suggestion
 const usedIndex=new Map()
 function noteItems(list){for(const it of Array.isArray(list)?list:[]){const k=String(it?.code||'').trim().toUpperCase();if(k&&it.used&&typeof it.used==='object')usedIndex.set(k,it.used)}}
 const root=host.attachShadow({mode:'open'}),$=id=>root.getElementById(id)
 const today=new Date(Date.now()+19800000).toISOString().slice(0,10)
 root.innerHTML=`<style>
 :host{display:block;color:#16354b;font:14px system-ui;background:white;padding:14px;border-radius:14px}
 button,input,select{font:inherit;margin:3px;padding:9px;border:1px solid #bdcfd7;border-radius:7px;max-width:100%;background:white;color:#16354b}
 button{cursor:pointer;background:#10675d;color:white;font-weight:600}button:disabled{opacity:.55}
 #back,#clear{background:#edf3f7;color:#16354b}label{display:inline-block;font-weight:600}small{display:block;color:#496476;margin:5px}
 table{border-collapse:collapse;width:100%;text-align:left}td,th{padding:9px;border-bottom:1px solid #d8e4ea}tr:nth-child(even){background:#f2f8f7}th{background:#14334a;color:white;position:sticky;top:0}
 #grid{overflow:auto;max-height:58vh}td input[type=number]{width:85px}#tot{font-size:16px;font-weight:bold;padding:12px 0}#source{background:#fff5df;padding:10px;margin:9px 0}h2{margin:0 0 12px}
 #grid td{vertical-align:top}summary{cursor:pointer;color:#096b62;font-weight:600}#grid details{margin-top:5px;font-size:13px}#grid p{max-width:440px;margin:6px 0}#grid input:invalid{outline:2px solid #b74b22}#grid input[type=number]{background:#f3fbfa}#source{font-size:12px}#grid input[type=text]{width:135px}#grid small{display:block} [hidden]{display:none!important} #tools,#find,#find label,#tools label{display:flex;align-items:center;gap:6px;flex-wrap:wrap}#find,#tools{gap:10px;padding:8px 0}#find{border-top:1px solid #d7e4e8}#find input{width:154px}#find #jcSearch,#find #codeSearch{width:115px}#tools button,#clear{margin:0}#more{padding:8px 0}#source{background:#f2f6f8;color:#47616d;padding:6px;margin:3px 0}#grid td{vertical-align:middle}#grid th{z-index:1}#grid td:nth-child(4){min-width:225px}#grid button{font-size:13px;padding:7px}#grid td:last-child button{color:#99422f;background:white}#grid input[type=number]{width:78px}#grid .stage{font-size:13px;color:#235f61;max-width:450px;line-height:1.5}#fleet{background:#edf7f4;border-radius:10px;padding:10px;margin-bottom:8px}#fleet div{display:flex;align-items:center;flex-wrap:wrap;gap:12px}#fleet b{min-width:240px}#fleet input{width:151px;text-transform:uppercase}#fleet span{color:#086a62}#tot{font-size:14px}#sqlMessage:empty{display:none}#grid .fgQty,#grid .prodQty{text-align:right;font-variant-numeric:tabular-nums;min-width:65px}#grid td.pendingName{color:#87510c;font-weight:600;min-width:110px}#grid.off-fgQty .fgQty,#grid.off-prodQty .prodQty,#grid.off-pendingName .pendingName{display:none}#columns{display:flex;align-items:center;gap:12px;flex-wrap:wrap;background:#f0f6f6;border-radius:7px;padding:6px 12px;margin:4px 0}#columns label{cursor:pointer;font-weight:500}#columns input{vertical-align:middle;accent-color:#10675d}</style>
 <h2><button id="back">← Job Status</button> Dispatch Planning</h2><details id="difference" style="padding:12px;border:1px solid #b8d6cb;background:#f1faf6;margin-bottom:12px"></details>
 <label>Dispatch date <input type="date" id="day" value="${today}"></label>
 <button id="load">Refresh Plan + FG</button> <button id="verify">FG verification</button> <span id="vehicles"><button id="suggest">Suggest vehicles</button> <a href="./vehicle.html" target="_blank" rel="noopener">Vehicle Planner ↗</a></span> <details><summary>More filters</summary>

 <label>Show <select id="scope"><option value="">All plans + FG</option><option value="mine">My plan</option><option value="app">Production App only</option><option value="plan">Production plans</option><option value="stock">Positive FG</option><option value="old">FG without plan</option><option value="check">Plan awaiting FG</option></select></label>
 <label>Plan date <select id="planDate"><option value="">All dates</option></select></label>
 </details>
 <label>Customer <input type="search" id="customer" list="names" placeholder="Customer name"></label><datalist id="names"></datalist>
 <label>Item <input type="search" id="item" placeholder="JC, WO, code, size or name"></label>
 <button id="clear">Clear filters</button><button id="print">Print selected</button><button id="pdf">Download PDF</button><button id="approve">Confirm verified plan</button><button id="csv">Plan CSV</button>
 <p id="guide"></p><small>Plan quantities auto-save to SQL, including items awaiting vehicles. Check for SQL confirmation before closing. FG checks stay local.</small><div id="source"></div>
 <details ${typeof fetchDay==="function"?"open":"hidden"} style="border:1px solid #cadde5;padding:10px;margin:10px 0;border-radius:8px"><summary style="cursor:pointer;font-weight:bold">Actual dispatch · ERP invoices</summary>
<label>Verified FG closing <input type="date" id="closing"></label><button id="invoices">Check invoices</button>
<small>From the day after verified closing through dispatch date. Item totals across customers. Freight excluded. Verify cancellations and returns. No stock deduction.</small>
<div id="istatus"></div><div style="max-height:245px;overflow:auto"><table><thead><tr><th>Date</th><th>Item</th><th>Invoice</th><th>Customer</th><th>Qty</th><th>Review</th></tr></thead><tbody id="ilines"></tbody></table></div></details><div style="display:flex;gap:8px;flex-wrap:wrap;margin:12px 0"><button id="copyNext">Copy to next day</button><button id="loadSQL">Open SQL plan</button><button id="saveSQL">Save to SQL</button><button id="editPlan">Edit Plan</button><button id="addPlan">+ Add Job</button><label>Select date <input type="date" id="calendar" value="${today}"></label><label>Saved plans <select id="past"></select></label><button id="comparePlan">Plan vs Actual</button><button id="resetPlan" style="background:#943d2e">Clear local draft</button><button id="undoPlan">Restore deleted plan</button></div><p id="sqlMessage" role="status"></p><div id="comparison" style="overflow:auto;max-height:420px"></div><div id="tot"></div><div id="grid"><table><thead><tr><th>Print</th><th>Job Card No</th><th>Customer</th><th>Item</th><th class="fgQty">FG Qty</th><th class="prodQty" title="Output at the furthest recorded production stage">Production Qty</th><th class="pendingName">Pending Stage</th><th>Dispatch Plan Qty</th><th class="fgcheck">FG Verified Qty</th><th class="fgcheck">Gap</th><th class="fgcheck">Physical check</th><th class="fgcheck">Remarks</th><th id="allocationHeader">Vehicle / Split Qty</th><th id="actionHeader">Edit</th></tr></thead><tbody id="rows"></tbody></table></div>`
 let sqlBase=null,editNo=0,plan,version=0,key,shown=[],day,verify=false
 $('back').onclick=back
 $('back').hidden=!back
 $('difference').hidden=!back
 $('verify').hidden=!manager
 $('loadSQL').hidden=$('saveSQL').hidden=!sql
 $('comparePlan').hidden=!readJobs&&!sql
 const more=$('scope').closest('details'),tools=document.createElement('div'),find=document.createElement('div'),fleet=document.createElement('details')
 more.id='more';more.querySelector('summary').textContent='Saved plans & more'
 tools.id='tools';find.id='find';fleet.id='fleet';fleet.open=true
 $('day').parentElement.before(tools,find,more)
 tools.append($('day').parentElement,$('load'),$('editPlan'),$('addPlan'),$('loadSQL'),$('saveSQL'),$('print'),$('pdf'))
 $('load').textContent='Refresh';$('editPlan').textContent='My plan';$('addPlan').textContent='Production list'
 $('calendar').parentElement.hidden=true
 $('item').placeholder='Name or size'
 find.append($('planDate').parentElement,$('customer').parentElement,$('item').parentElement)
 find.insertAdjacentHTML('beforeend','<label>Job card <input type="search" id="jcSearch" placeholder="JC / WO"></label><label>Item code <input type="search" id="codeSearch" placeholder="Code"></label>')
 find.append($('clear'))
 more.append($('verify'),$('csv'),$('past').parentElement,$('copyNext'),$('comparePlan'),$('resetPlan'),$('undoPlan'),$('vehicles'),$('guide').nextElementSibling)
 $('guide').hidden=true;$('tot').after(fleet)
 $('scope').options[0].text='All customer products'

 $('jcSearch').oninput=$('codeSearch').oninput=filter
 const columns=document.createElement('div')
 columns.id='columns';columns.textContent='Show columns'
 find.after(columns)
 const colDefs=[['fgQty','FG Qty'],['prodQty','Production Qty'],['pendingName','Pending Stage']]
 for(const [cls,title] of colDefs){
 const label=document.createElement('label'),toggle=document.createElement('input')
 const pref='starish.dispatch.columns:'+owner+':'+cls
 toggle.type='checkbox';toggle.checked=localStorage.getItem(pref)!=='hide'
 const sync=()=>$('grid').classList.toggle('off-'+cls,!toggle.checked)
 sync();toggle.onchange=()=>{sync();try{localStorage.setItem(pref,toggle.checked?'show':'hide')}catch{}}
 label.append(toggle,' '+title);columns.append(label)
 }
 const clearExtra=()=>{$('jcSearch').value=$('codeSearch').value=''}
 let fleetSig='',timer,run=0,stockIndex=new Map()
 const groupKey=(c,v)=>c+' · V'+v
 function showFleet(){
 const list=assigned(plan.rows.filter(x=>plan.mark[x[5]]?.n>0),true).filter(t=>t.v)
 fleet.hidden=verify||!list.length
 const sig=JSON.stringify([day,verify,list.map(t=>[t.key,t.x[5],t.qty])])
 if(sig===fleetSig)return
 fleetSig=sig;const token=++run;clearTimeout(timer);fleet.replaceChildren()
 if(fleet.hidden)return
 const groups=new Map(),targets=new Map()
 for(const t of list){if(!groups.has(t.key))groups.set(t.key,[]);groups.get(t.key).push(t)}
 const title=document.createElement('summary');title.textContent='Vehicle suggestions · '+groups.size+' groups';fleet.append(title)
 for(const [key,items] of groups){
 const line=document.createElement('div'),b=document.createElement('b'),num=document.createElement('input'),type=document.createElement('span')
 b.textContent=key+' · '+items.length+' items · Qty '+items.reduce((n,t)=>n+t.qty,0)
 num.placeholder='Vehicle number';num.maxLength=20;num.value=plan.plates?.[key]||'';num.setAttribute('aria-label',key+' vehicle number')
 num.oninput=()=>{plan.plates??={};plan.plates[key]=num.value.trim().toUpperCase();plan.approved='';save();queuePlan()}
 type.textContent='Checking BOM…';targets.set(key,type);line.append(b,num,type);fleet.append(line)
 }
 timer=setTimeout(async()=>{if(!host.isConnected||token!==run)return
 const loads=await suggestLoads(true,null,true).catch(()=>null)
 if(token===run)for(const [k,t] of targets)t.textContent=loads?.get(k)||'Check BOM / retry refresh'
 },650)
 }
 let comparisonId=0
 function clearComparison(){comparisonId++;$('comparison').replaceChildren()}
 function datesMenu(){
 const prefix='starish.dispatch.qty2:'+owner+':'
 const days=Object.keys(localStorage).filter(k=>k.startsWith(prefix)&&/^\d{4}-\d\d-\d\d$/.test(k.slice(prefix.length))).filter(k=>{try{const p=JSON.parse(localStorage.getItem(k));return Object.values(p.mark||{}).some(m=>m.n>0)||Object.values(p.printFlags||{}).some(Boolean)}catch{return false}}).map(k=>k.slice(prefix.length)).sort().reverse()
 $('past').replaceChildren(new Option('Open saved plan',''),...days.map(d=>new Option(d,d)))
 $('undoPlan').hidden=!localStorage.getItem('backup:'+key)
 }
 function save(keep=false){if(!keep){clearComparison();editNo++}try{localStorage.setItem(key,JSON.stringify({...plan,rows:plan.rows.filter(x=>plan.mark[x[5]]||plan.printFlags?.[x[5]]||plan.source.startsWith('Imported')).map(x=>plan.source.startsWith('Imported')?x:[...x.slice(0,3),0,0,x[5],[],false])}));datesMenu();return true}catch{alert('Could not save in this browser. Keep this page open and export the plan.')}}
 let invoiceVersion=0,lines=[]
 function displayInvoices(){
 const body=$('ilines');body.replaceChildren()
 const query=$('item').value.trim().toLowerCase(),customer=$('customer').value.trim().toLowerCase()
 let total=0,todayQty=0,review=0
 for(const x of lines){
 const matched=plan.rows.filter(y=>y[2].trim().toUpperCase()===x.code)
 if(query&&!x.code.toLowerCase().includes(query)&&!matched.some(y=>match(y,'',query)))continue
 if(customer&&!(x.customer||matched.map(y=>y[0]).join(' ')).toLowerCase().includes(customer))continue
 const tr=body.insertRow()
 if(x.ok){total+=x.qty;if(x.date===day)todayQty+=x.qty}else review++
 const check=!x.ok?'Verify code / qty':!matched.length?'Outside FG list':matched.length>1?'Multiple FG rows':'Check lot'
 for(const v of [x.date,x.code,x.inv||'—',x.customer||'—',String(x.qty),check])tr.insertCell().textContent=v
 }
 $('istatus').textContent='Filtered invoice qty '+total.toLocaleString('en-IN')+' · On dispatch date '+todayQty.toLocaleString('en-IN')+' · Excluded for review '+review+' · '+body.rows.length+' lines'
 }
 function resetInvoices(){
 invoiceVersion++;lines=[];$('ilines').replaceChildren();$('istatus').textContent='';$('invoices').disabled=false
 }
 async function checkInvoices(){
 resetInvoices()
 const start=$('closing').value,stop=day<today?day:today
 if(!start||start>=stop){$('istatus').textContent='Choose a verified closing before '+stop;return}
 const count=(Date.parse(stop)-Date.parse(start))/86400000
 if(count>31){$('istatus').textContent='Select a period of up to 31 days.';return}
 const id=invoiceVersion,all=[]
 $('invoices').disabled=true
 try{
 for(let i=1;i<=count;i++){
 const date=new Date(Date.parse(start)+i*86400000).toISOString().slice(0,10)
 $('istatus').textContent='Reading ERP invoices · '+date
 const res=await fetchDay(date)
 if(id!==invoiceVersion||!host.isConnected)return
 all.push(...invoiceLines(res.inv,date,date))
 }
 lines=all;displayInvoices()
 if(!lines.length)$('istatus').textContent='No invoice rows returned. Verify ERP sync before assuming zero.'
 }catch(e){if(id===invoiceVersion)$('istatus').textContent='Invoice check incomplete · '+e.message}
 finally{if(id===invoiceVersion)$('invoices').disabled=false}
 }
 $('invoices').onclick=checkInvoices
 $('closing').onchange=()=>{resetInvoices();localStorage.setItem('starish.cutoff:'+owner+day,$('closing').value)}
 function validSplit(parts,n){
 return Array.isArray(parts)&&parts.length>0&&parts.every(p=>Array.isArray(p)&&Number.isSafeInteger(p[0])&&p[0]>0&&Number.isSafeInteger(p[1])&&p[1]>0)&&new Set(parts.map(p=>p[0])).size===parts.length&&parts.reduce((sum,p)=>sum+p[1],0)===n
 }
 const sharedTxt=x=>{const d=plan.mark[x[5]];if(!d?.shared)return '';const q=d.parts.filter(p=>d.shared.includes(p[0])).reduce((t,p)=>t+p[1],0);return q+' total · shared '+d.shared.map(v=>'V'+v).join('+')}
 function partsOf(x){
 const d=plan.mark[x[5]]
 if(!d?.n)return []
 return d.parts||[[0,d.n]]
 }
 function assigned(rows,draft=false){
 return rows.flatMap(x=>{
 const parts=partsOf(x)
 if(!parts.length)return [{x,qty:'',v:0}]
 if(draft&&!validSplit(parts,plan.mark[x[5]].n))return [{x,qty:plan.mark[x[5]].n,v:0}]
 if(!validSplit(parts,plan.mark[x[5]].n))throw Error('Check vehicle quantities · '+x[1])
 return parts.map(([v,qty])=>({x,qty,v,key:x[0]+' · V'+v}))
 }).sort((a,b)=>(a.v||Infinity)-(b.v||Infinity)||a.x[0].localeCompare(b.x[0]))
 }
 function allocate(x,button){
 const id=x[5],d=plan.mark[id],n=d?.n
 if(!n)return
 const dlg=document.createElement('dialog')
 dlg.style.cssText='max-width:min(94vw,560px);border:0;border-radius:14px;padding:24px;color:#16354b;box-shadow:0 8px 60px #16354b40'
 dlg.innerHTML='<h2>Choose vehicle / Split qty</h2><p></p><b></b><p>Select the same group for items travelling together. Vehicle number applies to the whole customer group.</p><div></div><button type="button">+ Add vehicle</button><h3 role="status"></h3><footer><button>Apply</button> <button>Cancel</button></footer>'
 const area=dlg.querySelector('div'),[add,apply,cancel]=dlg.querySelectorAll('button')
 dlg.querySelector('p').textContent=x[0]+' · '+x[1]
 dlg.querySelector('b').textContent='Dispatch Plan Qty '+n
 const parts=partsOf(x).map(p=>p.slice())
 const draft=new Map(),groups=new Set([1,2,3,...plan.rows.filter(r=>r[0]===x[0]).flatMap(r=>partsOf(r).map(t=>t[0])).filter(Boolean)])
 function nextGroup(){let v=1;while(groups.has(v)||parts.some(p=>p[0]===v))v++;return v}
 if(parts.length===1&&!parts[0][0])parts[0][0]=1
 function check(){
 const sum=parts.reduce((a,p)=>a+p[1],0),unique=new Set(parts.map(p=>p[0])).size===parts.length
 dlg.querySelector('h3').textContent='Assigned '+sum+' / '+n+' · '+(parts.some(p=>!p[0])?'Choose vehicle':!unique?'Duplicate vehicle':sum>n?'Excess '+(sum-n):sum<n?'Remaining '+(n-sum):validSplit(parts,n)?'Balanced':'Enter positive whole numbers')
 apply.disabled=!validSplit(parts,n);add.disabled=parts.some(p=>!p[0])
 }
 function paint(){
 area.replaceChildren()
 parts.forEach((p,i)=>{
 const line=document.createElement('div')
 line.style.cssText='display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:10px 0'
 const group=document.createElement('select'),plate=document.createElement('input'),qty=document.createElement('input')
 group.setAttribute('aria-label','Vehicle group '+(i+1))
 groups.add(p[0])
 for(const v of [...groups].filter(Boolean).sort((a,b)=>a-b))group.add(new Option('V'+v,String(v)))
 group.add(new Option('+ New group','new'));group.value=String(p[0])
 group.onchange=()=>{p[0]=group.value==='new'?nextGroup():Number(group.value);paint()}
 const k=groupKey(x[0],p[0])
 plate.type='text';plate.inputMode='text';plate.placeholder='KA51AB7778';plate.maxLength=20;plate.autocomplete='off'
 plate.style.cssText='width:145px;text-transform:uppercase';plate.setAttribute('aria-label','Vehicle number '+(i+1))
 plate.value=draft.get(k)??plan.plates?.[k]??''
 plate.oninput=()=>{const pos=plate.selectionStart;plate.value=plate.value.toUpperCase();plate.setSelectionRange(pos,pos);draft.set(k,plate.value.trim())}
 qty.type='number';qty.min=1;qty.step=1;qty.value=p[1]||'';qty.style.width='84px';qty.setAttribute('aria-label','Qty '+(i+1))
 qty.oninput=()=>{p[1]=Number(qty.value);check()}
 for(const [name,el] of [['Group',group],['Vehicle Number',plate],['Qty',qty]]){
 const label=document.createElement('label');label.style.display='grid';label.append(name,el);line.append(label)
 }
 const del=document.createElement('button');del.textContent='Remove';del.disabled=parts.length===1
 del.onclick=()=>{parts.splice(i,1);paint()}
 line.append(del);area.append(line)
 })
 check()
 }
 add.onclick=()=>{let v=1;while(parts.some(p=>p[0]===v))v++;parts.push([v,Math.max(0,n-parts.reduce((a,p)=>a+p[1],0))]);paint()}
 cancel.onclick=()=>dlg.close()
 apply.onclick=()=>{
 if(!validSplit(parts,n)||plan.mark[id]!==d||d.n!==n)return
 const plates={...plan.plates}
 for(const [v] of parts){
 const k=groupKey(x[0],v)
 if(!draft.has(k))continue
 if(plates[k]&&plates[k]!==draft.get(k)&&!confirm('Change '+plates[k]+' to '+(draft.get(k)||'blank')+' for all items in '+k+'?'))return
 plates[k]=draft.get(k)
 }
 plan.plates=plates;fleetSig=''
 d.parts=parts.sort((a,b)=>a[0]-b[0]);plan.approved='';save();queuePlan();button();totals();dlg.close()
 }
 dlg.onclose=()=>dlg.remove()
 root.append(dlg);paint();dlg.showModal()
 }
 function printRows(){if(simple)return plan.rows.filter(x=>plan.mark[x[5]]?.n>0);return plan.rows.filter(x=>(!verify||plan.mark[x[5]]?.n>0)&&(plan.printFlags?.[x[5]]??(plan.mark[x[5]]?.n>0)))}
 const result=document.createElement('div')
 result.style.cssText='white-space:pre-line;padding:8px;color:#086a62'
 $('vehicles').append(result)
 let request=0
 $('suggest').onclick=()=>suggestLoads(false)
 async function suggestLoads(exporting,payload,auto=false){
 const groups=new Map(),names=new Map(),routing=new Map()
 const selected=payload||auto?plan.rows.filter(r=>plan.mark[r[5]]?.n>0):printRows()
 for(const {x,qty,v,key} of assigned(selected,exporting&&!payload)){
 if(exporting&&(!qty||!v))continue
 if(auto&&root.querySelector('#grid input:invalid'))return new Map()
 if(!qty||root.querySelector('#grid input:invalid'))return alert('Enter a valid plan qty for every selected item.')
 const code=String(x[2]||'').trim().toUpperCase()
 if(!groups.has(key)){groups.set(key,new Map());names.set(key,new Map());routing.set(key,{customer:x[0],v})}
 names.get(key).set(code,x[1])
 const items=groups.get(key);items.set(code,(items.get(code)||0)+qty)
 }
 if(!groups.size&&exporting)return new Map()
 if(!groups.size)return alert('Select items and enter plan quantities.')
 const id=++request,frame=document.createElement('iframe')
 frame.hidden=true;result.textContent='Checking selected loads by customer…'
 try{
 const ready=new Promise((resolve,reject)=>{frame.onload=resolve;frame.onerror=reject})
 frame.src=new URL('./vehicle.html?suggestOnly=1&v=8',import.meta.url).href;root.append(frame)
 const rows=await Promise.race([ready.then(()=>frame.contentWindow.suggestDispatch(groups,names,payload,routing)),new Promise((_,reject)=>setTimeout(reject,exporting&&!payload&&!auto?20000:90000))])
 if(id===request)result.textContent=['Estimated per vehicle group · Verify dimensions and rated payload before loading.',...rows].join('\n')
 return new Map([...groups.keys()].map((c,i)=>[c,rows[i].slice(String(c).length+3)]))
 }catch{if(id===request)result.textContent='Suggestions unavailable. Open Vehicle Planner or retry.';return new Map()}
 finally{frame.remove()}
 }
 function totals(){
 const broken=plan.rows.some(x=>plan.mark[x[5]]?.n>0&&!validSplit(partsOf(x),plan.mark[x[5]].n))
 const selected=printRows(),count=selected.length
 const pending=verify?[]:selected.filter(x=>plan.mark[x[5]]?.n>0&&!validSplit(partsOf(x),plan.mark[x[5]].n))
 const blocked=!count||!!root.querySelector('#grid input:invalid')
 $('suggest').disabled=verify?broken:blocked||pending.length>0;$('saveSQL').disabled=false
 $('approve').disabled=broken
 const marks=Object.values(plan.mark).filter(d=>d.n>0)
 $('print').textContent=(simple?'Print (':'Print selected (')+count+')'
 $('print').disabled=$('pdf').disabled=blocked
 $('csv').disabled=blocked||pending.length>0
 const checked=marks.filter(d=>d.v!=null)
 showFleet()
 $('tot').textContent=(classic||verify?shown.length+' shown · ':'')+''+marks.length+' planned · Qty '+marks.reduce((n,d)=>n+d.n,0).toLocaleString('en-IN')+(pending.length?' · '+pending.length+' need vehicle groups':'')+(verify?' · FG checked '+checked.length+'/'+marks.length:'')+(plan.approved?' · FG confirmed':'')
 $('approve').hidden=!verify
 $('pdf').textContent=verify?'FG PDF':'PDF'
 $('vehicles').hidden=verify;request++;result.textContent='';$('csv').textContent=verify?'FG CSV':'Plan CSV'
 }








 function filter(){
 const c=$('customer').value.trim().toLowerCase(),i=$('item').value.trim().toLowerCase()
 shown=[];plan.rows.forEach((x,j)=>{const scope=$('scope').value,date=$('planDate').value,has=!!x[6]?.length
 const jc=$('jcSearch').value.trim().toLowerCase(),code=$('codeSearch').value.trim().toLowerCase()
 const ok=(!code||x[2].toLowerCase().includes(code))&&(!jc||[jobCards(x),...(x[6]||[]).flatMap(p=>[p.jc,p.wo])].some(v=>String(v||'').toLowerCase().includes(jc)))&&(!verify||plan.mark[x[5]]?.n>0)&&match(x,c,i)&&(!date||x[6]?.some(p=>p.date===date))&&((!scope)||scope==='all'||(scope==='mine'&&(plan.mark[x[5]]?.n>0||plan.printFlags?.[x[5]]))||(scope==='app'&&x[6]?.some(p=>p.origin?.startsWith('App')&&(!date||p.date===date)))||(scope==='plan'&&has)||(scope==='old'&&!has&&x[3]>0)||(scope==='stock'&&x[3]>0)||(scope==='check'&&has&&!x[3]));$('rows').rows[j].hidden=!ok;if(ok)shown.push(x)});totals();if(lines.length)displayInvoices()
 }
 function cards(x){
 const preferred=$('planDate').value
 const list=[...(x[6]||[])].filter(p=>p.jc&&p.jc!=='0'&&p.jc!=='-'&&(!p.date||p.date<=day)).sort((a,b)=>Number(b.date===preferred)-Number(a.date===preferred)||String(b.date||'').localeCompare(String(a.date||'')))
 return [...new Set(list.map(p=>String(p.jc).trim()))]
 }
 function jobCards(x){const a=cards(x);return plan.card?.[x[5]]||a[0]||'—'}
 // Latest job card only (plan-date card first). Old job cards are not offered.
 function cardCell(x){return jobCards(x)}
 function draw(){
 const routes=routesForDay()
 datesMenu();$('allocationHeader').hidden=$('actionHeader').hidden=verify
 $('resetPlan').hidden=verify;$('undoPlan').hidden=verify||$('undoPlan').hidden
 const previousScope=$('scope').value
 $('verify').textContent=verify?'Back to planning':'FG verification'
 $('guide').textContent=verify?'Enter stock available for this plan. Zero means none available. Blank means not checked.':'Enter Plan Qty. Use Vehicle / Split Qty to assign V1, V2 or split a row. Use a separate group per vehicle.'
 root.querySelectorAll('.fgcheck').forEach(el=>el.hidden=!verify)
 $('source').textContent=plan.source
 const priorDate=$('planDate').value; const dates=[...new Set(plan.rows.flatMap(x=>(x[6]||[]).map(p=>p.date).filter(Boolean)))].sort().reverse()
 $('planDate').replaceChildren(new Option('All dates',''),...dates.map(v=>new Option(v,v)));if(dates.includes(priorDate))$('planDate').value=priorDate
 $('scope').value=previousScope
 $('names').replaceChildren(...[...new Set(plan.rows.map(x=>x[0]))].map(v=>new Option(v,v)))
 $('rows').replaceChildren()
 for(const x of plan.rows){
 const [c,name,code,q,,id]=x,tr=$('rows').insertRow(),d=plan.mark[id]||{}
 const field=(type,label)=>{const el=document.createElement('input');el.type=type;el.setAttribute('aria-label',label+' '+c+' '+code);return el}
 const tick=field('checkbox','Print'),n=field('number','Plan Qty'),v=field('number','FG verified'),r=field('text','Remarks')
 tick.checked=plan.printFlags?.[id]??(d.n>0)
 n.min=1;v.min=0;n.step=v.step=1;n.value=d.n||'';n.readOnly=verify;v.value=d.v??'';r.value=d.r||''
 const info=document.createElement('details'),title=document.createElement('summary')
 info.open=verify;title.textContent='FG & production';info.append(title)
 const line=t=>{const p=document.createElement('p');p.textContent=t;info.append(p)}
 line('Entry pending does not establish physical status. Check the floor. Auto OQC / strapping excluded.')
 line('Recorded FG: '+(x[7]===false?'Unknown':q)+' · Check physical stock. Do not add production to FG.')
 for(const p of x[6]||[])line(planLabel({6:[p]})+' · '+(p.progress||'Stage data unavailable'))
 const item=document.createElement('div');item.textContent=code+' · '+name
 const card=cardCell(x),metrics=colDefs.map(()=>document.createElement('span'))
 function showStage(){
 const jc=String(jobCards(x)).split(' ')[0],jobs=x[6]||[]
 const matches=jobs.filter(t=>String(t.jc)===jc||(!t.jc&&jobs.length===1))
 const p=matches.find(t=>t.date===$('planDate').value&&t.produced!=null)||matches.find(t=>t.produced!=null)
 metrics[0].textContent=x[7]?q.toLocaleString('en-IN'):'—'
 metrics[1].textContent=p?p.produced.toLocaleString('en-IN'):'—'
 metrics[2].textContent=p?.pendingStage||'—'
 metrics[2].title=p?'No pending stage recorded':'Stage unavailable'
 if(p?.pendingStage)metrics[2].title=p.pendingStage
 }
 if(card?.addEventListener)card.addEventListener('change',showStage)
 showStage();item.append(info)
 const physical=document.createElement('select')
 for(const k of ['Not checked','Physically ready · Entry pending','Ready · Entry matched','Partly ready','Not ready'])physical.add(new Option(k,k))
 physical.value=d.physical||'Not checked'
 const gap=document.createElement('span')
 function update(){gap.textContent=v.value===''?'Pending':String(Number(n.value)-Number(v.value))}
 update()
 for(const value of [tick,card,c,item])tr.insertCell().append(value)
 metrics.forEach((el,i)=>{const cell=tr.insertCell();cell.className=colDefs[i][0];cell.append(el)})
 for(const value of [n,...(verify?[v,gap,physical,r]:[])])tr.insertCell().append(value)
 const split=document.createElement('button')
 function labelSplit(){
 const parts=partsOf(x)
 split.disabled=!parts.length;split.style.whiteSpace='nowrap'
 split.textContent=parts.length&&!parts[0][0]?'Choose group':parts.length?(validSplit(parts,plan.mark[id].n)?parts.map(([v,q])=>'V'+v+' × '+q).join(' / '):'Fix split')+' · Split':'Enter qty'
 }
 if(!verify){tr.insertCell().append(split);labelSplit();split.onclick=()=>allocate(x,labelSplit)}
 const remove=document.createElement('button')
 if(!verify){
 remove.textContent='Remove';tr.insertCell().append(remove)
 remove.hidden=!(d.n>0||tick.checked)
 remove.onclick=()=>{
 if(!confirm('Remove '+name+' for '+c+' from '+day+'?'))return
 delete plan.mark[id];if(plan.printFlags)delete plan.printFlags[id];if(plan.card)delete plan.card[id]
 plan.approved='';save();queuePlan();draw()
 }
 }
 function remember(){remove.hidden=!(n.value||tick.checked);plan.printFlags??={};plan.printFlags[id]=tick.checked}
 tick.onchange=()=>{remember();save(true);totals()}
 function edit(e){
 if(e.target===n){physical.value='Not checked';v.value='';tick.checked=n.value!=='';remember()}
 update()
 if(!plan.mark[id]&&n.value&&cards(x).length){plan.card??={};plan.card[id]??=cards(x)[0]}
 const prior=plan.mark[id]?.parts
 const parts=prior?.length===1&&Number(n.value)>0?[[prior[0][0],Number(n.value)]]:prior||(!plan.mark[id]&&Number(n.value)>0?[[1,Number(n.value)]]:null)
 if(n.value||r.value)plan.mark[id]={parts,physical:physical.value,n:n.validity.valid?Number(n.value):0,v:v.value!==''&&v.validity.valid?Number(v.value):null,r:r.value}
 else delete plan.mark[id]
 labelSplit();showStage()
 plan.approved='';save();queuePlan();totals()
 }
 physical.onchange=n.oninput=v.oninput=r.oninput=edit
 }
 filter()
 renderTruck(routes)
 if(simple&&!review.hidden){board.hidden=true;overview()}
 }
 $('verify').onclick=()=>{if(root.querySelector('#grid input:invalid'))return alert('Check quantities first.');verify=!verify;$('customer').value=$('item').value='';draw()}



















 function replace(rows,source){
 if(!rows.length)return alert('No plan or FG rows found. Existing review retained.')
 if(!source.startsWith('Imported')&&plan.rows.length){
 const ids=new Set(rows.map(x=>x[5]))
 const retained=plan.rows.filter(x=>!ids.has(x[5])&&(plan.mark[x[5]]||plan.printFlags?.[x[5]]))
 plan.rows=rows.concat(retained.map(x=>[...x.slice(0,3),0,0,x[5],[],false]))
 plan.source=source+(retained.length?' '+retained.length+' saved rows missing from refresh. Verify separately.':'')
 save(true);draw();return
 }
 if((Object.keys(plan.mark).length||printRows().length)&&!confirm('Replace this date’s review and clear its decisions and print selections? Download any approved CSV first.'))return
 plan={rows,source,mark:{},qty2:true};save(true);draw()
 }
 async function refresh(){
 if(simple){board.inert=false;showPlan.disabled=false}
 const id=++version;$('load').disabled=true;catalog.clear();readDirectory()
 if(!fetchRows){
 try{
 const [prod,fg]=await Promise.allSettled([fetchProduction(),sql('dsp_items',{p_customer:null,p_q:null})])
 if(id!==version||!host.isConnected)return;stockIndex=new Map();fleetSig=''
 noteItems(fg.value)
 let data={jobs:[],old:(Array.isArray(fg.value)?fg.value:[]).map(x=>({...x,model:x.name}))}
 for(const it of data.old){const k=String(it.code||'').trim().toUpperCase();if(!k)continue;stockIndex.set(k,stockIndex.has(k)?null:it)}
 let note='Production unavailable. '
 try{data=productionPlans(prod.value,day,data,day<today?day:today,simple);note='Production App · '+data.appCount+' job cards. '}catch{}
 if(!data.old.length)note+='FG list unavailable. '
 const history=(Array.isArray(prod.value)?prod.value:[]).map(r=>r?.data||{}).filter(d=>d.Customer&&d['Item Code']).map(d=>({customer:d.Customer,code:d['Item Code'],model:d['Model Name']||d['Item Name']||d['Item Description']||''}))
 const rows=suggestions({...data,old:[...data.old,...history]})
 for(const row of rows){const it=stockIndex.get(row[2]);if(it&&customerKey(it.customer)===customerKey(row[0])&&it.stock!=null&&it.stock!==''&&Number.isFinite(+it.stock)){row[3]=+it.stock;row[7]=true}}
 if(rows.length)replace(rows,note+'Check current FG before loading.')
 else $('source').textContent=note+'No items returned. Retry refresh.'
 }catch(e){$('source').textContent=e.message}
 finally{if(id===version)$('load').disabled=false}
 return
 }
 const asOf=day<today?day:today
 try{let d=await batches(fetchRows,asOf,(count,from,to)=>{$('source').textContent='Loading FG · '+count+'/30 days checked · '+from+' to '+to},()=>id===version&&host.isConnected).catch(err=>{if(!fetchProduction||plan.rows.length)throw err;return {jobs:[],old:[],days:0}});if(id!==version||!host.isConnected)return
 let status='Plan vs FG only. '
 if(fetchProduction){
  $('source').textContent='Checking Production App job cards…'
  try{
   d=productionPlans(await fetchProduction(),day,d,asOf)
   status='Production App · '+d.appCount+' job cards + Plan vs FG. '
  }catch{
   if(id!==version||!host.isConnected)return
   if(plan.rows.length){$('source').textContent='Production App unavailable. Saved list retained. Retry Refresh Plan + FG.';return}
   status='Production App unavailable. Plan vs FG only. Retry refresh. '
  }
  if(id!==version||!host.isConnected)return
 }
 const rows=suggestions(d);$('source').textContent=plan.source
 if(!rows.length){$('source').textContent='No plans or FG returned for '+d.days+' days. '+plan.source;return}
 if(d.days<30&&plan.rows.length){$('source').textContent='FG timed out after '+d.days+' days. Saved review retained. '+plan.source;return}
 replace(rows,status+(!d.days?'FG unavailable · verify before dispatch. ':d.days<30?'Partial FG results. ':'')+(day>today?'Advance plan for '+day+' · Production plans through '+day+' · FG checked through '+asOf:'Production window · 30 days ending '+day)+' + old FG. Includes zero-FG plans. Plan qty is not added to stock. Latest FG entry '+(d.fg_last||'unknown')+'. Checked '+new Date().toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})+' IST.')
 }catch(e){if(id===version)$('source').textContent='Refresh failed. '+e.message+' · '+plan.source}
 finally{if(id===version)$('load').disabled=false}
 }
 function buildCopy(){
 const rows=[],mark={},printFlags={},card={}
 for(const x of plan.rows){
 const id=x[5],d=plan.mark[id]
 if(!d?.n)continue
 if(!Number.isSafeInteger(d.n)||d.n<1||mark[id])throw Error('Check quantities and duplicate items.')
 rows.push([...x.slice(0,3),0,0,id,[],false])
 mark[id]={n:d.n,parts:d.parts||null,v:null,r:'',physical:'Not checked'}
 printFlags[id]=plan.printFlags?.[id]??true
 const jc=jobCards(x).replace(/ \(latest\)$/,'')
 if(jc&&jc!=='—')card[id]=jc
 }
 if(!rows.length)throw Error('No planned quantities on '+day)
 return {rows,mark,printFlags,card,qty2:true,approved:'',source:'Copied from '+day+' · Refresh Plan + FG for current stock.'}
 }
 $('copyNext').onclick=async()=>{
 const msg=$('sqlMessage'),rev=editNo,sourceDay=day,btn=$('copyNext')
 btn.disabled=true
 try{
 if(root.querySelector('#grid input:invalid'))throw Error('Check quantities first.')
 const target=new Date(Date.parse(day)+86400000).toISOString().slice(0,10)
 const draft=buildCopy(),qty=Object.values(draft.mark).reduce((n,d)=>n+d.n,0)
 const {plannerOwner}=await import('./dispatch-menu.js?v=1')
 const dest=plannerOwner()
 if(!dest||!sql)throw Error('Open Dispatch Planning with an authorized portal login.')
 const k='starish.dispatch.qty2:'+dest+':'+target
 msg.textContent='Checking '+target+'…'
 const remote=await sql('dsp_dayplan_get',{p_date:target})
 if(!host.isConnected||rev!==editNo||day!==sourceDay||dest!==plannerOwner())return
 if(remote&&Object.keys(remote).length)throw Error('A shared plan already exists for '+target+'. No changes made.')
 const old=JSON.parse(localStorage.getItem(k)||'null')
 if(old&&(Object.keys(old.mark||{}).length||Object.values(old.printFlags||{}).some(Boolean)||old.approved||old.rows?.length))throw Error('A local plan already exists for '+target+'. No changes made.')
 if(!confirm('Copy '+draft.rows.length+' items · Qty '+qty+' from '+day+' to Dispatch Planning on '+target+'? Original retained. FG verification starts blank.')){msg.textContent='Copy cancelled.';return}
 const encoded=JSON.stringify(draft)
 localStorage.setItem(k,encoded)
 if(localStorage.getItem(k)!==encoded)throw Error('Could not verify copied plan.')
 if(owner===dest)datesMenu()
 msg.textContent='Copied to Dispatch Planning · '+target+' · '+draft.rows.length+' items · Qty '+qty+' · Local draft. Original retained.'
 }catch(e){msg.textContent=e.message}
 finally{btn.disabled=false}
 }
 function openDay(){
 if(simple){board.inert=false;showPlan.disabled=false;review.hidden=true;showPlan.textContent='Show Plan'}
 activeV=1;slot={};classic=false
 clearExtra();$('planDate').value='';fleetSig=''
 $('sqlMessage').textContent='';sqlBase=null;editNo++
 clearComparison();$('scope').value=$('customer').value=$('item').value='';verify=false; version++;$('load').disabled=false;day=$('day').value||today;$('day').value=day;$('calendar').value=day
 resetInvoices()
 $('closing').value=localStorage.getItem('starish.cutoff:'+owner+day)||(day==='2026-12-17'?'2026-12-15':'')
 key='starish.dispatch.qty2:'+owner+':'+day
 const old=localStorage.getItem(key)
 plan=old?JSON.parse(old):{rows:[],mark:{},source:'No saved review. Refresh Plan + FG.'};sqlBase=plan.loadingBase??null;draw()
 if(!plan.source.startsWith('Imported')){
 const rev=editNo
 const ready=refresh(),stamp=version
 if(sql&&Object.values(plan.mark).some(d=>d.n>0)){
 if(plan.syncPending)queuePlan()
 else if(!plan.loadingBase)syncMessage('Local draft · Save plan to SQL',true)
 else syncMessage('Local copy · Open SQL plan for latest changes')
 }
 // Always show the latest shared (SQL) plan, unless this device still has unsaved edits
 if(sql&&!plan.syncPending){
 board.inert=true;showPlan.disabled=true
 ready.then(()=>{if(version===stamp&&rev===editNo&&!plan.syncPending)return shared(false,true)})
 .finally(()=>{if(version===stamp){board.inert=false;showPlan.disabled=false}})
 }
 }
 }
 function compareJobs(jobs,date){
 const norm=v=>String(v||'').trim().replace(/\s+/g,' ').toUpperCase()
 const groups=new Map()
 for(const j of jobs){
 const code=norm(j.item)
 if(!code||!norm(j.customer))continue
 const k=JSON.stringify([norm(j.customer),code])
 for(const [dt,num,q] of j.disp||[]){
 if(String(dt).slice(0,10)!==date)continue
 if(!groups.has(k))groups.set(k,new Map())
 const invoices=groups.get(k),id=norm(num),qty=Number(q)
 if(!id||!(qty>0)||invoices.has(id)&&invoices.get(id)!==qty)invoices.set(id,null)
 else invoices.set(id,qty)
 }
 }
 return plan.rows.filter(x=>plan.mark[x[5]]?.n>0).map(x=>{
 const n=plan.mark[x[5]].n,inv=groups.get(JSON.stringify([norm(x[0]),norm(x[2])]))
 const actual=inv&&![...inv.values()].includes(null)?[...inv.values()].reduce((a,b)=>a+b,0):null
 return [x[0],x[2]+' · '+x[1],n,actual??'Check',actual==null?'—':n-actual,actual==null?'Verify invoice':actual===n?'Matched':actual<n?'Short':'Extra',inv?[...inv.keys()].join(', '):'No match']
 })
 }
 $('comparePlan').onclick=async()=>{
 const box=$('comparison'),id=++comparisonId
 if(day>today){box.textContent='Advance plan · Actual dispatch can be checked on '+day;return}
 if(readJobs&&!Object.values(plan.mark).some(m=>m.n>0)){box.textContent='No saved quantities for '+day+' in this browser.';return}
 box.textContent='Reading Job Status dispatch records…'
 try{
 if(!readJobs&&sql){
 const records=await sql('dsp_plan_vs_actual_items',{p_from:day,p_to:day})
 if(id!==comparisonId)return
 const table=document.createElement('table')
 const header=table.insertRow()
 for(const h of ['Customer','Code','Item','SQL plan','Invoice','Plan − Invoice'])header.insertCell().textContent=h
 for(const g of records||[])for(const i of g.items||[]){
 const row=table.insertRow()
 for(const v of [g.customer,i.code,i.name,i.plan??'—',i.actual??'Check',i.actual==null?'—':Number(i.plan||0)-i.actual])row.insertCell().textContent=v
 }
 box.replaceChildren(day+' · Shared SQL plan vs invoices · '+(table.rows.length-1)+' lines',table);return
 }
 const data=await readJobs()
 if(id!==comparisonId)return
 if(!Array.isArray(data?.jobs))throw Error('Job Status unavailable')
 const rows=compareJobs(data.jobs,day)
 const table=document.createElement('table'),head=table.createTHead().insertRow()
 for(const h of ['Customer','Item','Plan','Actual','Plan − Actual','Status','Invoice']){const th=document.createElement('th');th.textContent=h;head.append(th)}
 const body=table.createTBody()
 for(const row of rows){const tr=body.insertRow();for(const v of row)tr.insertCell().textContent=v}
 box.replaceChildren(day+' · '+(plan.approved?'FG confirmed':'Draft')+' · Plan '+rows.reduce((a,r)=>a+r[2],0)+' · Matched invoice qty '+rows.reduce((a,r)=>a+(Number(r[3])||0),0)+' · Check '+rows.filter(r=>r[3]==='Check').length+' items. Job Status only (45-day request). Same customer, code and date. Repeated invoice numbers counted once per item. Check missing or split invoices in ERP.',table)
 }catch(e){if(id===comparisonId)box.textContent='Cannot check invoices · '+e.message}
 }
 const pendingWrites=new Map()
 function syncMessage(message,bad=false){
 const msg=$('sqlMessage')
 msg.textContent=message;msg.style.color=bad?'#a93419':'#096b62'
 }
 function queuePlan(now=false){
 if(!sql||verify)return
 let out
 try{
 if(root.querySelector('#grid input:invalid'))throw Error('Check quantities')
 out=packDay()
 }catch(e){syncMessage('Not saved to SQL · '+e.message,true);return}
 const entries=unpackDay(out)
 const date=day,k=key
 let task=pendingWrites.get(k)
 if(task){clearTimeout(task.timer);task.next=null}
 if(!entries.length){if(!task?.running)pendingWrites.delete(k);syncMessage('Empty draft. Use Delete plan to clear a shared plan.',true);return}
 if(!task){task={base:sqlBase};pendingWrites.set(k,task)}
 task.next={out,entries,rev:editNo}
 plan.syncPending=true;save(true)
 syncMessage('Saving plan… ('+entries.length+' items)')
 const start=async()=>{
 if(task.running||!task.next)return
 task.running=true
 const {out,entries,rev}=task.next;task.next=null
 const report=(v,b)=>{if(k===key&&host.isConnected&&!task.next)syncMessage(v,b)}
 try{
 const read=async()=>{const data=await sql('dsp_dayplan_get',{p_date:date})??{};unpackDay(data);return data}
 let remote=await read()
 const base=JSON.stringify(remote),prior=unpackDay(remote)
 if(JSON.stringify(prior)!==JSON.stringify(entries)){
 if((prior.length||task.base!==null)&&base!==task.base)throw Error('Shared plan changed. Open saved plan before editing.')
 if(prior.some(([c,code])=>remote[c].meta?.[code]?.source!=='dispatch-portal'))throw Error('Legacy plan protected')
 if(task.next)return
 if(JSON.stringify(await read())!==base)throw Error('SQL plan changed. Reopen saved plan.')
 if(task.next)return
 await sql('dsp_dayplan_save',{p_date:date,p_day:out})
 remote=await read()
 if(JSON.stringify(unpackDay(remote))!==JSON.stringify(entries))throw Error('Read-back differs. Check saved plan.')
 }
 task.base=JSON.stringify(remote)
 const local=JSON.parse(localStorage.getItem(k)||'null')
 if(k===key&&host.isConnected){
 sqlBase=task.base;plan.loadingBase=task.base;plan.syncPending=!!task.next||rev!==editNo
 save(true)
 }else if(local&&local.syncPending&&local.loadingBase===task.originalBase){
 local.loadingBase=task.base;local.syncPending=!!task.next;localStorage.setItem(k,JSON.stringify(local))
 }
 report('✓ Plan auto-saved · '+date+' · '+entries.length+' items · Qty '+entries.reduce((n,e)=>n+e[2],0).toLocaleString('en-IN'))
 }catch(e){report('Not confirmed in SQL · '+(e.message||'Retry Save plan'),true)}
 finally{
 task.running=false
 if(task.next)task.timer=setTimeout(start,100)
 else pendingWrites.delete(k)
 }
 }
 task.originalBase=plan.loadingBase
 task.timer=setTimeout(start,now?0:500)
 }
 function packDay(){
 const out=Object.create(null)
 for(const x of plan.rows){
 const n=plan.mark[x[5]]?.n
 if(!n)continue
 const [customer,name,code]=x
 if(!Number.isSafeInteger(n)||n<1||!code||/^(no code|nil|na|n\/a|-|__proto__|constructor|prototype)$/i.test(code)||customer==='Check customer')throw Error('Check item code and quantity for '+name)
 const group=out[customer]??={items:Object.create(null),meta:Object.create(null),trucks:[]}
 if(group.items[code])throw Error('Duplicate '+code)
 group.items[code]=n
 const raw=partsOf(x),parts=validSplit(raw,n)?raw:null
 for(const [v,qty] of parts||[]){
 let truck=group.trucks.find(t=>t.group==='V'+v)
 if(!truck){truck={group:'V'+v,vehicle_no:plan.plates?.[groupKey(customer,v)]||'',vehicle:'V'+v,items:[]};group.trucks.push(truck)}
 truck.items.push({code,name,qty})
 }

 group.meta[code]={customer,code,name,jc:jobCards(x),source:'dispatch-portal',parts,shared:plan.mark[x[5]]?.shared||undefined,vehicleNumbers:(parts||[]).map(([v])=>plan.plates?.[groupKey(customer,v)]||'')}
 }
 return out
 }
 function unpackDay(data){
 if(!data||typeof data!=='object'||Array.isArray(data))throw Error('Unexpected day plan')
 const rows=[]
 for(const [customer,g] of Object.entries(data)){
 if(!g?.items||Array.isArray(g.items))throw Error('Unknown plan format')
 for(const [code,n] of Object.entries(g.items)){
 if(!Number.isSafeInteger(+n)||+n<=0)throw Error('Check SQL quantity')
 rows.push([customer,code,+n,g.meta?.[code]?.name||code,g.meta?.[code]?.jc||'',g.meta?.[code]?.parts||null,g.meta?.[code]?.vehicleNumbers||[],g.meta?.[code]?.shared||null])
 }
 }
 return rows.sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)))
 }
 async function shared(write,silent=false){
 if(pendingWrites.has(key))return syncMessage('SQL save in progress. Please wait.',true)
 const date=day,rev=editNo,msg=$('sqlMessage')
 const current=()=>day===date&&rev===editNo&&host.isConnected
 const read=async()=>{const d=(await sql('dsp_dayplan_get',{p_date:date}))??{};unpackDay(d);return d}
 $('saveSQL').disabled=$('loadSQL').disabled=true
 try{
 msg.textContent='Checking SQL plan for '+date
 const old=await read(),list=unpackDay(old),base=JSON.stringify(old)
 if(!current())return
 if(!write){
 if(!list.length){if(simple){msg.textContent='New plan';return}msg.textContent='No shared plan for '+date+'. Local draft unchanged.';return}
 if(!silent&&(Object.keys(plan.mark).length||printRows().length)&&!confirm('Open '+list.length+' SQL items for '+date+' and replace this local draft, including local FG checks?')){msg.textContent='Local draft retained.';return}
 slot={};activeV=1
 const next={...plan,rows:[...plan.rows],plates:{},card:{},mark:{},printFlags:{},approved:''}
 for(const [customer,code,n,name,jc,parts,nums,sharedV] of list){
 if(parts&&!validSplit(parts,n))throw Error('Check saved vehicle split for '+code)
 const x=suggestions({jobs:[{customer,code,model:name}]})[0]
 if(next.mark[x[5]])throw Error('Duplicate item. Check customer names.')
 if(!next.rows.some(r=>r[5]===x[5]))next.rows.push(x)
 parts?.forEach(([v],i)=>{if(nums[i])next.plates[groupKey(customer,v)]=String(nums[i])})
 next.mark[x[5]]={n,parts,v:null,r:'',physical:'Not checked'};if(Array.isArray(sharedV)&&sharedV.length===2)next.mark[x[5]].shared=sharedV
 if(jc&&jc!=='—')next.card[x[5]]=String(jc).replace(/ \(latest\)$/,'')
 }
 const before=plan;plan=next
 if(!save()){plan=before;return}
 fleetSig='';sqlBase=base;{plan.loadingBase=base;plan.syncPending=false;save(true)}switchPlan(true);msg.textContent='Opened SQL · '+date+' · '+list.length+' items';return
 }


















 }catch(e){if(current())msg.textContent=e.message}
 finally{$('saveSQL').disabled=$('loadSQL').disabled=false}
 }
 $('saveSQL').textContent='Sync to SQL';$('saveSQL').onclick=()=>queuePlan(true)
 $('loadSQL').onclick=()=>shared(false)
 function switchPlan(mine){
 clearExtra();$('planDate').value=''; verify=false;$('customer').value=$('item').value='';$('scope').value=mine?'mine':'';draw()
 }
 $('editPlan').onclick=()=>switchPlan(true)
 $('addPlan').onclick=()=>{switchPlan(false);$('customer').focus()}
 $('past').onchange=()=>{if($('past').value){$('day').value=$('past').value;openDay();switchPlan(true)}}
 $('resetPlan').onclick=()=>{
 if(pendingWrites.has(key))return syncMessage('Wait for SQL confirmation',true)
 const count=plan.rows.filter(x=>plan.mark[x[5]]||plan.printFlags?.[x[5]]).length
 if(!count)return alert('No plan to delete on '+day)
 if(!confirm('Delete all '+count+' rows for '+day+' including hidden selections and FG verification? This replaces the previous undo copy for this date. Other dates and ERP will stay unchanged.'))return
 const old=localStorage.getItem(key)
 if(!old||JSON.stringify(JSON.parse(old).mark)!==JSON.stringify(plan.mark))return alert('Saved plan differs. Reopen the date before deleting.')
 try{localStorage.setItem('backup:'+key,old)}catch{return alert('Backup failed. Plan retained.')}
 const prior=plan
 plan={rows:plan.rows,source:plan.source,mark:{},qty2:true}
 if(!save()){plan=prior;return}
 switchPlan(false)
 }
 $('undoPlan').onclick=()=>{
 const old=localStorage.getItem('backup:'+key)
 if(!old||!confirm('Restore deleted plan for '+day+'? This replaces the current plan for this date.'))return
 const restored=JSON.parse(old),ids=new Set(plan.rows.map(x=>x[5]))
 const before=plan;plan={...restored,rows:plan.rows.concat(restored.rows.filter(x=>!ids.has(x[5])))}
 if(!save()){plan=before;return}
 localStorage.removeItem('backup:'+key);switchPlan(true)
 }
 $('scope').onchange=filter;$('planDate').onchange=draw
 $('calendar').onchange=()=>{if(!$('calendar').value){$('calendar').value=day;return}
 if($('calendar').value!==day){$('day').value=$('calendar').value;openDay()}}
 $('day').onchange=openDay;$('load').onclick=simple?()=>{const r=refresh();if(sql&&!plan.syncPending)Promise.resolve(r).then(()=>shared(false,true))}:refresh
 $('customer').oninput=$('item').oninput=filter
 $('clear').onclick=()=>{clearExtra();$('scope').value=$('planDate').value='';$('customer').value=$('item').value='';filter()}
 $('approve').onclick=()=>{
 const selected=plan.rows.filter(x=>plan.mark[x[5]]?.n>0)
 if($('load').disabled)return alert('Wait for the FG refresh to finish.')
 if(root.querySelector('#grid input:invalid')||!selected.length)return alert('Check plan and FG quantities.')
 const bad=selected.find(x=>plan.mark[x[5]].v==null)
 if(bad)return alert('Verify FG quantity for '+bad[2]+' first.')
 if(confirm('Confirm FG verification for '+selected.length+' items (including any shortages) across all filters for '+day+'?')){plan.approved=new Date().toLocaleString('en-IN',{timeZone:'Asia/Kolkata'});save();totals()}
 }
 const values=x=>{const d=plan.mark[x[5]];if(!verify)return [x[0],x[1]||x[2],jobCards(x),d?.n||""];return [jobCards(x),x[0],x[2]+' · '+x[1]+' '+(x[6]||[]).map(p=>(p.jc?'JC '+p.jc+' ':'')+(p.progress||'Stage unknown')).join(' | '),d?.n||'',d?.v??'',d?.v==null?'':d.n-d.v,[d?.physical,d?.r].filter(Boolean).join(' · ')]}
 const headers=()=>verify?['Job Card No','Customer','Item','Plan Qty','FG verified','Gap','Physical check / notes']:['Customer Name','Item Name','Job Card No','Dispatch Plan Qty']
 async function sheet(chosen){
 const rows=chosen.map(values)
 if(verify)return rows
 const rev=editNo
 const loads=await suggestLoads(true)
 if(verify||rev!==editNo)return null
 return splitLines(chosen,loads)
 }
 function splitLines(chosen,loads){
 return assigned(chosen,true).map(({x,v,key,qty})=>[...values(x).slice(0,3),plan.mark[x[5]]?.shared?.includes(v)?sharedTxt(x)+' (load as needed)':qty,v?'V'+v+(plan.plates?.[key]?'\n'+plan.plates[key]:''):qty?'Pending':'—',v?(loads?.get(key)||'Check in Vehicle Planner'):qty?'Vehicle pending':'—'])
 }
 $('pdf').onclick=async()=>{
 const cols=verify?headers():['Customer Name','Item Name','Job Card No','Load Qty','Group / No.','Suggested Vehicle'],chosen=printRows()
 if(!chosen.length)return
 try{
 const status=!verify?"Dispatch planning":plan.approved&&chosen.every(x=>plan.mark[x[5]]?.v!=null)?'Confirmed rows · '+plan.approved:'Draft for review'
 const data=await sheet(chosen)
 if(!data)return alert('Selection changed. Download again.')
 const blob=dispatchPDF(day,cols,data,status)
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=(verify?'FG_Verification_':'Dispatch_Vehicle_Plan_')+day+'.pdf';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
 }catch(e){alert('PDF export failed: '+e.message+'. Use Print selected and Save as PDF.')}
 }
 $('print').onclick=async()=>{
 const cols=verify?headers():['Customer Name','Item Name','Job Card No','Load Qty','Group / No.','Suggested Vehicle'],chosen=printRows();if(!chosen.length)return alert('Tick at least one item to print.')
 const w=window.open('','_blank');if(!w)return alert('Allow print pop-ups for this portal.')
 const doc=w.document;doc.title='Dispatch '+day
 doc.body.textContent='Preparing plan…';const data=await sheet(chosen);if(w.closed)return;if(!data){doc.body.textContent='Selection changed. Print again.';return}doc.body.textContent=''
 const style=doc.createElement('style');style.textContent='td:first-child{white-space:pre-line}td:nth-child(5){font-weight:bold;color:#086a62}@page{size:A4 landscape;margin:10mm}body{font:10pt Arial;color:#14334a}table{width:100%;border-collapse:collapse}td,th{padding:5px;border:1px solid #9aafb9;height:9mm}td:nth-child(7){width:19%}tr{break-inside:avoid}th{background:#eef5f5}'
 doc.head.append(style)
 const title=doc.createElement('h2');title.textContent='STARISH  /  '+(verify?'FG verification':'Dispatch plan')+'  ·  '+day+'  /  '+data.length+' lines'
 const table=doc.createElement('table');doc.body.append(title,verify?'FG Manager: check oldest stock first. Gap = Plan Qty minus verified qty. Blank means unchecked.':'Count suggested weight once per vehicle.',table)
 const hr=table.createTHead().insertRow();for(const col of cols){const th=doc.createElement('th');th.textContent=col;hr.append(th)}
 let body,groupCell,last
 for(const row of data){
 const group=!verify&&/^V\d/.test(row[4])?JSON.stringify([row[0],row[4]]):null
 const same=group&&group===last
 if(!same){body=table.createTBody();body.style.breakInside='avoid'}
 if(group&&!same){const head=body.insertRow().insertCell();head.colSpan=6;head.style.cssText='background:#14334a;color:white;font-weight:bold';head.textContent=row[4].replace('\n',' · ')+'   /   '+row[0]}
 const tr=body.insertRow()
 row.forEach((v,i)=>{if(i===4&&same){groupCell.rowSpan++;return}
 const cell=tr.insertCell();cell.textContent=v
 if(i===4&&group){groupCell=cell;cell.style.cssText='white-space:pre-line;text-align:center;vertical-align:middle;font-weight:bold;background:#e2f3ef'}})
 last=group
 }
 doc.body.append(doc.createElement('br'),'Dispatch in-charge ___________________    Time __________'+(verify?'    FG Manager _____________________':''));w.print()
 }
 $('csv').onclick=()=>{
 if(!printRows().length)return
 const cols=headers(),lines=!verify?[[...cols.slice(0,3),'Load Qty','Vehicle Group'],...splitLines(printRows()).map(r=>r.slice(0,5))]:[['Date',...cols,'Confirmed IST'],...printRows().map(x=>[day,...values(x),plan.mark[x[5]]?.v!=null?plan.approved||'':''])]
 const csv=lines.map(line=>line.map(v=>'"'+String(v).replace(/^(\s*[=+@-])/,"'$1").replaceAll('"','""')+'"').join(',')).join('\r\n')
 const a=document.createElement('a');a.download=(verify?'FG_Verification_':'Dispatch_')+day+'.csv';a.href=URL.createObjectURL(new Blob(['\uFEFF'+csv],{type:'text/csv'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
 }
 const legacy=$('difference')
 legacy.innerHTML='<summary>FG vs Invoice Difference / previous review</summary><button type="button">Open previous review & invoice report</button>'
 legacy.querySelector('button').onclick=()=>{
  const view=document.createElement('div')
  const close=document.createElement('button')
  close.textContent='← Back to quantity plan'
  const panel=document.createElement('div')
  view.append(close,panel)
  host.after(view);host.style.display="none"
  close.onclick=()=>{view.remove();host.style.display=""}
  previous(panel,owner,fetchRows,close.onclick,fetchDay,fetchProduction)
  panel.shadowRoot?.querySelector('#file')?.closest('label')?.remove()
 }
 // Same rule as SQL dsp_cust_key: ignore (KA)/(Hosur) brackets, Pvt/Private/Ltd/Limited/India, spaces and dots.
 const customerKey=v=>String(v||'').toLowerCase().replace(/\([^)]*\)/g,'').replace(/\b(private|pvt|limited|ltd|india)\b/g,'').replace(/[^a-z0-9]/g,'').toUpperCase()
 const catalog=new Map()
 let directory=[],directoryReady=Promise.resolve()
 function readDirectory(){
 if(!sql)return
 const v=version
 directoryReady=Promise.resolve().then(()=>sql('dsp_customers',{})).then(list=>{
 if(v!==version||!Array.isArray(list))return
 directory=list.map(x=>String(x.customer||'').trim()).filter(Boolean)
 if($('party')){addNames($('party'));$('party').refreshList?.()}
 }).catch(()=>{})
 }
 function addNames(select){
 const names=new Map(Array.from(select.options,o=>[customerKey(o.value),o.value]))
 for(const c of directory.concat([...new Set(plan.rows.map(x=>x[0]))].sort()))if(!names.has(customerKey(c))){
 names.set(customerKey(c),c);select.add(new Option(c,c))
 }
 }
 function sameName(a,b){
 const norm=v=>customerKey(v).replace(/[.\s_-]/g,'')
 return !!norm(a)&&norm(a)===norm(b)
 }
 function customerRows(list,c){
 return suggestions({old:list.filter(x=>sameName(x.customer,c)).map(x=>({...x,customer:c}))})
 }
 const presetVehicles=[
 ['KA51AF6847','32 ft'],['KA51AJ2150','32 ft'],['KA51AJ2149','22 ft'],
 ['KA51AA7207','22 ft'],['KA51AB7778','22 ft'],['KA51C1224','22 ft'],
 ['KA51B2362','14 ft'],['KA51AH6449','Shivyaa'],['KA51AH6450','Shivyaa']
 ]
 const plateId=v=>String(v||'').toUpperCase().replace(/[^A-Z0-9]/g,'')
 let activeV=1,classic=false,slot={},pendingPick=null
 const board=document.createElement('section'),mode=document.createElement('button')
 board.id='truck';$('tot').after(board);tools.append(mode)
 mode.onclick=()=>{classic=!classic;draw()}
 root.querySelector('style').textContent+=`
 #truck{margin:12px 0;border:1px solid #bfd7d3;padding:14px;border-radius:10px;overflow:auto}
 #truck .matches{max-height:210px;overflow:auto;border:1px solid #bdd5cf;border-radius:6px;background:white;margin-bottom:10px}
 #truck .matches div{cursor:pointer;padding:9px 12px;border-bottom:1px solid #edf2f1}
 #truck .matches div:hover,#truck .matches [aria-selected=true]{background:#d9f3ee;color:#104d47}
 #partyText,#lookup{width:min(440px,75vw)}
 #truck .bar{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:8px 0 16px}
 #truck select{max-width:min(480px,85vw)}#truck input[type=number]{width:105px}
 #truck .bar label{display:grid;gap:5px;font-size:13px;font-weight:600}
 #truck .bar{align-items:end}#truck td{vertical-align:middle}
 #truck .pick{background:#edf7f5;padding:12px;border-radius:8px}
 #truck small{display:block;margin:4px 0;color:#456}
 #truck .warn{color:#904314}#truck button{white-space:nowrap}
 :host(.byTruck) :is(#find,#grid,#editPlan,#addPlan,#fleet input){display:none!important}
 `
 function syncTruck(){
 colDefs.forEach(([cls],i)=>board.querySelectorAll('.'+cls).forEach(el=>el.hidden=!columns.querySelectorAll('input')[i].checked))
 }
 columns.addEventListener('change',syncTruck)
 function routesForDay(){
 const map=new Map(),used=new Set(),moves=new Map()
 const list=assigned(plan.rows.filter(x=>plan.mark[x[5]]?.n),true).filter(t=>t.v)
 for(const t of list)used.add(t.v)
 let next=1
 for(const {x,v,key} of list){
 if(moves.has(key))continue
 let id=v
 if(map.has(v)){
 while(used.has(next))next++
 id=next;used.add(id)
 plan.plates??={};plan.plates[groupKey(x[0],id)]=plan.plates[key]||''
 }
 moves.set(key,id);map.set(id,x[0])
 }
 for(const {x,v,key} of list){
 const id=moves.get(key)
 if(id!==v){const d=plan.mark[x[5]];d.parts=d.parts.map(([a,b])=>[a===v?id:a,b])}
 }
 return map
 }
 function renderTruck(routes){
 mode.hidden=simple||verify;mode.textContent=classic?'Vehicle planning':'All items'
 host.classList.toggle('byTruck',!classic&&!verify)
 board.hidden=classic||verify
 if(board.hidden)return
 if(!routes.size&&!plan.rows.some(x=>plan.mark[x[5]]?.n)&&!slot.v)activeV=1
 if(!routes.has(activeV)&&slot.v!==activeV)activeV=Math.min(...routes.keys(),routes.size?Infinity:1)
 const customer=routes.get(activeV)||(slot.v===activeV?slot.customer:'')||''
 const key=groupKey(customer,activeV)
 // No customer yet: search every customer's items; picking one fills the customer box.
 const items=customer?plan.rows.filter(x=>customerKey(x[0])===customerKey(customer)):plan.rows.slice()
 const part=x=>partsOf(x).find(p=>p[0]===activeV)?.[1]||0
 const loaded=items.filter(x=>x[0]===customer&&part(x))
 const remaining=plan.rows.filter(x=>plan.mark[x[5]]?.n&&!validSplit(partsOf(x),plan.mark[x[5]].n))
 board.innerHTML=`<div class="bar">
 <label>1 · Vehicle<select id="trip"></select></label>
 <label>Vehicle number<select id="fleetPick"><option value="">Select vehicle</option><option value="other">Other transport / Number pending</option></select></label>
 <label id="externalPlate" hidden>Other vehicle number<input id="reg" maxlength="20" placeholder="Enter now or later" autocomplete="off"></label>
 <label>2 · Customer<input type="search" id="partyText" placeholder="Select customer name" autocomplete="off"></label><select hidden id="party"><option value="">Select customer</option></select>
 <button id="nextTrip">Complete &amp; add vehicle</button></div>
 <div hidden class="matches" role="listbox" id="partyList"></div><div id="unplaced" class="warn"></div>
 <div id="lines"><h3 id="tripTitle"></h3>
 <table><thead><tr><th>Print</th><th>Item / Code</th><th>Job Card</th><th class="fgQty">FG Qty</th><th class="prodQty">Production Qty</th><th class="pendingName">Pending Stage</th><th>Load Qty</th><th></th></tr></thead><tbody id="cargo"></tbody></table>
 <form id="pickForm" class="bar pick"><label>3 · Item name / Job card / Code<input autocomplete="off" type="search" id="lookup" placeholder="Item, job card or code"></label>
 <select hidden id="choice"></select>
 <label>Load Qty<input id="amount" type="number" min="1" step="1" required></label>
 <label>Also load in (2nd vehicle)<select id="also"><option value="">No – this vehicle only</option></select></label><label id="also2L" hidden>2nd vehicle number<select id="also2"><option value="">Number later</option></select><input id="also2x" placeholder="Other vehicle number" hidden></label>
 <button id="put">Add item</button></form><div hidden class="matches" role="listbox" id="itemList"></div><div id="moreMatches"></div><div id="catalogStatus" role="status"></div><div id="detail"></div></div>`
 const trip=$('trip'),reg=$('reg'),party=$('party'),search=$('lookup'),choice=$('choice'),amount=$('amount')
 for(const v of [...new Set([...routes.keys(),activeV])].sort((a,b)=>a-b)){
 const c=routes.get(v)
 trip.add(new Option('V'+v+'  '+(c?plan.plates?.[groupKey(c,v)]||c:''),v))
 }
 trip.value=activeV
 trip.onchange=()=>{activeV=+trip.value;slot={};draw()}
 reg.value=loaded.length?plan.plates?.[key]||'':slot.number||''
 const fleetPick=$('fleetPick'),externalPlate=$('externalPlate')
 for(const [plate,size] of presetVehicles)fleetPick.add(new Option(plate+' · '+size,plate))
 const preset=presetVehicles.find(([plate])=>plate===plateId(reg.value))
 fleetPick.value=preset?.[0]||(reg.value||slot.external||loaded.length?'other':'')
 externalPlate.hidden=fleetPick.value!=='other'
 fleetPick.onchange=()=>{
 const manual=fleetPick.value==='other'
 externalPlate.hidden=!manual
 reg.value=manual?'':fleetPick.value
 reg.oninput()
 slot.external=manual
 if(manual)reg.focus()
 }
 reg.oninput=()=>{
 reg.value=reg.value.toUpperCase().replace(/[^A-Z0-9]/g,'')
 if(loaded.length){plan.plates??={};plan.plates[key]=reg.value.trim();plan.approved='';save();queuePlan();fleetSig=''}
 else slot={v:activeV,customer,number:reg.value}
 }
 addNames(party);if(customer&&!Array.from(party.options).some(o=>o.value===customer))party.add(new Option(customer,customer))
 party.value=customer;party.disabled=!!loaded.length
 const partyText=$('partyText')
 partyText.value=customer;partyText.disabled=party.disabled
 function picker(input,select,list,isParty,confirmPick){
 let pos=-1,shown=[],open=false
 input.setAttribute('role','combobox');input.setAttribute('aria-controls',list.id);input.setAttribute('aria-expanded','false');input.setAttribute('aria-autocomplete','list')
 function close(){open=false;list.hidden=true;input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant')}
 function pick(i){
 const opt=shown[i];if(!opt)return
 select.value=opt.value;input.value=opt.text;close();confirmPick()
 }
 function show(){
 if(!open)return
 const norm=v=>v.toLowerCase().replace(/[.\s_-]+/g,'')
 const q=isParty&&input.value!==customer?norm(input.value):''
 // Customer list opens only after the user types a name
 if(isParty&&!q){list.hidden=true;list.replaceChildren();input.setAttribute('aria-expanded','false');shown=[];return}
 const words=isParty&&q?input.value.toLowerCase().split(/\s+/).map(norm).filter(Boolean):[]
 shown=Array.from(select.options).filter(o=>o.value!==''&&(!q||(isParty?words.every(w=>norm(o.text).includes(w)):norm(o.text).includes(q))))
 if(isParty&&words.length)shown.sort((a,b)=>Number(norm(b.text).startsWith(words[0]))-Number(norm(a.text).startsWith(words[0]))||a.text.localeCompare(b.text))
 pos=-1;list.replaceChildren();list.hidden=false;input.setAttribute('aria-expanded','true');input.removeAttribute('aria-activedescendant')
 if(!shown.length)list.textContent=isParty?'No matching customer':'No matching items'
 shown.forEach((o,i)=>{
 const el=document.createElement('div');el.textContent=o.text;el.id=list.id+i;el.setAttribute('role','option')
 el.onmousedown=e=>e.preventDefault();el.onclick=()=>pick(i);list.append(el)
 })
 }
 select.refreshList=show
 input.onfocus=()=>{input.select();open=true;show()}
 input.onclick=()=>{if(!open){open=true;show()}}
 input.onblur=()=>{close();if(isParty)input.value=customer}
 input.addEventListener('input',()=>{open=true;if(isParty)show()})
 input.onkeydown=e=>{
 if(e.isComposing)return
 if(e.key==='Escape'){e.preventDefault();close();if(isParty)input.value=customer;return}
 if(!['Enter','ArrowUp','ArrowDown'].includes(e.key))return
 e.preventDefault()
 if(!open){open=true;show()}
 if(!shown.length)return
 if(e.key==='Enter'){pick(pos<0?0:pos);return}
 if(pos>=0)list.children[pos].setAttribute('aria-selected','false')
 pos=e.key==='ArrowDown'?Math.min(shown.length-1,pos+1):Math.max(0,pos-1)
 const row=list.children[pos];row.setAttribute('aria-selected','true');input.setAttribute('aria-activedescendant',row.id);row.scrollIntoView({block:'nearest'})
 }
 }
 picker(partyText,party,$('partyList'),true,()=>{slot={v:activeV,customer:party.value,number:reg.value,external:fleetPick.value==='other'};draw();$('lookup').focus()})
 if(simple){
 const scroll=document.createElement('div'),table=$('cargo').closest('table')
 scroll.className='cargoScroll';table.before(scroll);scroll.append(table)
 $('nextTrip').textContent='+ Next vehicle'

 }
 $('nextTrip').disabled=!loaded.length
 $('nextTrip').onclick=()=>{if(simple&&$('amount').value)return alert('Add or update the item first.');activeV=Math.max(...routes.keys())+1;slot={v:activeV};draw();$('reg').focus()}
 {const al=$('also');[...routes.keys()].filter(v=>v!==activeV).sort((a,b)=>a-b).forEach(v=>al.add(new Option('V'+v+(plan.plates?.[groupKey(customer,v)]?' · '+plan.plates[groupKey(customer,v)]:''),v)));al.add(new Option('New vehicle','new'))
  const a2=$('also2'),a2L=$('also2L'),a2x=$('also2x');for(const [plate,size] of presetVehicles)a2.add(new Option(plate+' · '+size,plate));a2.add(new Option('Other transport','other'))
  const sync2=()=>{const v=al.value;a2L.hidden=!v;if(!v)return;const other=v==='new'?null:+v,cur=other?plan.plates?.[groupKey(customer,other)]||'':'';const pre=presetVehicles.find(([pl])=>pl===plateId(cur));a2.value=pre?pre[0]:cur?'other':'';a2x.hidden=a2.value!=='other';a2x.value=pre?'':cur}
  al.onchange=sync2;a2.onchange=()=>{a2x.hidden=a2.value!=='other'};al._sync=sync2}
 $('unplaced').textContent=remaining.length?remaining.length+' items need assignment. Select their customer or open All items to review.':''
 $('lines').hidden=false;$('tripTitle').hidden=!customer;$('cargo').closest('table').hidden=!customer
 if(!customer)$('lookup').placeholder='Item, job card or code — customer fills itself'
 $('tripTitle').textContent='V'+activeV+'  ·  '+loaded.length+' items  ·  Qty '+loaded.reduce((n,x)=>n+part(x),0).toLocaleString('en-IN')
 if(customer){
  const sum=list=>{const agg={};for(const x of list){const u=usedIndex.get(String(x[2]||'').toUpperCase());if(u)for(const [v,n] of Object.entries(u))agg[v]=(agg[v]||0)+Number(n||0)}return Object.entries(agg).sort((a,b)=>b[1]-a[1])}
  let top=loaded.length?sum(loaded):[],scope='these items'
  if(!top.length){top=sum(items);scope='this customer'}
  const box=document.createElement('div');box.id='vSuggest'
  box.style.cssText='background:#e8f6f2;border:1px solid #b7dcd3;border-radius:10px;padding:8px 10px;margin:6px 0;font-size:14px'
  box.textContent=top.length?('Suggested vehicle: '+top[0][0]+'  ·  used '+top[0][1]+'× for '+scope+(top[1]?'   (also '+top.slice(1,3).map(([v,n])=>v+' '+n+'×').join(', ')+')':'')):'Suggested vehicle: no past dispatch record for this customer yet'
  const pv=(window.__plantVehicles?window.__plantVehicles():[]).filter(v=>!/road|near|stopped|old|no GPS/i.test(v.st))
  if(top.length){const want=String(top[0][0]).replace(/\s/g,'').toLowerCase(),here=pv.filter(v=>String(v.size).replace(/\s/g,'').toLowerCase()===want)
   box.textContent+=here.length?'  ·  ✓ At plant now: '+here.map(v=>v.veh).join(', '):'  ·  No '+top[0][0]+' vehicle at plant now'}
  $('tripTitle').after(box)
 }
 function commit(x,n,jc){
 const id=x[5],d=plan.mark[id]||{}
 if(d.n&&!validSplit(partsOf(x),d.n)&&d.n!==n&&!confirm('Replace unassigned qty '+d.n+' with '+n+'?'))return
 let parts=partsOf(x).filter(([v])=>v&&v!==activeV)
 if(n)parts.push([activeV,n])
 let sh=d.shared&&d.shared.includes(activeV)?null:d.shared
 if(d.shared&&d.shared.includes(activeV)&&!n){const o=d.shared.find(v=>v!==activeV),mine=partsOf(x).find(p=>p[0]===activeV)?.[1]||0;parts=parts.map(p=>p[0]===o?[o,p[1]+mine]:p)}
 const total=parts.reduce((s,p)=>s+p[1],0)
 if(total&&!plan.rows.some(r=>r[5]===id))plan.rows.push(x)
 if(total&&!d.n&&customerKey(x[0])===customerKey(customer))x[0]=customer
 if(total){plan.mark[id]={...d,n:total,parts,v:null,physical:'Not checked'};if(sh)plan.mark[id].shared=sh;else delete plan.mark[id].shared}
 else delete plan.mark[id]
 plan.card??={};if(jc)plan.card[id]=jc;if(!total)delete plan.card[id]
 plan.printFlags??={};plan.printFlags[id]=!!total
 plan.plates??={};plan.plates[key]=reg.value.trim()
 slot={v:activeV,customer,number:reg.value};plan.approved='';save();queuePlan();draw();$('lookup').focus()
 }
 function commitShared(x,n,jc,other){
 if(n<2)return alert('Qty must be at least 2 to share between two vehicles.')
 const id=x[5],d=plan.mark[id]||{}
 const a=Math.ceil(n/2),parts=partsOf(x).filter(([v])=>v&&v!==activeV&&v!==other&&!(d.shared||[]).includes(v))
 parts.push([activeV,a],[other,n-a])
 const total=parts.reduce((t,p)=>t+p[1],0)
 if(!plan.rows.some(r=>r[5]===id))plan.rows.push(x)
 if(!d.n&&customerKey(x[0])===customerKey(customer))x[0]=customer
 plan.mark[id]={...d,n:total,parts:parts.sort((p,q)=>p[0]-q[0]),shared:[activeV,other].sort((p,q)=>p-q),v:null,physical:'Not checked'}
 plan.card??={};if(jc)plan.card[id]=jc
 plan.printFlags??={};plan.printFlags[id]=true
 {const a2=$('also2'),no=a2.value==='other'?$('also2x').value.trim():a2.value;plan.plates??={};if(no)plan.plates[groupKey(customer,other)]=no}
 plan.plates??={};plan.plates[key]=reg.value.trim()
 slot={v:activeV,customer,number:reg.value};plan.approved='';save();queuePlan();draw();$('lookup').focus()
 }
 function metrics(x,jc){
 const jobs=(x[6]||[]).filter(j=>String(j.jc)===jc||(!j.jc&&x[6].length===1))
 const p=jobs.find(j=>j.produced!=null)
 return [x[7]?x[3]:'—',p?.produced??'—',p?.pendingStage||'—']
 }
 for(const x of loaded){
 const row=$('cargo').insertRow(),id=x[5],tick=document.createElement('input')
 tick.title='Print this item on all assigned vehicles';tick.type='checkbox';tick.checked=plan.printFlags?.[id]??true
 tick.onchange=()=>{plan.printFlags??={};plan.printFlags[id]=tick.checked;save(true);draw()}
 row.insertCell().append(tick)
 const jc=String(jobCards(x)).split(' ')[0]
 row.insertCell().textContent=x[1]+' · '+x[2];row.insertCell().textContent=jc
 metrics(x,jc).forEach((val,i)=>{const cell=row.insertCell();cell.className=colDefs[i][0];cell.textContent=val})
 row.insertCell().textContent=sharedTxt(x)||part(x)
 const actions=row.insertCell(),edit=document.createElement('button'),remove=document.createElement('button')
 edit.textContent='Edit';remove.textContent='Remove'
 edit.onclick=()=>{search.value='';fill();choice.value=String(options.findIndex(o=>o.x===x));search.value=options[choice.value]?.label||'';preview();amount.select()}
 remove.onclick=()=>{if(confirm('Remove '+x[1]+' from V'+activeV+'?'))commit(x,0)}
 actions.append(edit,' ',remove)
 }
 {const heads=[...$('cargo').closest('table').tHead.rows[0].cells].map(c=>c.textContent);for(const tr of $('cargo').rows)[...tr.cells].forEach((c,i)=>c.dataset.l=heads[i]||'')}
 const aliases=new Map(),sqlHits=new Set()
 let options=[]
 function preview(){
 const o=options[choice.value],info=$('detail');info.replaceChildren();amount.value=''
 $('put').textContent=simple?'Add new item':'Add item'
 if(!o)return
 const {x,jc}=o,old=part(x),parts=partsOf(x)
 amount.value=old||parts.find(p=>!p[0])?.[1]||''
 if(old)$('put').textContent='Update qty'
 {const d=plan.mark[x[5]],al=$('also');if(d?.shared&&d.shared.includes(activeV)){const o=d.shared.find(v=>v!==activeV);amount.value=d.parts.filter(p=>d.shared.includes(p[0])).reduce((t,p)=>t+p[1],0);if(![...al.options].some(op=>op.value===String(o)))al.add(new Option('V'+o,o));al.value=String(o)}else al.value='';al._sync&&al._sync()}
 metrics(x,jc).forEach((val,i)=>{const span=document.createElement('span');span.className=colDefs[i][0];span.textContent=colDefs[i][1]+' '+val+'   ·   ';info.append(span)})
 info.append(parts.map(([v,q])=>(v?'V'+v:'Unassigned')+' × '+q).join(' / '))
 syncTruck()
 }
 function fill(){
 // Easy search: words in any order, '×'/'*' = 'x', job card / code exact hits first
 const norm=s=>String(s||'').toLowerCase().replace(/[×*]/g,'x').replace(/[\s_.,/()-]+/g,'')
 const raw=search.value.trim().toLowerCase(),q=norm(raw)
 const words=raw.split(/\s+/).map(norm).filter(Boolean)
 options=[]
 const cap=customer?400:150
 if(!customer&&q.length<2){choice.replaceChildren(new Option('Type 2+ letters of item, job card or code',''));choice.refreshList?.();preview();return}
 const hits=[]
 for(const x of items){
 const js=cards(x)
 for(const jc of partsOf(x).length?[String(jobCards(x)).split(' ')[0]]:js.length?js:['—']){
 const label=(jc&&jc!=='—'?'JC '+jc+' · ':'')+x[1]+' · '+x[2]+(customer?'':' · '+x[0])
 const hay=norm([label,aliases.get(x[5]),x[0],...(x[6]||[]).flatMap(j=>[j.name,j.wo])].join(' '))
 if(!sqlHits.has(x[5])&&words.length&&!words.every(w=>hay.includes(w)))continue
 const code=norm(x[2]),name=norm(x[1])
 const score=!q?5:(jc===raw||String(jc).toLowerCase()===raw)?0:code===q?1:code.startsWith(q)?2:name.startsWith(words[0]||'')?3:4
 hits.push({x,jc,label,score})
 }}
 hits.sort((a,b)=>a.score-b.score||String(a.x[1]).localeCompare(String(b.x[1])))
 options=hits.slice(0,cap).map(({x,jc,label})=>({x,jc,label}))
 choice.replaceChildren(new Option(options.length?'Select item':'No matching items',''),...options.map((o,i)=>new Option(o.label,i)))
 choice.refreshList?.()
 preview()
 }
 const extra=$('moreMatches')
 let timerSearch,seq=0
 async function searchCatalog(query,token){
 try{
 const list=await sql('dsp_items',{p_customer:null,p_q:query})
 if(token!==seq||$('choice')!==choice)return
 if(!Array.isArray(list))throw Error()
 noteItems(list)
 const found=customer?customerRows(list,customer):suggestions({old:list})
 const prior=options[choice.value],value=amount.value
 for(const x of found){
 sqlHits.add(x[5])
 if(!items.some(y=>y[5]===x[5])){items.push(x)}
 else aliases.set(x[5],x[1])
 }
 fill()
 if(prior){choice.value=String(options.findIndex(o=>o.x===prior.x&&o.jc===prior.jc));preview();amount.value=value}
 extra.replaceChildren()
 if(options.length)return
 const others=[...new Set(list.map(x=>String(x.customer||'').trim()).filter(n=>n&&!sameName(n,customer)))]
 extra.textContent=others.length?'Matching items listed under '+others.slice(0,5).join(' / ')+'. Check customer before planning.':'No matching item returned for this customer.'
 }catch{if(token===seq)extra.textContent='SQL search unavailable. Retry search.'}
 }
 search.oninput=()=>{
 sqlHits.clear();fill();clearTimeout(timerSearch);seq++;extra.replaceChildren()
 const q=search.value.trim()
 if(sql&&(q.length>=3||/^\d{2,}$/.test(q))){
 extra.textContent='Searching all items…'
 const token=seq
 timerSearch=setTimeout(()=>searchCatalog(q,token),400)
 }
 }
 picker(search,choice,$('itemList'),false,()=>{clearTimeout(timerSearch);seq++;extra.replaceChildren()
  const o=options[choice.value]
  if(!customer&&o&&o.x[0]&&o.x[0]!=='Check customer'){
   if(!plan.rows.some(r=>r[5]===o.x[5]))plan.rows.push(o.x)
   pendingPick={id:o.x[5],jc:o.jc}
   slot={v:activeV,customer:o.x[0],number:reg.value,external:fleetPick.value==='other'};draw();return
  }
  preview();amount.focus()})
 $('pickForm').onsubmit=e=>{e.preventDefault();const o=options[choice.value];if(!o){search.focus();return}if(o&&Number.isSafeInteger(+amount.value)&&+amount.value>0){const al=$('also').value;if(al){const other=al==='new'?Math.max(activeV,...routes.keys())+1:+al;commitShared(o.x,+amount.value,o.jc==='—'?'':o.jc,other)}else{const d=plan.mark[o.x[5]];if(d?.shared&&d.shared.includes(activeV)){const r=d.shared.find(v=>v!==activeV);if(!confirm('Load all '+amount.value+' in V'+activeV+' only and remove it from V'+r+'?'))return;d.parts=d.parts.filter(p=>p[0]!==r);d.n=d.parts.reduce((t,p)=>t+p[1],0);delete d.shared}commit(o.x,+amount.value,o.jc==='—'?'':o.jc)}}}
 fill();syncTruck()
 if(pendingPick&&customer){const pp=pendingPick;pendingPick=null;const i=options.findIndex(o=>o.x[5]===pp.id&&(o.jc===pp.jc||!pp.jc));const k=i>=0?i:options.findIndex(o=>o.x[5]===pp.id);if(k>=0){choice.value=String(k);search.value=options[k].label;preview();amount.focus()}}
 if(customer&&sql){
 const status=$('catalogStatus')
 status.textContent='Loading customer products…'
 if(!catalog.has(customer))catalog.set(customer,Promise.resolve().then(async()=>{
 await directoryReady
 const names=[...new Set([customer,...directory,...plan.rows.map(x=>x[0])].filter(n=>sameName(n,customer)))]
 const results=await Promise.all(names.map(n=>sql('dsp_items',{p_customer:n,p_q:null})))
 return results.flat()
 }).then(list=>{
 if(!Array.isArray(list)||list.some(x=>!x))throw Error()
 noteItems(list)
 return customerRows(list,customer)
 }))
 const request=catalog.get(customer)
 request.then(rows=>{
 if($('choice')!==choice||catalog.get(customer)!==request)return
 const prev=options[choice.value],qty=amount.value
 const byId=new Map(items.map(x=>[x[5],x]))
 for(const x of rows){
 const old=byId.get(x[5])
 if(!old){items.push(x);continue}
 aliases.set(x[5],x[1])
 if(x[7]){old[3]=x[3];old[7]=true}
 }
 fill()
 if(prev){choice.value=String(options.findIndex(o=>o.x===prev.x&&o.jc===prev.jc));preview();amount.value=qty}
 status.textContent=items.length+' products · Includes items without a plan or FG stock'
 }).catch(()=>{
 if(catalog.get(customer)===request)catalog.delete(customer)
 status.textContent='Customer list incomplete. Click Refresh to retry.'
 })
 }
 }

 const review=document.createElement('section'),showPlan=document.createElement('button')
 if(simple){
 root.querySelector('style').textContent+=`
 h2,#more,#fleet,#find,#grid,#columns,#editPlan,#addPlan,#cargo tr td:first-child,#truck thead th:first-child{display:none!important}
 #truck{padding:8px;margin:4px 0}#tools{display:flex;align-items:center;gap:5px;flex-wrap:wrap}
 #truck .bar,#truck .pick{margin:4px 0 10px}#truck .bar label{min-width:0}
 #truck #partyText,#truck #lookup{width:min(390px,72vw);box-sizing:border-box}
 #truck table{font-size:13px}#truck th,#truck td{padding:6px}
 #truck .cargoScroll,#review{overflow:auto}
 #truck td button{padding:5px}#review h3{background:#14334a;color:white;padding:10px;margin:16px 0 0}
 #review th{position:static;background:#edf6f4;color:#14334a}
 #review .actions{display:flex;flex-wrap:wrap;gap:6px;margin:12px 0}
 #source,#sqlMessage{font-size:12px;padding:4px;background:transparent;margin:0}
 #tot{font-size:14px;padding:6px 0}
 @media(max-width:650px){:host{padding:4px}#truck .bar{gap:4px}#truck #reg{width:150px}#truck #amount{width:85px}}
 /* Planning only: no FG stock / production / pending stage columns */
 #truck .fgQty,#truck .prodQty,#truck .pendingName{display:none!important}
 /* Mobile layout: big touch targets, 2-column form, item cards instead of a wide table */
 @media(max-width:760px){
  :host{padding:6px;font-size:15px}
  button,input,select{font-size:16px;min-height:44px;box-sizing:border-box}
  #tools{gap:8px}#tools button{flex:1 1 auto}
  #truck{padding:10px;margin:6px 0;border-radius:12px}
  #truck .bar{display:grid;grid-template-columns:1fr 1fr;gap:8px;align-items:end;margin:4px 0 10px}
  #truck .bar label{display:grid;gap:4px;margin:0;min-width:0}
  #truck .bar label:has(#partyText),#truck .bar #externalPlate,#truck .bar #nextTrip,#truck .pick label:has(#lookup){grid-column:1/-1}
  #truck .bar select,#truck .bar input,#truck #partyText,#truck #lookup,#truck #reg,#truck #amount{width:100%;max-width:none;margin:0}
  #truck .pick{display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:10px}
  #truck #put,#truck #nextTrip{width:100%;margin:0}
  #truck .matches{max-height:260px}#truck .matches div{padding:12px 10px;line-height:1.35}
  #truck h3{font-size:16px;margin:10px 0 4px}
  #truck .cargoScroll{overflow:visible}
  #truck table,#truck tbody,#truck tr,#truck td{display:block;width:auto}
  #truck thead{display:none}
  #truck #cargo tr{border:1px solid #cfe0dc;border-radius:10px;padding:8px 10px;margin:8px 0;background:#f7fbfa}
  #truck #cargo td{border:0;padding:3px 0;display:flex;justify-content:space-between;gap:10px;text-align:right}
  #truck #cargo td::before{content:attr(data-l);color:#5a6b74;font-size:13px;text-align:left}
  #truck #cargo td:nth-child(2){display:block;font-weight:600;text-align:left;font-size:15px;padding-bottom:6px}
  #truck #cargo td:nth-child(2)::before,#truck #cargo td:last-child::before{content:none}
  #truck #cargo td:last-child{gap:8px;padding-top:8px}#truck #cargo td:last-child button{flex:1;margin:0}
  #detail{font-size:13px;line-height:1.5}
 }
 `
 mode.hidden=true
 const extras=document.createElement('details')
 extras.innerHTML='<summary>Options</summary>'
 tools.after(extras)
 extras.append($('loadSQL'),columns)
 $('load').textContent='Refresh';tools.append($('load'))
 {const prev=document.createElement('select');prev.id='prevPlans';prev.title='Open an earlier saved plan';prev.add(new Option('Previous plans',''));tools.append(prev)
  const fillPrev=()=>sql&&sql('dsp_dayplan_dates',{p_days:60}).then(list=>{prev.replaceChildren(new Option('Previous plans',''),...(Array.isArray(list)?list:[]).map(r=>new Option(String(r.date).split('-').reverse().join('-')+'  ·  '+r.customers+' customer'+(r.customers==1?'':'s'),r.date)))}).catch(()=>{})
  prev.onfocus=fillPrev;fillPrev()
  prev.onchange=()=>{const v=prev.value;if(!v)return;$('day').value=v;$('day').onchange&&$('day').onchange();prev.value=''}}
 columns.style.setProperty('display','flex','important')
 $('loadSQL').textContent='Open saved plan'
 showPlan.textContent='Show Plan'
 tools.append(showPlan)
 // Plan vs Actual: planned items vs ERP invoices (same or next day)
 {const pvaBtn=document.createElement('button');pvaBtn.textContent='Plan vs Actual';tools.append(pvaBtn)
  const pva=document.createElement('section');pva.id='pva';pva.hidden=true;board.before(pva)
  root.querySelector('style').textContent+=`
  #pva{border:1px solid #bfd7d3;border-radius:12px;padding:10px;margin:8px 0;background:#fbfefd}
  #pva .pbar{display:flex;flex-wrap:wrap;gap:8px;align-items:end}#pva .pbar label{display:grid;gap:4px;font-size:13px;font-weight:600}
  #pva .chips{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0}#pva .chip{border-radius:99px;padding:5px 11px;font-size:13px;font-weight:600;cursor:pointer;border:1px solid transparent}
  #pva .chip.on{border-color:#14334a}
  #pva .card{border:1px solid #d6e4e0;border-radius:10px;padding:9px 11px;margin:8px 0;background:white;line-height:1.45}
  #pva .card b{font-weight:600}#pva .mut{color:#5a6b74;font-size:13px}
  #pva .st{display:inline-block;border-radius:6px;padding:1px 8px;font-size:12px;font-weight:700;margin-right:6px}
  .s-Match{background:#d9f2e6;color:#145c38}.s-Short{background:#fde3dc;color:#8e2414}.s-Excess{background:#fff0cc;color:#7a4c00}
  .s-Notdispatched{background:#ececec;color:#444}.s-Unplanned{background:#e3ecfb;color:#1f4fa8}
  @media(max-width:760px){#pva .pbar label{flex:1 1 40%}#pva .pbar button{flex:1 1 100%}}
  `
  const iso=d=>d.toISOString().slice(0,10)
  pva.innerHTML='<div class="pbar"><label>Dispatch day from<input type="date" id="pvaFrom"></label><label>To<input type="date" id="pvaTo"></label><button id="pvaGo">Show report</button><button id="pvaPrint" type="button">Print / PDF</button></div><div class="mut" style="font-size:12px;margin:4px 0">Dispatch day = plan saved the evening before (5–6 pm): invoices from 5 pm that evening to 5 pm next day. V.V.G and freight/unloading lines are excluded.<span id="pvaTime"></span></div><div class="chips" id="pvaChips"></div><div id="pvaList" class="mut">Choose dates and tap Show report.</div>'
  let rows=[],filt=''
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
  const fmt=n=>Number(n||0).toLocaleString('en-IN')
  const dmy=d=>String(d||'').split('-').reverse().join('-')
  function drawPva(){
   const order=['Short','Excess','Not dispatched','Match','Unplanned'],cnt={}
   rows.forEach(r=>cnt[r.status]=(cnt[r.status]||0)+1)
   pva.querySelector('#pvaChips').innerHTML='<span class="chip '+(filt?'':'on')+'" data-f="" style="background:#eef3f2">All '+rows.length+'</span>'+order.filter(k=>cnt[k]).map(k=>'<span class="chip st s-'+k.replace(/\s/g,'')+(filt===k?' on':'')+'" data-f="'+k+'">'+k+' '+cnt[k]+'</span>').join('')
   const list=rows.filter(r=>!filt||r.status===filt)
   pva.querySelector('#pvaList').innerHTML=list.length?list.map(r=>{
    const inv=(r.invoices||[]).filter(Boolean)
    return '<div class="card"><div><span class="st s-'+r.status.replace(/\s/g,'')+'">'+esc(r.status)+'</span><b>'+esc(r.customer)+'</b> <span class="mut">· '+dmy(r.date)+'</span></div>'+
     '<div>'+esc(r.name||'')+' <span class="mut">· '+esc(r.code)+(r.jc&&r.jc!=='—'?' · JC '+esc(r.jc):'')+'</span></div>'+
     '<div>'+(r.status==='Unplanned'?(r.prev_plan?'<span style="color:#7a4b00;font-weight:600">Pending from '+dmy(r.prev_plan)+' plan ('+fmt(r.prev_qty)+')</span> · ':'Not in plan · ')+'Invoiced <b>'+fmt(r.inv_qty)+'</b>':'Plan <b>'+fmt(r.plan)+'</b> → Invoiced <b>'+fmt(r.inv_qty)+'</b>'+(r.diff?' <span class="st s-'+(r.diff<0?'Short':'Excess')+'">'+(r.diff>0?'+':'')+fmt(r.diff)+'</span>':''))+'</div>'+
     (inv.length?'<div class="mut">Invoice: '+inv.map(esc).join(', ')+'</div>':'')+
     ((r.inv_veh||r.veh)?'<div class="mut">Vehicle: '+esc(r.inv_veh||r.veh)+'</div>':'')+'</div>'}).join(''):'<p class="mut">No rows.</p>'
  }
  pva.querySelector('#pvaChips').onclick=e=>{const c=e.target.closest('[data-f]');if(!c)return;filt=c.dataset.f;drawPva()}
  pva.querySelector('#pvaPrint').onclick=()=>{const list=rows.filter(r=>!filt||r.status===filt);if(!list.length){alert('Tap Show report first.');return}
   const f=pva.querySelector('#pvaFrom').value,t=pva.querySelector('#pvaTo').value,cnt={},dr=dmy(f)+(f!==t?' to '+dmy(t):'');rows.forEach(r=>cnt[r.status]=(cnt[r.status]||0)+1)
   const P=list.reduce((a,r)=>a+(r.status==='Unplanned'?0:Number(r.plan||0)),0),I=list.reduce((a,r)=>a+Number(r.inv_qty||0),0)
   const vk=r=>{const v=String(r.inv_veh||r.veh||'').split(',')[0].trim();return [v.toUpperCase().replace(/[^A-Z0-9]/g,''),v]},GM={};list.forEach(r=>{const [k,v]=vk(r);(GM[k]=GM[k]||{k,v,rows:[]}).rows.push(r)})
   const G=Object.values(GM).sort((a,b)=>(!a.k)-(!b.k));let n=0
   const vhd=g=>{const c={};g.rows.forEach(r=>c[r.status]=(c[r.status]||0)+1);const p=g.rows.reduce((a,r)=>a+(r.status==='Unplanned'?0:Number(r.plan||0)),0),q=g.rows.reduce((a,r)=>a+Number(r.inv_qty||0),0),cu=[...new Set(g.rows.map(r=>r.customer))];return '<tr class="vh"><td colspan="11">Vehicle: '+esc(g.v||'No vehicle')+' <span>· '+g.rows.length+' items · '+cu.map(esc).join(', ')+' · Plan '+fmt(p)+' · Invoiced '+fmt(q)+' · '+Object.keys(c).map(k=>k+' '+c[k]).join(', ')+'</span></td></tr>'}
   const col={Short:'#fde2e1',Excess:'#fff1c2','Not dispatched':'#e6e6e6',Match:'#d8f0e2',Unplanned:'#dfe9fb'}
   const h='<!doctype html><html><head><meta charset="utf-8"><title>Dispatch Plan vs Actual '+dr+'</title><style>@page{size:A4 landscape;margin:8mm}body{font-family:Arial,sans-serif;font-size:11px;margin:0}h1{font-size:16px;margin:0 0 2px}table{width:100%;border-collapse:collapse;margin-top:6px}th,td{border:1px solid #888;padding:3px 5px;vertical-align:top}th{background:#14334a;color:#fff;text-align:left}.n{text-align:right;white-space:nowrap}tfoot td{font-weight:700;background:#eef3f2}tr.vh td{background:#dfe6ec;font-weight:700;font-size:12px;border-top:2px solid #14334a}tr.vh span{font-weight:400}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}</style></head><body><b>STARISH AUTOPAC PVT LTD</b><h1>Dispatch Plan vs Actual - Vehicle-wise</h1><div style="font-size:10px;color:#555">Date = dispatch day · plan saved previous evening (5–6 pm) · V.V.G &amp; freight excluded</div><h1 style="display:none"></h1><div>'+dr+(filt?' · Filter: '+esc(filt):'')+' · '+['Short','Excess','Not dispatched','Match','Unplanned'].filter(k=>cnt[k]).map(k=>k+' '+cnt[k]+(k==='Unplanned'&&rows.some(r=>r.prev_plan)?' ('+rows.filter(r=>r.prev_plan).length+' pending from earlier plan)':'')).join(' · ')+'</div>'+
    '<table><thead><tr><th>#</th><th>Status</th><th>Date</th><th>Customer</th><th>Item</th><th>Code</th><th>JC</th><th class="n">Plan</th><th class="n">Invoiced</th><th class="n">Diff</th><th>Invoice</th></tr></thead><tbody>'+
    G.map(g=>vhd(g)+g.rows.map(r=>'<tr><td>'+(++n)+'</td><td style="background:'+(col[r.status]||'#fff')+';font-weight:700;white-space:nowrap">'+esc(r.status)+(r.prev_plan?'<div style="font-weight:400;font-size:10px;color:#7a4b00">Pending from '+dmy(r.prev_plan)+' plan ('+fmt(r.prev_qty)+')</div>':'')+'</td><td style="white-space:nowrap">'+dmy(r.date)+'</td><td>'+esc(r.customer)+'</td><td>'+esc(r.name||'')+'</td><td>'+esc(r.code)+'</td><td>'+(r.jc&&r.jc!=='—'?esc(r.jc):'')+'</td><td class="n">'+(r.status==='Unplanned'?'':fmt(r.plan))+'</td><td class="n">'+fmt(r.inv_qty)+'</td><td class="n">'+(r.diff?(r.diff>0?'+':'')+fmt(r.diff):'')+'</td><td>'+(r.invoices||[]).filter(Boolean).map(esc).join(', ')+'</td></tr>').join('')).join('')+
    '</tbody><tfoot><tr><td colspan="7">Total ('+list.length+' rows)</td><td class="n">'+fmt(P)+'</td><td class="n">'+fmt(I)+'</td><td colspan="2">'+G.filter(g=>g.k).length+' vehicles</td></tr></tfoot></table></body></html>'
   const w=window.open('','_blank');if(!w){alert('Allow pop-ups to print.');return}w.document.write(h);w.document.close();setTimeout(()=>{w.focus();w.print()},400)}
  pva.querySelector('#pvaGo').onclick=async()=>{
   const f=pva.querySelector('#pvaFrom').value,t=pva.querySelector('#pvaTo').value;if(!f||!t)return
   const L=pva.querySelector('#pvaList');L.textContent='Loading…'
   try{const a1=f<=t?f:t,b1=f<=t?t:f,sh=(d,n)=>new Date(Date.parse(d)+n*864e5).toISOString().slice(0,10);let times={};try{const K='sb_publishable_7YQroJfwJ2ViFTjOkXQKBQ_Cxid8PEy',x=await fetch('https://fxzsammdgsqkxvdbuxon.supabase.co/rest/v1/rpc/dispatch_invoice_times',{method:'POST',headers:{apikey:K,Authorization:'Bearer '+K,'Content-Type':'application/json'},body:JSON.stringify({p_from:sh(a1,-1),p_to:sh(b1,1)})});if(x.ok)times=await x.json()||{}}catch(_){}
   const r=await sql('dsp_plan_vs_actual_items',{p_from:a1,p_to:b1,p_times:times});pva._tn=r&&r.invoices?('Invoice time known for '+r.timed+' of '+r.invoices+' invoices (from stage report); others use invoice date.'):'';rows=[...(r?.rows||[]),...(r?.unplanned||[])];filt='';const tn=pva.querySelector('#pvaTime');if(tn)tn.textContent=pva._tn?' '+pva._tn:'';drawPva()}catch(e){L.textContent='Could not load report: '+e.message}
  }
  pvaBtn.onclick=()=>{pva.hidden=!pva.hidden;pvaBtn.textContent=pva.hidden?'Plan vs Actual':'Close report'
   if(!pva.hidden){const d=$('day').value||iso(new Date());pva.querySelector('#pvaFrom').value=pva.querySelector('#pvaFrom').value||d;pva.querySelector('#pvaTo').value=pva.querySelector('#pvaTo').value||d;pva.querySelector('#pvaGo').onclick()}}
 }
 review.id='review';review.hidden=true;board.after(review)
 review.innerHTML='<div id="overview"></div><div class="actions"></div>'
 review.lastElementChild.append($('saveSQL'),$('resetPlan'),$('undoPlan'))
 // Plans auto-save to SQL; Print / PDF always on the toolbar
 tools.append($('print'),$('pdf'));$('pdf').textContent='PDF'
 // Vehicles at plant now, live from Starish Transport System (Report_portal Supabase: transport_plant)
 {const box=document.createElement('section');box.id='plantBox';tools.after(box)
  root.querySelector('style').textContent+=`
  #plantBox{border:1px solid #b7dcd3;background:#f2fbf8;border-radius:12px;padding:8px 10px;margin:8px 0}
  #plantBox .ph{display:flex;flex-wrap:wrap;gap:6px 12px;align-items:center;font-weight:600}
  #plantBox .pc{display:inline-flex;gap:6px;align-items:center;border:1px solid #cfe0dc;background:white;border-radius:99px;padding:4px 10px;margin:3px;font-size:13px;cursor:pointer}
  #plantBox .pc b{font-weight:700}#plantBox .dot{width:8px;height:8px;border-radius:50%;display:inline-block}
  #plantBox details{margin-top:4px}#plantBox summary{cursor:pointer;color:#0f766e;font-size:13px}
  #plantBox .mut{color:#5a6b74;font-size:12px;font-weight:400}`
  const URL='https://fxzsammdgsqkxvdbuxon.supabase.co/rest/v1/rpc/transport_plant',KEY='sb_publishable_7YQroJfwJ2ViFTjOkXQKBQ_Cxid8PEy'
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
  const col={in:'#16a34a',near:'#f59e0b',road:'#3b82f6',other:'#9ca3af'}
  const group=st=>/near/.test(st)?'near':/road/.test(st)?'road':/stopped|old|no GPS/i.test(st)?'other':'in'
  const hm=t=>String(t||'').slice(11,16)
  let plantList=[]
  window.__plantVehicles=()=>plantList
  const chip=v=>'<span class="pc" data-veh="'+esc(v.veh)+'" title="'+esc(v.loc||'')+'"><span class="dot" style="background:'+col[group(v.st)]+'"></span><b>'+esc(v.veh)+'</b>'+(v.size?' · '+esc(v.size):'')+(v.who?' <span class="mut">'+esc(v.who)+'</span>':'')+(group(v.st)==='in'&&v.in_at?' <span class="mut">in '+hm(v.in_at)+'</span>':group(v.st)==='near'&&v.far!=null?' <span class="mut">'+Math.round(v.far)+' m</span>':'')+'</span>'
  async function loadPlant(){
   try{const r=await fetch(URL,{method:'POST',headers:{apikey:KEY,Authorization:'Bearer '+KEY,'Content-Type':'application/json'},body:'{}'});if(!r.ok)throw Error(r.status);const j=await r.json();plantList=Array.isArray(j?.vehicles)?j.vehicles:[]
    const g={in:[],near:[],road:[],other:[]};plantList.forEach(v=>g[group(v.st)].push(v))
    const bySize=g.in.reduce((m,v)=>(m[v.size||'?']=(m[v.size||'?']||0)+1,m),{})
    box.innerHTML='<div class="ph">Vehicles at plant now: '+g.in.length+(g.in.length?' <span class="mut">('+Object.entries(bySize).map(([s,n])=>esc(s)+' × '+n).join(', ')+')</span>':'')+' <span class="mut">· near '+g.near.length+' · on road '+g.road.length+' · updated '+hm(j.now)+'</span></div>'+
     '<div>'+(g.in.concat(g.near).map(chip).join('')||'<span class="mut">No vehicle in plant right now</span>')+'</div>'+
     (g.road.length||g.other.length?'<details><summary>On the road / others ('+(g.road.length+g.other.length)+')</summary>'+g.road.concat(g.other).map(chip).join('')+'</details>':'')
    try{typeof draw==='function'&&draw()}catch(_){}
   }catch(e){box.innerHTML='<span class="mut">Transport data not available right now</span>'}
  }
  box.onclick=e=>{const c=e.target.closest('[data-veh]');if(!c)return;const veh=c.dataset.veh,fp=root.querySelector('#fleetPick'),ex=root.querySelector('#externalPlate')
   if(!fp)return;const o=[...fp.options].find(x=>x.value.replace(/\W/g,'').toUpperCase()===veh.replace(/\W/g,'').toUpperCase()||x.text.replace(/\W/g,'').toUpperCase().includes(veh.replace(/\W/g,'').toUpperCase()))
   if(o){fp.value=o.value}else{fp.value='other';if(ex){ex.hidden=false;ex.value=veh;ex.dispatchEvent(new Event('input',{bubbles:true}))}}
   fp.dispatchEvent(new Event('change',{bubbles:true}))}
  loadPlant();$('load').addEventListener('click',loadPlant)
  setInterval(()=>{if(!document.hidden&&host.isConnected)loadPlant()},300000)
 }
 $('resetPlan').textContent='Delete plan'
 $('resetPlan').style.background='#a33326'
 $('undoPlan').textContent='Restore draft'
 $('resetPlan').onclick=deleteLoadingPlan
 $('undoPlan').onclick=()=>{
 const backup=localStorage.getItem('backup:'+key)
 if(!backup||!confirm('Restore the deleted draft for '+day+' on this device? This replaces the local draft only. Use Save plan to share it.'))return
 const restored=JSON.parse(backup),ids=new Set(plan.rows.map(x=>x[5]))
 const previous=plan
 plan={...restored,loadingBase:sqlBase,rows:plan.rows.concat(restored.rows.filter(x=>!ids.has(x[5])))}
 if(!save()){plan=previous;return}
 activeV=1;slot={};fleetSig='';draw()
 $('sqlMessage').textContent='Restored draft. Choose Save plan to share.'
 }
 $('saveSQL').textContent='Save plan'
 showPlan.onclick=()=>{
 if(review.hidden&&$('amount')?.value){alert('Add or update the item before viewing the plan.');return}
 review.hidden=!review.hidden
 showPlan.textContent=review.hidden?'Show Plan':'Edit plan'
 board.hidden=!review.hidden
 if(!review.hidden)overview()
 }
 }
 async function deleteLoadingPlan(){
 if(pendingWrites.has(key))return syncMessage('SQL save in progress. Please wait.',true)
 const date=day,localKey=key,rev=editNo,msg=$('sqlMessage')
 const read=async()=>{const d=await sql('dsp_dayplan_get',{p_date:date})??{};unpackDay(d);return d}
 const current=()=>date===day&&rev===editNo&&key===localKey&&host.isConnected
 const old=localStorage.getItem(localKey)
 if(!old||JSON.stringify(JSON.parse(old).mark)!==JSON.stringify(plan.mark))return alert('Draft changed. Reopen this date first.')
 if($('loadSQL').disabled||$('load').disabled)return alert('Please wait for the current operation to finish.')
 host.inert=true
 let submitted=false
 try{
 const remote=await read(),entries=unpackDay(remote),base=JSON.stringify(remote)
 if(!current())return
 if(entries.length&&base!==sqlBase)throw Error('Shared plan changed. Use Options → Open saved plan to review it before deleting.')
 if(entries.length&&Object.values(remote).some(g=>!Object.keys(g.items).length||Object.keys(g.items).some(k=>g.meta?.[k]?.source!=='dispatch-portal')))throw Error('This plan contains legacy Vehicle Planner data. Deletion blocked.')
 const count=printRows().length
 if(!entries.length&&!count)throw Error('No plan to delete.')
 if(!confirm('Delete plan for '+date+'? '+(entries.length?'This clears '+entries.length+' shared SQL items for everyone and the local draft.':'Only this local draft will be cleared.')+' Other dates, loading logs, FG and invoices stay unchanged. Restore draft will recover the '+(entries.length?'saved plan':'local draft')+' on this device, replacing the previous recovery copy.'))return
 if(entries.length&&JSON.stringify(await read())!==base)throw Error('Shared plan changed. Reopen the saved plan.')
 if(!current()||localStorage.getItem(localKey)!==old)throw Error('Draft changed. Reopen before deleting.')
 let backup=old
 if(entries.length){
 const copy={rows:[],mark:{},plates:{},card:{},source:plan.source,qty2:true}
 for(const [c,k,n,name,jc,parts,nums] of entries){
 const row=suggestions({jobs:[{customer:c,code:k,model:name}]})[0]
 copy.rows.push(row);copy.mark[row[5]]={n,parts}
 if(jc&&jc!=='—')copy.card[row[5]]=String(jc).replace(/ \(latest\)$/,'')
 parts?.forEach(([v],i)=>{if(nums[i])copy.plates[groupKey(c,v)]=nums[i]})
 }
 backup=JSON.stringify(copy)
 if(count)localStorage.setItem('draft-before-delete:'+localKey,old)
 }
 localStorage.setItem('backup:'+localKey,backup)
 if(entries.length){
 submitted=true
 await sql('dsp_dayplan_save',{p_date:date,p_day:{}})
 const after=await read()
 if(Object.keys(after).length)throw Error('Shared plan is still present.')
 }
 if(!current()||localStorage.getItem(localKey)!==old)throw Error('Draft changed during deletion. Check the saved plan.')
 const prior=plan
 plan={rows:plan.rows,source:plan.source,mark:{},qty2:true}
 if(!save()){plan=prior;return}
 sqlBase=null;slot={};activeV=1;fleetSig=''
 review.hidden=true;showPlan.textContent='Show Plan'
 draw();msg.textContent='Plan deleted for '+date+'. Show Plan → Restore draft to recover.'
 }catch(e){msg.textContent=(submitted?'Deletion not confirmed. Check the saved plan. ':'')+e.message}
 finally{host.inert=false}
 }
 function overview(){
 const target=$('overview');target.replaceChildren()
 const rows=assigned(printRows(),true)
 $('resetPlan').disabled=!rows.length&&(!sqlBase||sqlBase==='{}')
 if(!rows.length)target.textContent='No items yet. Choose Edit plan to add an item.'
 let last,tbody
 for(const {x,v,key,qty} of rows){
 const group=key||x[0]+' · Pending'
 if(group!==last){
 last=group
 const title=document.createElement('h3')
 title.textContent=[v?'V'+v:'Unassigned',plan.plates?.[key]||'Number pending',presetVehicles.find(([p])=>p===plateId(plan.plates?.[key]))?.[1],x[0]].filter(Boolean).join('  ·  ')
 const table=document.createElement('table')
 table.innerHTML='<thead><tr><th>Item / Code</th><th>Job card</th><th>Load qty</th></tr></thead>'
 const editVehicle=document.createElement('button')
 editVehicle.textContent=v?'Edit V'+v:'Assign vehicle'
 editVehicle.style.cssText='margin-left:16px;background:white;color:#14334a;padding:5px 10px'
 editVehicle.onclick=()=>{
 activeV=v||Math.max(0,...rows.map(r=>r.v||0))+1
 slot={v:activeV,customer:x[0],number:plan.plates?.[key]||''}
 review.hidden=true;showPlan.textContent='Show Plan';draw();board.scrollIntoView({block:'nearest'})
 }
 title.append(editVehicle)
 tbody=table.createTBody();target.append(title,table)
 }
 const tr=tbody.insertRow()
 for(const val of [x[1]+' · '+x[2],jobCards(x),qty])tr.insertCell().textContent=val
 }
 $('saveSQL').disabled=!rows.length
 $('print').textContent='Print';$('pdf').textContent='Download PDF'
 }

 openDay()
}

// Local reconciliation only. Never post customer files or mutate stock.
// A4 landscape. Render using browser fonts so local scripts and symbols survive export.
export function dispatchPDF(day,cols,rows,stamp){
 const canvas=document.createElement('canvas');canvas.width=2526;canvas.height=1785
 const ctx=canvas.getContext('2d');ctx.scale(3,3)
 const navy='#15354a',green='#086a62',dispatch=cols.length<=6,edges=cols.length===6?[26,171,375,453,516,620,816]:cols.length===5?[26,185,418,506,616,816]:dispatch?[26,235,571,688,816]:[26,103,223,425,490,568,625,816]
 function font(size,bold=false){ctx.font=(bold?'bold ':'')+size+'px Arial, sans-serif'}
 function label(s,x,y,color=navy){ctx.fillStyle=color;ctx.fillText(String(s),x,y)}
 function wrap(value,width){
 let line='',lines=[]
 for(const word of String(value).split(/\s+/)){
 if(line&&ctx.measureText(line+' '+word).width>width){lines.push(line);line=''}
 if(line)line+=' '
 for(const char of word){if(ctx.measureText(line+char).width>width){lines.push(line);line=''}line+=char}
 }
 lines.push(line);return lines
 }
 const pages=[[]];let used=0,prepared,size=9
 const packed=cols.length===6
 for(const pt of packed?[9,8.5,8,7.5,7]:[9]){
 size=pt;font(pt)
 prepared=rows.map(row=>{
 const cells=row.map((v,i)=>{
 const value=packed&&i===4?String(v).replace(/\n/g,' · '):String(v)
 return value.split('\n').flatMap(line=>wrap(line,edges[i+1]-edges[i]-12))
 })
 const count=Math.max(...cells.map(c=>c.length))
 const height=packed?Math.max(2*pt+3,6+(pt+2)*count):Math.max(31,12+11*count)
 return {cells,height,group:packed&&/^V\d/.test(row[4])?JSON.stringify([row[0],row[4]]):null}
 })
 if(prepared.reduce((total,r)=>total+r.height,0)<=434)break
 }
 for(const row of prepared){
 if(row.height>434)throw Error('Please shorten the note for '+row.cells[0].join(' '))
 if(used+row.height>434){pages.push([]);used=0}
 pages.at(-1).push(row);used+=row.height
 }
 let bytes=0;const parts=[],offsets=[0],enc=new TextEncoder()
 function add(v){const b=typeof v==='string'?enc.encode(v):v;parts.push(b);bytes+=b.length}
 function obj(id){offsets[id]=bytes;add(id+' 0 obj\n')}
 add('%PDF-1.4\n');obj(1);add('<< /Type /Catalog /Pages 2 0 R >>\nendobj\n')
 obj(2);add('<< /Type /Pages /Count '+pages.length+' /Kids ['+pages.map((_,i)=>(3+i*3)+' 0 R').join(' ')+'] >>\nendobj\n')
 pages.forEach((page,i)=>{
 ctx.fillStyle='white';ctx.fillRect(0,0,842,595)
 font(10,true);label('STARISH   /   DISPATCH PLANNING',26,24,green);label('PAGE '+(i+1)+' / '+pages.length,741,24)
 font(18,true);label((dispatch?'Dispatch plan  |  ':'FG verification  |  ')+day,26,47)
 font(10,true);label(rows.length+' selected   |   Plan qty '+rows.reduce((a,r)=>a+Number(r[3]),0).toLocaleString('en-IN'),570,47)
 font(9,true);if(dispatch)label(new Set(rows.map(r=>r[0])).size+' customers   |   Vehicle-wise load plan',26,65,green)
 else label('FG Manager: check oldest stock first. Gap = Plan Qty minus verified qty. Blank means unchecked.',26,65)
 label(stamp,570,65,green)
 ctx.fillStyle=navy;ctx.fillRect(26,76,790,24);font(9,true)
 cols.forEach((col,j)=>label(col,edges[j]+6,91,'white'))
 let y=100;font(size);ctx.strokeStyle='#b6cbd1';ctx.lineWidth=0.45
 page.forEach(({cells,height},index)=>{
 ctx.fillStyle=index%2?'#eff6f7':'white';ctx.fillRect(26,y,790,height)
 cells.forEach((lines,j)=>{if(j===4&&page[index].group)return;ctx.strokeRect(edges[j],y,edges[j+1]-edges[j],height);lines.forEach((line,k)=>label(line,edges[j]+6,y+(packed?size+4:15)+(size+2)*k))})
 y+=height
 })
 if(cols.length===6){
 let top=100
 for(let m=0;m<page.length;){
 const first=page[m];let h=first.height,k=m+1
 if(first.group){while(k<page.length&&page[k].group===first.group)h+=page[k++].height
 ctx.fillStyle='#e2f3ef';ctx.fillRect(edges[4],top,edges[5]-edges[4],h);ctx.strokeRect(edges[4],top,edges[5]-edges[4],h)
 first.cells[4].forEach((s,i)=>label(s,edges[4]+5,top+h/2+3+(i-(first.cells[4].length-1)/2)*(size+2),green))}
 top+=h;m=k
 }
 }
 font(10,true);label('Dispatch in-charge _________________________       Time ______________'+(dispatch?'':'       FG Manager _________________________'),26,565)
 const base=3+i*3
 obj(base);add('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Resources << /XObject << /Sheet '+(base+2)+' 0 R >> >> /Contents '+(base+1)+' 0 R >>\nendobj\n')
 const stream='q 842 0 0 595 0 0 cm /Sheet Do Q\n'
 obj(base+1);add('<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream\nendobj\n')
 const img=Uint8Array.from(atob(canvas.toDataURL('image/jpeg',0.94).split(',')[1]),c=>c.charCodeAt(0))
 obj(base+2);add('<< /Type /XObject /Subtype /Image /ColorSpace /DeviceRGB /BitsPerComponent 8 /Width 2526 /Height 1785 /Filter /DCTDecode /Length '+img.length+' >>\nstream\n');add(img);add('\nendstream\nendobj\n')
 })
 const pos=bytes;add('xref\n0 '+offsets.length+'\n0000000000 65535 f \n')
 offsets.slice(1).forEach(x=>add(String(x).padStart(10,'0')+' 00000 n \n'))
 add('trailer\n<< /Root 1 0 R /Size '+offsets.length+' >>\nstartxref\n'+pos+'\n%%EOF\n')
 return new Blob(parts,{type:'application/pdf'})
}
